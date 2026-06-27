/* =====================================================================
   sign.js — crea una firma (disegnata o digitata) -> dataURL PNG
   ===================================================================== */
import { state, store } from './state.js';

let modal;

export function mount() {
  modal = document.getElementById('sign-modal');
  if (!modal) return;
  const cv = modal.querySelector('#sign-pad');
  const ctx = cv.getContext('2d');
  let drawing = false, last = null, has = false;

  const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
  cv.addEventListener('pointerdown', e => { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drawing) return; const p = pos(e); has = true;
    ctx.strokeStyle = modal.querySelector('#sign-color').value; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
  });
  cv.addEventListener('pointerup', () => drawing = false);

  modal.querySelector('#sign-clear').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); has = false; };

  modal.querySelector('#sign-type-btn').onclick = () => {
    const txt = modal.querySelector('#sign-type').value.trim();
    if (!txt) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = modal.querySelector('#sign-color').value;
    ctx.font = 'italic 46px "Segoe Script","Brush Script MT",cursive';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 20, cv.height / 2);
    has = true;
  };

  modal.querySelector('#sign-cancel').onclick = close;
  modal.querySelector('#sign-apply').onclick = () => {
    if (!has) { alert('Disegna o digita una firma.'); return; }
    state.signature = trimCanvas(cv);
    state.tool = 'sign';
    store.emit('tool'); store.emit('signatureReady');
    close();
  };
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
}

export function open() {
  if (!modal) return;
  modal.classList.add('show');
  const cv = modal.querySelector('#sign-pad');
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
}
function close() { modal && modal.classList.remove('show'); }

/* ritaglia lo spazio vuoto attorno alla firma */
function trimCanvas(cv) {
  const ctx = cv.getContext('2d'); const { width: w, height: h } = cv;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0, found = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 8) { found = true; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (!found) return cv.toDataURL('image/png');
  const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w, x1 + pad); y1 = Math.min(h, y1 + pad);
  const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0;
  o.getContext('2d').drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL('image/png');
}
