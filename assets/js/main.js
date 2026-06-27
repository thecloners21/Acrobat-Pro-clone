/* =====================================================================
   main.js — bootstrap, UI, menu, toolbar, dialoghi
   ===================================================================== */
import { state, store, markDirty, serializable } from './state.js';
import { setDocument } from './doc.js';
import { fileBytes, blankPdf, download } from './engine.js';
import * as viewer from './viewer.js';
import * as thumbs from './thumbs.js';
import * as tools from './tools.js';
import * as sign from './sign.js';
import * as api from './api.js';
import * as persist from './persist.js';

const $ = s => document.querySelector(s);
const status = (m) => { const e = $('#status-msg'); if (e) e.textContent = m; };

function busy(on, msg) { document.body.classList.toggle('busy', on); if (msg) status(msg); }

/* ===== avvio ===== */
(async function init() {
  applyTheme();
  viewer.mount($('#viewer'));
  thumbs.mount($('#thumbs'));
  sign.mount();
  wireTop(); wireToolbar(); wireSidebar(); wireMenus(); wireDrop();
  bindStore();

  const ok = await persist.restore();
  if (ok) { renderAll(); status('Documento ripristinato'); }
  else status('Pronto — apri un PDF');
})();

/* ===== store -> UI ===== */
function bindStore() {
  store.on(reason => {
    if (reason === 'tool') reflectTool();
    if (reason === 'page') { thumbs.highlight(); updateStatus(); }
    if (reason === 'scale') updateZoom();
    if (reason === 'search') updateHits();
    if (reason === 'needSignature') sign.open();
    if (reason === 'signatureReady') { reflectTool(); status('Firma pronta: clicca sul documento per inserirla'); }
    if (['touch', 'organize', 'scale'].includes(reason)) persist.scheduleSave();
  });
}

function renderAll() {
  const emp = $('#empty'); if (emp) emp.style.display = state.pdf ? 'none' : 'flex';
  $('#doc-name').textContent = state.pdf ? (state.fileName || '—') : '—';
  if (!state.pdf) {
    // documento chiuso: ripulisci la UI senza bisogno di refresh
    document.querySelectorAll('#viewer .page').forEach(n => n.remove());
    $('#thumbs').innerHTML = '';
    $('#status-page').textContent = '—';
    $('#search-input').value = ''; $('#search-hits').textContent = '';
    state.search = { query: '', matches: [], idx: -1 };
    state.selectedAnnot = null;
    return;
  }
  viewer.rebuild(); thumbs.rebuild();
  updateZoom(); updateStatus(); reflectTool();
}

function updateStatus() { $('#status-page').textContent = `Pagina ${state.current} / ${state.pages.length}`; }
function updateZoom() { $('#zoom-val').textContent = Math.round(state.scale * 100) + '%'; }
function updateHits() {
  const s = state.search; $('#search-hits').textContent = s.matches.length ? `${s.idx + 1}/${s.matches.length}` : (s.query ? '0' : '');
}

/* ===== caricamento documenti ===== */
async function openFile(file) {
  if (!file) return;
  busy(true, 'Apertura…');
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      await setDocument(await fileBytes(file), file.name);
    } else if (/^image\//.test(file.type)) {
      await tools.imagesToPdf([file]);
    } else { alert('Formato non supportato.'); return; }
    state.projectId = null; renderAll(); persist.save(); status('Aperto: ' + state.fileName);
  } catch (e) { console.error(e); alert('Errore apertura: ' + e.message); }
  finally { busy(false); }
}

/* ===== TOP BAR ===== */
function wireTop() {
  $('#btn-open').onclick = () => $('#file-pdf').click();
  $('#empty-open').onclick = () => $('#file-pdf').click();
  $('#file-pdf').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
  $('#empty-img').onclick = () => $('#file-imgs').click();
  $('#file-imgs').onchange = async e => { busy(true, 'Conversione…'); try { await tools.imagesToPdf([...e.target.files]); renderAll(); } finally { busy(false); e.target.value = ''; } };
  $('#empty-blank').onclick = async () => { await setDocument(await blankPdf(), 'nuovo.pdf'); renderAll(); };
  $('#btn-export').onclick = () => guard(async () => { busy(true, 'Esportazione…'); await tools.exportPdf(); status('PDF esportato'); busy(false); });
  $('#btn-save').onclick = saveProject;
  $('#btn-theme').onclick = toggleTheme;
}

