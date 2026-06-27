/* =====================================================================
   doc.js — caricamento documento corrente in pdf.js + piano pagine
   ===================================================================== */
import { openWithPdfjs } from './engine.js';
import { state, uid } from './state.js';

/* imposta il PDF corrente da bytes; rigenera viewports e piano pagine */
export async function setDocument(bytes, name) {
  state.bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (name) state.fileName = name;
  state.pdf = await openWithPdfjs(state.bytes);
  state.numPages = state.pdf.numPages;
  state.viewports = {};
  for (let i = 1; i <= state.numPages; i++) {
    const pg = await state.pdf.getPage(i);
    const vp = pg.getViewport({ scale: 1, rotation: 0 });   // MediaBox (non ruotato)
    state.viewports[i - 1] = { w: vp.width, h: vp.height, rotate: pg.rotate };
  }
  state.pages = Array.from({ length: state.numPages }, (_, i) => ({ id: uid('p'), src: i, rot: 0 }));
  state.annots = {};
  state.current = 1;
  state.selectedAnnot = null;
  state.search = { query: '', matches: [], idx: -1 };
}

/* rotazione totale di visualizzazione di una pagina del piano */
export function totalRotation(plan) {
  const v = state.viewports[plan.src] || { rotate: 0 };
  return (((v.rotate + plan.rot) % 360) + 360) % 360;
}

/* dimensioni MediaBox (non ruotate) in punti */
export function ptSize(plan) {
  return state.viewports[plan.src] || { w: 612, h: 792, rotate: 0 };
}
