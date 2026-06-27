/* =====================================================================
   viewer.js — rendering pagine (pdf.js) + overlay annotazioni (SVG)
   + strumenti di disegno + ricerca testo.
   Coordinate annotazioni in PUNTI MediaBox (origine alto-sx, y in giù);
   la SVG gestisce automaticamente la rotazione via getScreenCTM().
   ===================================================================== */
import { state, store, makeAnnot, annotsOf, markDirty } from './state.js';
import { totalRotation, ptSize } from './doc.js';

const SVGNS = 'http://www.w3.org/2000/svg';
let viewerEl, pages = [], io = null, history = [];

export function mount(el) {
  viewerEl = el;
  viewerEl.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('keydown', onKey);
}

/* ricostruisce lo scheletro delle pagine (dopo load/organize/scale) */
export function rebuild() {
  if (!state.pdf) return;
  if (io) io.disconnect();
  viewerEl.querySelectorAll('.page').forEach(n => n.remove());  // preserva #empty
  pages = [];
  io = new IntersectionObserver(onIO, { root: viewerEl, rootMargin: '600px 0px' });

  state.pages.forEach((plan, i) => {
    const { w, h } = ptSize(plan);
    const S = state.scale, rot = totalRotation(plan);
    const swap = rot === 90 || rot === 270;
    const dispW = (swap ? h : w) * S, dispH = (swap ? w : h) * S;

    const wrap = document.createElement('div');
    wrap.className = 'page'; wrap.dataset.idx = i;
    wrap.style.width = dispW + 'px'; wrap.style.height = dispH + 'px';

    const cv = document.createElement('canvas');
    cv.className = 'pg-canvas'; cv.width = dispW; cv.height = dispH;
    wrap.appendChild(cv);

    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'pg-svg');
    svg.setAttribute('width', w * S); svg.setAttribute('height', h * S);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.style.transform = svgTransform(rot, dispW, dispH);
    svg.style.transformOrigin = 'top left';
    wrap.appendChild(svg);

    const num = document.createElement('div');
    num.className = 'pg-num'; num.textContent = (i + 1);
    wrap.appendChild(num);

    viewerEl.appendChild(wrap);
    const rec = { wrap, cv, svg, plan, i, rendered: false, task: null };
    pages.push(rec);
    bindTools(rec);
    redrawAnnots(rec);
    drawSearch(rec);
    io.observe(wrap);
  });
}

function svgTransform(rot, dispW, dispH) {
  switch (rot) {
    case 90: return `translate(${dispW}px,0) rotate(90deg)`;
    case 180: return `translate(${dispW}px,${dispH}px) rotate(180deg)`;
    case 270: return `translate(0,${dispH}px) rotate(270deg)`;
    default: return 'none';
  }
}

function onIO(entries) {
  for (const e of entries) {
    const rec = pages[+e.target.dataset.idx];
    if (e.isIntersecting && rec && !rec.rendered) renderCanvas(rec);
  }
}

async function renderCanvas(rec) {
  rec.rendered = true;
  try {
    const pg = await state.pdf.getPage(rec.plan.src + 1);
    const rot = totalRotation(rec.plan);
    const vp = pg.getViewport({ scale: state.scale, rotation: rot });
    rec.cv.width = Math.ceil(vp.width); rec.cv.height = Math.ceil(vp.height);
    if (rec.task) rec.task.cancel();
    rec.task = pg.render({ canvasContext: rec.cv.getContext('2d'), viewport: vp });
    await rec.task.promise;
  } catch (e) { if (e?.name !== 'RenderingCancelledException') console.warn(e); }
}

function onScroll() {
  // pagina corrente = quella più vicina al centro del viewport
  const mid = viewerEl.scrollTop + viewerEl.clientHeight / 2;
  let best = 1, bd = Infinity;
  for (const r of pages) {
    const c = r.wrap.offsetTop + r.wrap.offsetHeight / 2;
    const d = Math.abs(c - mid);
    if (d < bd) { bd = d; best = r.i + 1; }
  }
  if (best !== state.current) { state.current = best; store.emit('page'); }
}

