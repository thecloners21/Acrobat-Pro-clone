/* =====================================================================
   state.js — modello documento + store osservabile
   ===================================================================== */

const listeners = new Set();
export const store = {
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(reason) { for (const fn of listeners) { try { fn(reason); } catch (e) { console.error(e); } } },
};

let _id = 1;
export const uid = (p = 'a') => p + (_id++) + '_' + Math.random().toString(36).slice(2, 7);

export const state = {
  fileName: 'documento.pdf',
  bytes: null,          // Uint8Array del PDF corrente (sorgente di verità)
  pdf: null,            // pdf.js PDFDocumentProxy
  numPages: 0,
  // piano pagine: ordine + rotazione. src = indice pagina (0-based) nel PDF corrente
  pages: [],            // [{ id, src, rot }]
  scale: 1.25,
  current: 1,           // pagina "attiva" (1-based, posizione nel piano)
  fitMode: 'width',     // width|page|none
  // strumento attivo
  tool: 'select',       // select|hand|draw|highlight|rect|ellipse|line|arrow|text|note|sign|redact|stamp
  color: '#ff3b30',
  lineWidth: 3,
  fontSize: 16,
  opacity: 1,
  // annotazioni: pageId -> [annot]; coordinate in PUNTI PDF (origine alto-sx, y verso il basso)
  annots: {},
  selectedAnnot: null,  // { pageId, id }
  signature: null,      // dataURL PNG firma corrente
  search: { query: '', matches: [], idx: -1 },
  projectId: null,
  dirty: false,
  theme: localStorage.getItem('acro_theme') || 'dark',
  serverUrl: localStorage.getItem('acro_server') || '',
};

export function makeAnnot(type, props = {}) {
  return Object.assign({ id: uid('an'), type }, props);
}

/* annotazioni della pagina (per id) */
export function annotsOf(pageId) {
  return state.annots[pageId] || (state.annots[pageId] = []);
}

/* serializza lo stato (senza i proxy pdf.js / bytes) per salvataggio progetto */
export function serializable() {
  return {
    id: state.projectId,
    name: state.fileName,
    pages: state.pages.map(p => ({ id: p.id, src: p.src, rot: p.rot })),
    annots: state.annots,
    scale: state.scale,
  };
}

export function markDirty() { state.dirty = true; }
