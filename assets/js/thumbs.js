/* =====================================================================
   thumbs.js — miniature + organizzazione pagine (riordino/ruota/elimina)
   ===================================================================== */
import { state, store, uid, markDirty } from './state.js';
import { ptSize, totalRotation } from './doc.js';
import * as viewer from './viewer.js';

let listEl, dragFrom = null;

export function mount(el) { listEl = el; }

export function rebuild() {
  if (!listEl || !state.pdf) return;
  listEl.innerHTML = '';
  state.pages.forEach((plan, i) => listEl.appendChild(thumbEl(plan, i)));
  highlight();
}

function thumbEl(plan, i) {
  const { w, h } = ptSize(plan); const rot = totalRotation(plan);
  const swap = rot === 90 || rot === 270;
  const cell = document.createElement('div');
  cell.className = 'thumb'; cell.dataset.idx = i; cell.draggable = true;

  const box = document.createElement('div'); box.className = 'thumb-box';
  const cv = document.createElement('canvas');
  const tw = 120, th = tw * ((swap ? w : h) / (swap ? h : w));
  cv.width = tw; cv.height = th; cv.className = 'thumb-cv';
  box.appendChild(cv);

  const cap = document.createElement('div'); cap.className = 'thumb-cap'; cap.textContent = i + 1;
  cell.appendChild(box); cell.appendChild(cap);

  cell.addEventListener('click', () => viewer.goToPage(i + 1));
  cell.addEventListener('dragstart', e => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; cell.classList.add('dragging'); });
  cell.addEventListener('dragend', () => { cell.classList.remove('dragging'); document.querySelectorAll('.thumb.over').forEach(t => t.classList.remove('over')); });
  cell.addEventListener('dragover', e => { e.preventDefault(); cell.classList.add('over'); });
  cell.addEventListener('dragleave', () => cell.classList.remove('over'));
  cell.addEventListener('drop', e => { e.preventDefault(); cell.classList.remove('over'); reorder(dragFrom, i); });

  renderThumb(plan, cv, rot);
  return cell;
}

async function renderThumb(plan, cv, rot) {
  try {
    const pg = await state.pdf.getPage(plan.src + 1);
    const base = pg.getViewport({ scale: 1, rotation: rot });
    const scale = cv.width / base.width;
    const vp = pg.getViewport({ scale, rotation: rot });
    cv.height = Math.ceil(vp.height);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  } catch (e) { /* pagina non renderizzabile */ }
}

function reorder(from, to) {
  if (from == null || from === to) return;
  const arr = state.pages; const [m] = arr.splice(from, 1); arr.splice(to, 0, m);
  markDirty(); refresh();
}

export function rotatePage(i, deg = 90) {
  const p = state.pages[i]; if (!p) return;
  p.rot = (((p.rot + deg) % 360) + 360) % 360; markDirty(); refresh();
}
export function rotateAll(deg = 90) { state.pages.forEach(p => p.rot = (((p.rot + deg) % 360) + 360) % 360); markDirty(); refresh(); }

export function deletePage(i) {
  if (state.pages.length <= 1) { alert('Il documento deve avere almeno una pagina.'); return; }
  state.pages.splice(i, 1); markDirty(); refresh();
}

export function duplicatePage(i) {
  const p = state.pages[i]; if (!p) return;
  state.pages.splice(i + 1, 0, { id: uid('p'), src: p.src, rot: p.rot }); markDirty(); refresh();
}

export function movePage(i, dir) {
  const j = i + dir; if (j < 0 || j >= state.pages.length) return;
  reorder(i, j);
}

/* azione su pagina corrente (toolbar Organizza) */
export const curIdx = () => state.current - 1;

function refresh() {
  state.current = Math.min(state.current, state.pages.length);
  viewer.rebuild(); rebuild(); store.emit('organize');
}

export function highlight() {
  if (!listEl) return;
  listEl.querySelectorAll('.thumb').forEach((t, i) => t.classList.toggle('active', i === state.current - 1));
  const act = listEl.querySelector('.thumb.active');
  if (act) act.scrollIntoView({ block: 'nearest' });
}