export function goToPage(n) {
  const r = pages[Math.max(0, Math.min(pages.length - 1, n - 1))];
  if (r) viewerEl.scrollTo({ top: r.wrap.offsetTop - 12, behavior: 'smooth' });
}

export function setScale(s) {
  const r = pages[state.current - 1];
  state.scale = Math.max(0.2, Math.min(6, s));
  state.fitMode = 'none';
  rebuild();
  if (r) goToPage(state.current);
  store.emit('scale');
}

export function fit(mode) {
  if (!state.pdf || !pages.length) return;
  state.fitMode = mode;
  const plan = state.pages[state.current - 1];
  const { w, h } = ptSize(plan); const rot = totalRotation(plan);
  const swap = rot === 90 || rot === 270;
  const pw = (swap ? h : w), ph = (swap ? w : h);
  const availW = viewerEl.clientWidth - 32, availH = viewerEl.clientHeight - 32;
  state.scale = mode === 'page' ? Math.min(availW / pw, availH / ph) : availW / pw;
  rebuild();
  store.emit('scale');
}

/* ===================== ANNOTAZIONI: rendering ===================== */
export function redrawAnnots(rec) {
  // pulisci tranne i layer di sistema
  [...rec.svg.querySelectorAll('[data-an]')].forEach(n => n.remove());
  const list = annotsOf(rec.plan.id);
  for (const a of list) rec.svg.appendChild(elFor(a));
  // selezione
  if (state.selectedAnnot && state.selectedAnnot.pageId === rec.plan.id) {
    const sel = list.find(x => x.id === state.selectedAnnot.id);
    if (sel) markSelected(rec, sel);
  }
}

function elFor(a) {
  const C = a.color || '#000', lw = a.lineWidth || 2, op = a.opacity == null ? 1 : a.opacity;
  let n;
  switch (a.type) {
    case 'highlight':
      n = rectEl(a.x, a.y, a.w, a.h); n.setAttribute('fill', C); n.setAttribute('fill-opacity', 0.35); n.style.mixBlendMode = 'multiply'; break;
    case 'redact':
      n = rectEl(a.x, a.y, a.w, a.h); n.setAttribute('fill', '#000'); break;
    case 'rect':
      n = rectEl(a.x, a.y, a.w, a.h); n.setAttribute('fill', a.fill ? C : 'none');
      if (a.fill) n.setAttribute('fill-opacity', 0.2);
      n.setAttribute('stroke', C); n.setAttribute('stroke-width', lw); break;
    case 'ellipse':
      n = mk('ellipse', { cx: a.x + a.w / 2, cy: a.y + a.h / 2, rx: Math.abs(a.w / 2), ry: Math.abs(a.h / 2) });
      n.setAttribute('fill', 'none'); n.setAttribute('stroke', C); n.setAttribute('stroke-width', lw); break;
    case 'line':
    case 'arrow':
      n = mk('g'); const ln = mk('line', { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 });
      ln.setAttribute('stroke', C); ln.setAttribute('stroke-width', lw); ln.setAttribute('stroke-linecap', 'round');
      n.appendChild(ln);
      if (a.type === 'arrow') {
        const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1), hl = 8 + lw * 2;
        for (const d of [Math.PI - 0.4, Math.PI + 0.4]) {
          const h = mk('line', { x1: a.x2, y1: a.y2, x2: a.x2 + hl * Math.cos(ang + d), y2: a.y2 + hl * Math.sin(ang + d) });
          h.setAttribute('stroke', C); h.setAttribute('stroke-width', lw); h.setAttribute('stroke-linecap', 'round'); n.appendChild(h);
        }
      } break;
    case 'draw':
      n = mk('polyline', { points: (a.pts || []).map(p => `${p.x},${p.y}`).join(' ') });
      n.setAttribute('fill', 'none'); n.setAttribute('stroke', C);
      n.setAttribute('stroke-width', lw); n.setAttribute('stroke-linejoin', 'round'); n.setAttribute('stroke-linecap', 'round'); break;
    case 'text': {
      n = mk('text', { x: a.x, y: a.y + (a.size || 16) }); n.setAttribute('fill', C);
      n.setAttribute('font-size', a.size || 16); n.setAttribute('font-family', 'Helvetica, Arial, sans-serif');
      (a.text || '').split('\n').forEach((line, i) => {
        const ts = mk('tspan', { x: a.x, dy: i === 0 ? 0 : (a.size || 16) * 1.2 }); ts.textContent = line || ' '; n.appendChild(ts);
      }); break;
    }
    case 'note': {
      n = mk('g'); const r = rectEl(a.x, a.y, 18, 18); r.setAttribute('rx', 3); r.setAttribute('fill', C);
      const t = mk('text', { x: a.x + 4, y: a.y + 14 }); t.setAttribute('fill', '#fff'); t.setAttribute('font-size', 13); t.textContent = '✎';
      n.appendChild(r); n.appendChild(t); if (a.text) { const ttl = mk('title'); ttl.textContent = a.text; n.appendChild(ttl); } break;
    }
    case 'image':
    case 'sign':
      n = mk('image', { x: a.x, y: a.y, width: a.w, height: a.h, href: a.data, preserveAspectRatio: 'none' }); break;
    default: n = mk('g');
  }
  n.setAttribute('data-an', a.id);
  n.setAttribute('opacity', op);
  n.style.pointerEvents = 'all';   // tutta l'area (anche interno forme non riempite) è cliccabile
  n.style.cursor = state.tool === 'select' ? 'move' : 'crosshair';
  return n;
}