/* ===== TOOLBAR ===== */
function wireToolbar() {
  document.querySelectorAll('.tool[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#btn-sign').onclick = () => sign.open();
  $('#opt-color').oninput = e => { state.color = e.target.value; applyToSelected('color', e.target.value); };
  $('#opt-width').oninput = e => { state.lineWidth = +e.target.value; applyToSelected('lineWidth', +e.target.value); };
  $('#opt-font').oninput = e => { state.fontSize = +e.target.value; applyToSelected('size', +e.target.value); };
  $('#opt-del').onclick = () => viewer.deleteSelected();
  $('#opt-undo').onclick = () => viewer.undo();
  $('#opt-redo').onclick = () => viewer.redo();

  $('#zoom-in').onclick = () => guard(() => viewer.setScale(state.scale * 1.2));
  $('#zoom-out').onclick = () => guard(() => viewer.setScale(state.scale / 1.2));
  $('#fit-width').onclick = () => guard(() => viewer.fit('width'));
  $('#fit-page').onclick = () => guard(() => viewer.fit('page'));

  const si = $('#search-input');
  let t; si.oninput = () => { clearTimeout(t); t = setTimeout(() => viewer.search(si.value), 300); };
  si.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); viewer.nextMatch(e.shiftKey ? -1 : 1); } };
  $('#search-prev').onclick = () => viewer.nextMatch(-1);
  $('#search-next').onclick = () => viewer.nextMatch(1);
}

function setTool(t) { state.tool = t; store.emit('tool'); }
function reflectTool() {
  document.querySelectorAll('.tool[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === state.tool));
  viewer.redrawAll();
}
function applyToSelected(key, val) {
  if (!state.selectedAnnot) return;
  const list = state.annots[state.selectedAnnot.pageId] || [];
  const a = list.find(x => x.id === state.selectedAnnot.id);
  if (a && a[key] !== undefined) { a[key] = val; markDirty(); viewer.redrawAll(); store.emit('touch'); }
}

/* ===== SIDEBAR (organizza) ===== */
function wireSidebar() {
  $('#pg-rotL').onclick = () => guard(() => thumbs.rotatePage(state.current - 1, -90));
  $('#pg-rotR').onclick = () => guard(() => thumbs.rotatePage(state.current - 1, 90));
  $('#pg-dup').onclick = () => guard(() => thumbs.duplicatePage(state.current - 1));
  $('#pg-del').onclick = () => guard(() => thumbs.deletePage(state.current - 1));
}

/* ===== DRAG & DROP ===== */
function wireDrop() {
  const v = $('#viewer');
  ['dragover', 'dragenter'].forEach(ev => v.addEventListener(ev, e => { e.preventDefault(); v.classList.add('drop'); }));
  ['dragleave', 'drop'].forEach(ev => v.addEventListener(ev, e => { e.preventDefault(); if (ev === 'dragleave' && e.target !== v) return; v.classList.remove('drop'); }));
  v.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) openFile(f); });
}

