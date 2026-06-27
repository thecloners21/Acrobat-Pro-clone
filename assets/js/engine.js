/* =====================================================================
   engine.js — wrapper su pdf.js (rendering) e pdf-lib (modifica/export)
   ===================================================================== */
import * as pdfjsLib from '../vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;

export { pdfjsLib };
// pdf-lib è caricato come UMD (window.PDFLib)
export const PDFLib = () => window.PDFLib;

/* carica un PDF da bytes e ritorna il proxy pdf.js (usa una copia: pdf.js "detacha" il buffer) */
export async function openWithPdfjs(bytes) {
  const task = pdfjsLib.getDocument({ data: bytes.slice(0), useSystemFonts: true });
  return await task.promise;
}

/* hex -> {r,g,b} 0..1 per pdf-lib */
export function rgb01(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

/* leggi un File/Blob come Uint8Array */
export function fileBytes(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(new Uint8Array(fr.result));
    fr.onerror = rej;
    fr.readAsArrayBuffer(file);
  });
}

/* dataURL PNG -> Uint8Array */
export function dataUrlBytes(dataUrl) {
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

/* scarica bytes come file */
export function download(bytes, name, mime = 'application/pdf') {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* crea un PDF vuoto di una pagina (A4) */
export async function blankPdf(w = 595.28, h = 841.89) {
  const { PDFDocument } = PDFLib();
  const doc = await PDFDocument.create();
  doc.addPage([w, h]);
  return new Uint8Array(await doc.save());
}