function markSelected(rec, a) {
  const bb = bboxOf(a);
  const r = rectEl(bb.x - 3, bb.y - 3, bb.w + 6, bb.h + 6);
  r.setAttribute('fill', 'none'); r.setAttribute('stroke', '#2d8cff');
  r.setAttribute('stroke-width', 1.5); r.setAttribute('stroke-dasharray', '5 4');
  r.setAttribute('data-an', '__sel'); r.style.pointerEvents = 'none';
  rec.svg.appendChild(r);
}

function bboxOf(a) {
  switch (a.type) {
    case 'line': case 'arrow':
      return { x: Math.min(a.x1, a.x2), y: Math.min(a.y1, a.y2), w: Math.abs(a.x2 - a.x1), h: Math.abs(a.y2 - a.y1) };
    case 'draw': {
      const xs = a.pts.map(p => p.x), ys = a.pts.map(p => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    case 'text': return { x: a.x, y: a.y, w: a.w || 200, h: (((a.text || '').split('\n').length) * (a.size || 16) * 1.2) };
    case 'note': return { x: a.x, y: a.y, w: 18, h: 18 };
    default: return { x: Math.min(a.x, a.x + a.w), y: Math.min(a.y, a.y + a.h), w: Math.abs(a.w), h: Math.abs(a.h) };
  }
}

const mk = (t, attrs = {}) => { const n = document.createElementNS(SVGNS, t); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const rectEl = (x, y, w, h) => mk('rect', { x: Math.min(x, x + w), y: Math.min(y, y + h), width: Math.abs(w), height: Math.abs(h) });

/* ===================== INTERAZIONE STRUMENTI ===================== */
function pt(rec, ev) {
  const m = rec.svg.getScreenCTM().inverse();
  const p = rec.svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
  const q = p.matrixTransform(m); return { x: q.x, y: q.y };
}
function capture(rec, ev) { try { rec.svg.setPointerCapture(ev.pointerId); } catch {} }

function bindTools(rec) {
  let drag = null;
  rec.svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const tool = state.tool;
    const hit = ev.target.closest('[data-an]');
    const start = pt(rec, ev);

    if (tool === 'select') {
      if (hit && hit.getAttribute('data-an') !== '__sel') {
        const id = hit.getAttribute('data-an');
        state.selectedAnnot = { pageId: rec.plan.id, id };
        store.emit('selectAnnot');
        const a = annotsOf(rec.plan.id).find(x => x.id === id);
        if (a) { pushHistory(); drag = { a, ox: start.x, oy: start.y, moved: false }; capture(rec, ev); }
        redrawAll();
      } else { state.selectedAnnot = null; store.emit('selectAnnot'); redrawAll(); }
      return;
    }
    if (tool === 'hand') return;

    pushHistory();
    let a;
    if (tool === 'draw') a = makeAnnot('draw', { pts: [start], color: state.color, lineWidth: state.lineWidth });
    else if (tool === 'text') { a = makeAnnot('text', { x: start.x, y: start.y, size: state.fontSize, color: state.color, text: '', w: 240 }); commit(rec, a); editText(rec, a); return; }
    else if (tool === 'note') { a = makeAnnot('note', { x: start.x, y: start.y, color: state.color, text: '' }); commit(rec, a); editNote(rec, a); return; }
    else if (tool === 'sign' || tool === 'stamp') {
      if (!state.signature) { store.emit('needSignature'); return; }
      const w = 160, h = 70; a = makeAnnot('sign', { x: start.x - w / 2, y: start.y - h / 2, w, h, data: state.signature }); commit(rec, a); return;
    }
    else if (tool === 'line' || tool === 'arrow') a = makeAnnot(tool, { x1: start.x, y1: start.y, x2: start.x, y2: start.y, color: state.color, lineWidth: state.lineWidth });
    else a = makeAnnot(tool, { x: start.x, y: start.y, w: 0, h: 0, color: state.color, lineWidth: state.lineWidth }); // rect/ellipse/highlight/redact

    drag = { a, creating: true, sx: start.x, sy: start.y };
    capture(rec, ev);
  });

  rec.svg.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const p = pt(rec, ev);
    if (drag.creating) {
      const a = drag.a;
      if (a.type === 'draw') a.pts.push(p);
      else if (a.type === 'line' || a.type === 'arrow') { a.x2 = p.x; a.y2 = p.y; }
      else { a.x = Math.min(drag.sx, p.x); a.y = Math.min(drag.sy, p.y); a.w = Math.abs(p.x - drag.sx); a.h = Math.abs(p.y - drag.sy); }
      previewLive(rec, a);
    } else if (drag.a) {
      const dx = p.x - drag.ox, dy = p.y - drag.oy; drag.ox = p.x; drag.oy = p.y; drag.moved = true;
      moveAnnot(drag.a, dx, dy); redrawAnnots(rec);
    }
  });

  rec.svg.addEventListener('pointerup', (ev) => {
    if (!drag) return;
    try { rec.svg.releasePointerCapture(ev.pointerId); } catch {}
    if (drag.creating) {
      const a = drag.a, bb = bboxOf(a);
      const tiny = a.type === 'draw' ? a.pts.length < 2 : (a.type === 'line' || a.type === 'arrow' ? (Math.hypot(a.x2 - a.x1, a.y2 - a.y1) < 4) : (bb.w < 4 && bb.h < 4));
      if (tiny) { drag = null; redrawAnnots(rec); return; }
      commit(rec, a);
    } else if (drag.moved) { markDirty(); store.emit('touch'); }
    drag = null;
  });
}

