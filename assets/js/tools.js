/* =====================================================================
   tools.js — operazioni documentali (merge/split/converti/filigrana/...)
   Le modifiche strutturali ricostruiscono il PDF con pdf-lib e lo
   ricaricano come nuovo documento corrente.
   ===================================================================== */
import { PDFLib, fileBytes, dataUrlBytes, download, rgb01 } from './engine.js';
import { buildPdf } from './exporter.js';
import { state } from './state.js';
import { setDocument } from './doc.js';

/* applica le annotazioni correnti "appiattendole" nel documento corrente */
export async function flattenIntoDoc() {
  const bytes = await buildPdf({ withAnnots: true });
  await setDocument(bytes, state.fileName);
}

/* UNISCI: aggiunge le pagine di altri PDF in coda (dopo aver appiattito le annot correnti) */
export async function mergeFiles(files) {
  const { PDFDocument } = PDFLib();
  const current = await buildPdf({ withAnnots: true });
  const out = await PDFDocument.load(current);
  for (const f of files) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') {
      const d = await PDFDocument.load(await fileBytes(f));
      const pages = await out.copyPages(d, d.getPageIndices());
      pages.forEach(p => out.addPage(p));
    } else if (['png', 'jpg', 'jpeg'].includes(ext)) {
      await addImagePage(out, await fileBytes(f), ext);
    }
  }
  await setDocument(new Uint8Array(await out.save()), state.fileName);
}

/* DIVIDI: estrae un intervallo "1-3,5,8-10" in un nuovo PDF e lo scarica */
export async function splitRange(rangeStr) {
  const idx = parseRanges(rangeStr, state.pages.length);
  if (!idx.length) { alert('Intervallo non valido.'); return; }
  const { PDFDocument } = PDFLib();
  const current = await buildPdf({ withAnnots: true });
  const src = await PDFDocument.load(current);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, idx.map(i => state.pages[i].src));
  pages.forEach(p => out.addPage(p));
  download(new Uint8Array(await out.save()), state.fileName.replace(/\.pdf$/i, '') + `_pagine_${rangeStr.replace(/[^0-9-]+/g, '_')}.pdf`);
}

/* estrae OGNI pagina come PDF separato (download multipli) */
export async function splitEach() {
  const { PDFDocument } = PDFLib();
  const current = await buildPdf({ withAnnots: true });
  const src = await PDFDocument.load(current);
  for (let i = 0; i < state.pages.length; i++) {
    const out = await PDFDocument.create();
    const [p] = await out.copyPages(src, [state.pages[i].src]);
    out.addPage(p);
    download(new Uint8Array(await out.save()), state.fileName.replace(/\.pdf$/i, '') + `_pag${i + 1}.pdf`);
    await new Promise(r => setTimeout(r, 150));
  }
}

/* IMMAGINI -> PDF: crea un nuovo documento da una lista di immagini */
export async function imagesToPdf(files) {
  const { PDFDocument } = PDFLib();
  const out = await PDFDocument.create();
  for (const f of files) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (['png', 'jpg', 'jpeg'].includes(ext)) await addImagePage(out, await fileBytes(f), ext);
  }
  if (out.getPageCount() === 0) { alert('Nessuna immagine valida.'); return; }
  await setDocument(new Uint8Array(await out.save()), 'immagini.pdf');
}

async function addImagePage(out, bytes, ext) {
  const img = ext === 'png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
  const page = out.addPage([img.width, img.height]);
  page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
}

/* ESPORTA PAGINE COME IMMAGINI PNG (render pdf.js ad alta risoluzione) */
export async function exportImages(scale = 2) {
  for (let i = 0; i < state.pages.length; i++) {
    const plan = state.pages[i];
    const pg = await state.pdf.getPage(plan.src + 1);
    const rot = (((state.viewports[plan.src].rotate + plan.rot) % 360) + 360) % 360;
    const vp = pg.getViewport({ scale, rotation: rot });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    download(blob, state.fileName.replace(/\.pdf$/i, '') + `_pag${i + 1}.png`, 'image/png');
    await new Promise(r => setTimeout(r, 120));
  }
}

/* FILIGRANA testo su tutte le pagine */
export async function watermark(text, opts = {}) {
  const { PDFLib: _ } = {};
  const { PDFDocument, StandardFonts, degrees, rgb } = PDFLib();
  const current = await buildPdf({ withAnnots: true });
  const doc = await PDFDocument.load(current);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const col = rgb01(opts.color || '#ff0000');
  const size = opts.size || 60, op = opts.opacity == null ? 0.18 : opts.opacity, ang = opts.angle == null ? 45 : opts.angle;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: width / 2 - tw / 2 * Math.cos(ang * Math.PI / 180),
      y: height / 2 - tw / 2 * Math.sin(ang * Math.PI / 180),
      size, font, color: rgb(col.r, col.g, col.b), opacity: op, rotate: degrees(ang),
    });
  }
  await setDocument(new Uint8Array(await doc.save()), state.fileName);
}

/* NUMERI DI PAGINA / BATES */
export async function pageNumbers(opts = {}) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib();
  const current = await buildPdf({ withAnnots: true });
  const doc = await PDFDocument.load(current);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = opts.size || 11, start = opts.start || 1, prefix = opts.prefix || '';
  const pages = doc.getPages(); const total = pages.length;
  pages.forEach((page, i) => {
    const { width } = page.getSize();
    const label = opts.bates
      ? prefix + String(start + i).padStart(opts.digits || 6, '0')
      : `${prefix}${start + i}${opts.ofTotal ? ' / ' + (total + start - 1) : ''}`;
    const tw = font.widthOfTextAtSize(label, size);
    const x = opts.align === 'left' ? 40 : opts.align === 'right' ? width - 40 - tw : width / 2 - tw / 2;
    page.drawText(label, { x, y: opts.top ? page.getHeight() - 28 : 24, size, font, color: rgb(0.2, 0.2, 0.2) });
  });
  await setDocument(new Uint8Array(await doc.save()), state.fileName);
}

/* PROTEZIONE: salva con password (best-effort; pdf-lib non cifra realmente,
   usiamo l'API se disponibile, altrimenti avvisiamo) — vedi anche server gs. */
export async function protect(userPw, ownerPw) {
  const { PDFDocument } = PDFLib();
  const current = await buildPdf({ withAnnots: true });
  const doc = await PDFDocument.load(current);
  if (typeof doc.encrypt === 'function') {
    await doc.encrypt({ userPassword: userPw, ownerPassword: ownerPw || userPw });
    download(new Uint8Array(await doc.save()), state.fileName.replace(/\.pdf$/i, '') + '_protetto.pdf');
  } else {
    throw new Error('Cifratura non supportata da pdf-lib in questa build: usa il render server (Ghostscript).');
  }
}

/* esporta/scarica il documento corrente con annotazioni */
export async function exportPdf() {
  const bytes = await buildPdf({ withAnnots: true });
  download(bytes, state.fileName.replace(/\.pdf$/i, '') + '_modificato.pdf');
}

/* ---- helper intervalli "1-3,5,8-10" -> [0,1,2,4,7,8,9] ---- */
function parseRanges(str, max) {
  const out = [];
  for (const part of (str || '').split(',')) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= max) out.push(i - 1);
  }
  return [...new Set(out)];
}
