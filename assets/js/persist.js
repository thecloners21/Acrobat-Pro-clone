/* =====================================================================
   persist.js — autosave locale: PDF (IndexedDB) + stato (localStorage)
   così il documento sopravvive al refresh del browser.
   ===================================================================== */
import { state, serializable } from './state.js';
import { setDocument } from './doc.js';

const DB = 'acrobat_clone', STORE = 'docs', KEY = 'current';
const LS = 'acro_state';

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(key, val) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbGet(key) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(STORE, 'readonly'); const rq = tx.objectStore(STORE).get(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); }

let timer = null;
export function scheduleSave() {
  clearTimeout(timer);
  timer = setTimeout(save, 800);
}

export async function save() {
  if (!state.bytes) return;
  try {
    localStorage.setItem(LS, JSON.stringify(serializable()));
    await idbPut(KEY, state.bytes);
  } catch (e) { console.warn('autosave', e); }
}

/* ripristina all'avvio; ritorna true se ha caricato un documento */
export async function restore() {
  try {
    const raw = localStorage.getItem(LS);
    const bytes = await idbGet(KEY);
    if (!raw || !bytes) return false;
    const saved = JSON.parse(raw);
    await setDocument(bytes, saved.name || 'documento.pdf');
    // riapplica piano pagine + annotazioni se compatibili
    if (Array.isArray(saved.pages) && saved.pages.length) state.pages = saved.pages;
    if (saved.annots) state.annots = saved.annots;
    if (saved.scale) state.scale = saved.scale;
    state.projectId = saved.id || null;
    return true;
  } catch (e) { console.warn('restore', e); return false; }
}

export async function clearLocal() {
  localStorage.removeItem(LS);
  try { await idbPut(KEY, null); } catch {}
}