function moveAnnot(a, dx, dy) {
  if (a.type === 'line' || a.type === 'arrow') { a.x1 += dx; a.y1 += dy; a.x2 += dx; a.y2 += dy; }
  else if (a.type === 'draw') a.pts.forEach(p => { p.x += dx; p.y += dy; });
  else { a.x += dx; a.y += dy; }
}

function commit(rec, a) {
  const list = annotsOf(rec.plan.id);
  if (!list.includes(a)) list.push(a);
  markDirty();
  redrawAnnots(rec);
  store.emit('touch');
}

function previewLive(rec, a) {
  const old = rec.svg.querySelector('[data-an="__live"]'); if (old) old.remove();
  const n = elFor(a); n.setAttribute('data-an', '__live'); rec.svg.appendChild(n);
}

/* editor testo inline (textarea HTML temporanea sopra la pagina).
   keepEmpty=true per le note (l'icona resta anche senza testo). */
function inlineEditor(rec, a, { keepEmpty = false, atPt } = {}) {
  const p = atPt || a;
  const ta = document.createElement('textarea');
  ta.className = 'an-edit'; ta.value = a.text || '';
  ta.style.left = (rec.wrap.offsetLeft + p.x * state.scale) + 'px';
  ta.style.top = (rec.wrap.offsetTop + p.y * state.scale) + 'px';
  ta.style.fontSize = ((a.size || 14) * state.scale) + 'px';
  ta.style.color = a.color || '#000';
  viewerEl.appendChild(ta);
  let finished = false;
  const done = () => {
    if (finished) return; finished = true;
    a.text = ta.value;
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    if (!keepEmpty && !a.text.trim()) { const l = annotsOf(rec.plan.id); const i = l.indexOf(a); if (i >= 0) l.splice(i, 1); }
    redrawAnnots(rec); markDirty(); store.emit('touch');
  };
  // ritarda focus + listener: così il click che ha creato la casella non scatena subito il blur
  setTimeout(() => { ta.focus(); ta.select(); ta.addEventListener('blur', done); }, 80);
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); ta.blur(); }
  });
}
function editText(rec, a) { inlineEditor(rec, a); }
function editNote(rec, a) { inlineEditor(rec, a, { keepEmpty: true, atPt: { x: a.x + 22, y: a.y } }); }