/* ===== MENU A TENDINA ===== */
const MENUS = {
  file: [
    ['📂 Apri PDF…', () => $('#file-pdf').click()],
    ['📄 Nuovo vuoto', async () => { await setDocument(await blankPdf(), 'nuovo.pdf'); renderAll(); }],
    ['🖼️ Crea da immagini…', () => $('#file-imgs').click()],
    '—',
    ['💾 Salva progetto (server)', saveProject],
    ['📁 Apri progetto (server)…', openProjectDialog],
    '—',
    ['⬇️ Esporta PDF (con annotazioni)', () => guard(tools.exportPdf)],
    ['🖼️ Esporta pagine come PNG', () => guard(() => tools.exportImages(2))],
    '—',
    ['🗑️ Chiudi documento', closeDoc],
  ],
  edit: [
    ['↶ Annulla (Ctrl+Z)', () => viewer.undo()],
    ['↷ Ripeti (Ctrl+Y)', () => viewer.redo()],
    ['🗑️ Elimina selezione', () => viewer.deleteSelected()],
    '—',
    ['🔎 Cerca…', () => $('#search-input').focus()],
    ['⬛ Appiattisci annotazioni nel documento', () => guard(async () => { await tools.flattenIntoDoc(); renderAll(); status('Annotazioni appiattite'); })],
  ],
  pages: [
    ['↻ Ruota pagina corrente', () => guard(() => thumbs.rotatePage(state.current - 1, 90))],
    ['↻ Ruota TUTTE le pagine', () => guard(() => thumbs.rotateAll(90))],
    ['⧉ Duplica pagina corrente', () => guard(() => thumbs.duplicatePage(state.current - 1))],
    ['🗑️ Elimina pagina corrente', () => guard(() => thumbs.deletePage(state.current - 1))],
    '—',
    ['➕ Unisci PDF/immagini…', () => $('#file-merge').click()],
    ['✂️ Dividi (intervallo)…', splitDialog],
    ['✂️ Estrai ogni pagina', () => guard(tools.splitEach)],
  ],
  comment: [
    ['T Testo', () => setTool('text')],
    ['💬 Nota', () => setTool('note')],
    ['🖍️ Evidenzia', () => setTool('highlight')],
    ['✏️ Disegno libero', () => setTool('draw')],
    ['▢ Rettangolo', () => setTool('rect')],
    ['◯ Ellisse', () => setTool('ellipse')],
    ['➤ Freccia', () => setTool('arrow')],
    '—',
    ['✒️ Firma', () => sign.open()],
    ['▆ Oscura (redazione)', () => setTool('redact')],
  ],
  tools: [
    ['💧 Filigrana…', watermarkDialog],
    ['#️⃣ Numeri di pagina…', pageNumDialog],
    ['🔖 Numerazione Bates…', batesDialog],
    '—',
    ['🗜️ Comprimi (server)…', compressDialog],
    ['🔒 Proteggi con password…', protectDialog],
    '—',
    ['🖼️ Esporta pagine PNG', () => guard(() => tools.exportImages(2))],
  ],
};

function wireMenus() {
  const dd = $('#dropdown');
  document.querySelectorAll('#menubar button[data-menu]').forEach(b => {
    b.onclick = e => {
      const key = b.dataset.menu;
      if (dd.classList.contains('show') && dd.dataset.for === key) { dd.classList.remove('show'); return; }
      dd.innerHTML = ''; dd.dataset.for = key;
      for (const item of MENUS[key]) {
        if (item === '—') { const s = document.createElement('div'); s.className = 'dd-sep'; dd.appendChild(s); continue; }
        const el = document.createElement('button'); el.textContent = item[0];
        el.onclick = () => { dd.classList.remove('show'); item[1](); };
        dd.appendChild(el);
      }
      const r = b.getBoundingClientRect();
      dd.style.left = r.left + 'px'; dd.style.top = r.bottom + 'px';
      dd.classList.add('show');
      e.stopPropagation();
    };
  });
  $('#file-merge').onchange = async e => { busy(true, 'Unione…'); try { await tools.mergeFiles([...e.target.files]); renderAll(); status('Unito'); } catch (err) { alert(err.message); } finally { busy(false); e.target.value = ''; } };
  document.addEventListener('click', e => { if (!e.target.closest('#dropdown') && !e.target.closest('#menubar')) dd.classList.remove('show'); });
}