export function deleteSelected() {
  if (!state.selectedAnnot) return;
  pushHistory();
  const l = annotsOf(state.selectedAnnot.pageId);
  const i = l.findIndex(x => x.id === state.selectedAnnot.id);
  if (i >= 0) l.splice(i, 1);
  state.selectedAnnot = null; markDirty(); redrawAll(); store.emit('touch');
}

function onKey(e) {
  if (e.target.matches('input,textarea')) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedAnnot) { e.preventDefault(); deleteSelected(); }
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
}

/* ===================== UNDO / REDO (snapshot annotazioni) ===================== */
let future = [];
function pushHistory() {
  history.push(JSON.stringify(state.annots));
  if (history.length > 80) history.shift();
  future = [];   // una nuova azione invalida il redo
}
export function undo() {
  if (!history.length) return;
  future.push(JSON.stringify(state.annots));
  state.annots = JSON.parse(history.pop());
  state.selectedAnnot = null; redrawAll(); markDirty(); store.emit('touch');
}
export function redo() {
  if (!future.length) return;
  history.push(JSON.stringify(state.annots));
  state.annots = JSON.parse(future.pop());
  state.selectedAnnot = null; redrawAll(); markDirty(); store.emit('touch');
}
export function canUndo() { return history.length > 0; }
export function canRedo() { return future.length > 0; }

export function redrawAll() { for (const rec of pages) { redrawAnnots(rec); drawSearch(rec); } }

/* ===================== RICERCA TESTO ===================== */
export async function search(query) {
  state.search = { query: (query || '').trim(), matches: [], idx: -1 };
  if (!state.search.query) { redrawAll(); store.emit('search'); return; }
  const q = state.search.query.toLowerCase();
  for (let i = 0; i < state.pages.length; i++) {
    const plan = state.pages[i];
    const pg = await state.pdf.getPage(plan.src + 1);
    const tc = await pg.getTextContent();
    const { h } = ptSize(plan);
    for (const it of tc.items) {
      if (!it.str || !it.str.toLowerCase().includes(q)) continue;
      const tr = it.transform; const fs = it.height || Math.hypot(tr[2], tr[3]) || 12;
      state.search.matches.push({ page: i, x: tr[4], y: h - tr[5] - fs, w: it.width, h: fs });
    }
  }
  if (state.search.matches.length) { state.search.idx = 0; goMatch(0); }
  redrawAll(); store.emit('search');
}

export function nextMatch(dir = 1) {
  const m = state.search.matches; if (!m.length) return;
  state.search.idx = (state.search.idx + dir + m.length) % m.length;
  goMatch(state.search.idx); redrawAll(); store.emit('search');
}

function goMatch(i) { const m = state.search.matches[i]; if (m) goToPage(m.page + 1); }

function drawSearch(rec) {
  [...rec.svg.querySelectorAll('[data-an="__find"]')].forEach(n => n.remove());
  if (!state.search.query) return;
  state.search.matches.forEach((m, k) => {
    if (m.page !== rec.i) return;
    const r = rectEl(m.x, m.y, m.w, m.h);
    r.setAttribute('fill', k === state.search.idx ? '#ff9500' : '#ffe000');
    r.setAttribute('opacity', 0.45); r.setAttribute('data-an', '__find'); r.style.pointerEvents = 'none';
    rec.svg.appendChild(r);
  });
}