/* ===== DIALOGHI ===== */
function dialog(title, html, onOk) {
  const m = $('#dlg-modal'), box = $('#dlg-box');
  box.innerHTML = `<h3>${title}</h3>${html}
    <div class="modal-actions"><span class="spacer"></span>
    <button class="btn" data-x>Annulla</button>
    <button class="btn primary" data-ok>OK</button></div>`;
  m.classList.add('show');
  const close = () => m.classList.remove('show');
  box.querySelector('[data-x]').onclick = close;
  box.querySelector('[data-ok]').onclick = async () => { try { await onOk(box); close(); } catch (e) { alert(e.message); } };
  m.onclick = e => { if (e.target === m) close(); };
  return box;
}

function splitDialog() {
  if (!need()) return;
  dialog('Dividi documento', `<p>Estrai un intervallo di pagine in un nuovo PDF.</p>
    <label>Intervallo <input id="d-range" placeholder="es. 1-3,5,8-10" value="1-${state.pages.length}"></label>`,
    async box => { busy(true, 'Divisione…'); await tools.splitRange(box.querySelector('#d-range').value); busy(false); status('Estratto'); });
}
function watermarkDialog() {
  if (!need()) return;
  dialog('Filigrana', `<label>Testo <input id="d-text" value="RISERVATO"></label>
    <label>Colore <input type="color" id="d-color" value="#ff0000"></label>
    <label>Dimensione <input type="number" id="d-size" value="60" min="10" max="200"></label>
    <label>Opacità <input type="range" id="d-op" min="5" max="100" value="18"></label>
    <label>Angolo <input type="number" id="d-ang" value="45" min="-90" max="90"></label>`,
    async box => {
      busy(true, 'Filigrana…');
      await tools.watermark(box.querySelector('#d-text').value, {
        color: box.querySelector('#d-color').value, size: +box.querySelector('#d-size').value,
        opacity: +box.querySelector('#d-op').value / 100, angle: +box.querySelector('#d-ang').value,
      });
      renderAll(); busy(false); status('Filigrana applicata');
    });
}
function pageNumDialog() {
  if (!need()) return;
  dialog('Numeri di pagina', `<label>Prefisso <input id="d-prefix" placeholder="Pag. " value=""></label>
    <label>Inizio da <input type="number" id="d-start" value="1"></label>
    <label>Posizione <select id="d-align"><option value="center">Centro</option><option value="right">Destra</option><option value="left">Sinistra</option></select></label>
    <label><input type="checkbox" id="d-total"> Mostra "/ totale"</label>
    <label><input type="checkbox" id="d-top"> In alto</label>`,
    async box => {
      busy(true, '…');
      await tools.pageNumbers({
        prefix: box.querySelector('#d-prefix').value, start: +box.querySelector('#d-start').value,
        align: box.querySelector('#d-align').value, ofTotal: box.querySelector('#d-total').checked, top: box.querySelector('#d-top').checked,
      });
      renderAll(); busy(false); status('Numeri di pagina aggiunti');
    });
}
function batesDialog() {
  if (!need()) return;
  dialog('Numerazione Bates', `<label>Prefisso <input id="d-prefix" value="DOC"></label>
    <label>Inizio da <input type="number" id="d-start" value="1"></label>
    <label>Cifre <input type="number" id="d-digits" value="6" min="3" max="10"></label>`,
    async box => {
      busy(true, '…');
      await tools.pageNumbers({ bates: true, prefix: box.querySelector('#d-prefix').value, start: +box.querySelector('#d-start').value, digits: +box.querySelector('#d-digits').value, align: 'right' });
      renderAll(); busy(false); status('Numerazione Bates aggiunta');
    });
}
function compressDialog() {
  if (!need()) return;
  dialog('Comprimi (server Ghostscript)', `<p>Richiede il backend PHP con Ghostscript. Imposta l'URL server nelle impostazioni se in remoto.</p>
    <label>Qualità <select id="d-q"><option value="screen">Minima (screen)</option><option value="ebook" selected>Media (ebook)</option><option value="printer">Alta (printer)</option></select></label>`,
    async box => {
      busy(true, 'Caricamento sul server…');
      const { exportPdfBytes } = await currentBytes();
      const up = await api.uploadPdf(exportPdfBytes, state.fileName);
      if (!up.ok) throw new Error(up.error || 'upload fallito');
      const res = await api.compressServer(up.path, box.querySelector('#d-q').value);
      busy(false);
      if (res.ok) { window.open(api && (state.serverUrl || '') + '/' + res.path, '_blank'); status('Compresso: ' + res.path); }
      else throw new Error(res.error || 'compressione fallita');
    });
}
function protectDialog() {
  if (!need()) return;
  dialog('Proteggi con password', `<label>Password apertura <input type="password" id="d-pw"></label>
    <p class="muted">Se la build di pdf-lib non cifra, verrà usato il server (Ghostscript) se disponibile.</p>`,
    async box => {
      const pw = box.querySelector('#d-pw').value; if (!pw) throw new Error('Inserisci una password');
      busy(true, 'Protezione…');
      try { await tools.protect(pw); }
      catch (e) {
        const { exportPdfBytes } = await currentBytes();
        const up = await api.uploadPdf(exportPdfBytes, state.fileName);
        if (!up.ok) throw new Error('Cifratura non disponibile (né client né server).');
        const res = await api.protectServer(up.path, pw, pw);
        if (!res.ok) throw new Error(res.error || 'protezione server fallita');
        window.open((state.serverUrl || '') + '/' + res.path, '_blank');
      }
      busy(false); status('Documento protetto');
    });
}

async function currentBytes() {
  const { buildPdf } = await import('./exporter.js');
  return { exportPdfBytes: await buildPdf({ withAnnots: true }) };
}

/* ===== PROGETTI (server) ===== */
async function saveProject() {
  if (!need()) return;
  busy(true, 'Salvataggio…');
  try {
    const { exportPdfBytes } = await currentBytes();
    const up = await api.uploadPdf(exportPdfBytes, state.fileName).catch(() => ({ ok: false }));
    const payload = Object.assign(serializable(), { tracks: true, pdfPath: up.ok ? up.path : null });
    const res = await api.saveProject(payload);
    if (res.ok) { state.projectId = res.id; status('Progetto salvato (' + res.id + ')'); }
    else throw new Error(res.error || 'errore');
  } catch (e) { status('Salvataggio non riuscito (offline?) — autosave locale attivo'); }
  finally { busy(false); persist.save(); }
}
async function openProjectDialog() {
  const list = await api.listProjects();
  if (!list.length) { alert('Nessun progetto sul server (o server non disponibile).'); return; }
  const html = `<select id="d-prj" size="8" style="width:100%">${list.map(p => `<option value="${p.id}">${p.name} — ${p.updated}</option>`).join('')}</select>`;
  dialog('Apri progetto', html, async box => {
    const id = box.querySelector('#d-prj').value;
    const res = await api.loadProject(id);
    if (!res.ok) throw new Error(res.error);
    const p = res.project;
    if (p.pdfPath) {
      busy(true, 'Caricamento PDF…');
      const r = await fetch((state.serverUrl || '') + '/' + p.pdfPath);
      const bytes = new Uint8Array(await r.arrayBuffer());
      await setDocument(bytes, p.name);
      if (p.pages) state.pages = p.pages; if (p.annots) state.annots = p.annots;
      state.projectId = id; renderAll(); busy(false); status('Progetto aperto');
    } else alert('Il progetto non ha un PDF associato.');
  });
}

function closeDoc() {
  if (!confirm('Chiudere il documento corrente? Le modifiche non esportate andranno perse.')) return;
  state.pdf = null; state.bytes = null; state.pages = []; state.annots = {};
  persist.clearLocal(); renderAll(); status('Documento chiuso');
}

/* ===== util ===== */
function need() { if (!state.pdf) { alert('Apri prima un documento.'); return false; } return true; }
function guard(fn) { if (!state.pdf) { alert('Apri prima un documento.'); return; } return fn(); }

/* ===== tema ===== */
function applyTheme() { document.body.dataset.theme = state.theme; }
function toggleTheme() { state.theme = state.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('acro_theme', state.theme); applyTheme(); }
