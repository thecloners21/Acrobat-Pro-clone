/* =====================================================================
   exporter.js — costruisce il PDF finale (piano pagine + annotazioni)
   con pdf-lib. Coordinate annotazioni: PUNTI, origine alto-sx, y in giù.
   ===================================================================== */
import { PDFLib, rgb01, dataUrlBytes } from './engine.js';
import { state, annotsOf } from './state.js';

/* costruisce il PDF corrente rispettando ordine, rotazioni e annotazioni */
export async function buildPdf({ withAnnots = true } = {}) {
  const { PDFDocument, degrees, rgb, StandardFonts } = PDFLib();
  const src = await PDFDocument.load(state.bytes.slice());
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const fontB = await out.embedFont(StandardFonts.HelveticaBold);
  const ctx = { font, fontB, rgb, degrees, out };

  const order = state.pages.map(p => p.src);
  const copied = await out.copyPages(src, order);
  for (let i = 0; i < state.pages.length; i++) {
    const plan = state.pages[i];
    const page = copied[i];
    out.addPage(page);
    if (plan.rot) {
      const cur = page.getRotation().angle;
      page.setRotation(degrees(((cur + plan.rot) % 360 + 360) % 360));
    }
    if (withAnnots) await drawAnnots(page, annotsOf(plan.id), ctx);
  }
  out.setTitle(state.fileName.replace(/\.pdf$/i, ''));
  out.setProducer('Acrobat Pro Clone · The Cloners');
  return new Uint8Array(await out.save());
}

async function drawAnnots(page, list, ctx) {
  const H = page.getHeight();
  const { rgb } = ctx;
  for (const a of list) {
    const col = a.color ? rgb01(a.color) : { r: 0, g: 0, b: 0 };
    const color = rgb(col.r, col.g, col.b);
    const op = a.opacity == null ? 1 : a.opacity;
    try {
      switch (a.type) {
        case 'text':
          page.drawText(a.text || '', {
            x: a.x, y: H - a.y - (a.size || 16), size: a.size || 16,
            font: ctx.font, color, opacity: op, lineHeight: (a.size || 16) * 1.2,
            maxWidth: a.w || undefined,
          });
          break;
        case 'highlight': {
          const opts = { x: a.x, y: H - a.y - a.h, width: a.w, height: a.h, color, opacity: 0.4 };
          if (PDFLib().BlendMode) opts.blendMode = PDFLib().BlendMode.Multiply;
          page.drawRectangle(opts);
          break;
        }
        case 'redact':
          page.drawRectangle({ x: a.x, y: H - a.y - a.h, width: a.w, height: a.h, color: rgb(0, 0, 0), opacity: 1 });
          break;
        case 'rect':
          page.drawRectangle({
            x: a.x, y: H - a.y - a.h, width: a.w, height: a.h,
            borderColor: color, borderWidth: a.lineWidth || 2, opacity: op,
            color: a.fill ? color : undefined, ...(a.fill ? { opacity: 0.2 } : {}),
          });
          break;
        case 'ellipse':
          page.drawEllipse({
            x: a.x + a.w / 2, y: H - a.y - a.h / 2, xScale: Math.abs(a.w / 2), yScale: Math.abs(a.h / 2),
            borderColor: color, borderWidth: a.lineWidth || 2, opacity: op,
          });
          break;
        case 'line':
        case 'arrow': {
          const s = { x: a.x1, y: H - a.y1 }, e = { x: a.x2, y: H - a.y2 };
          page.drawLine({ start: s, end: e, thickness: a.lineWidth || 2, color, opacity: op });
          if (a.type === 'arrow') {
            const ang = Math.atan2(e.y - s.y, e.x - s.x), hl = 10 + (a.lineWidth || 2) * 2;
            for (const d of [Math.PI - 0.4, Math.PI + 0.4]) {
              page.drawLine({
                start: e,
                end: { x: e.x + hl * Math.cos(ang + d), y: e.y + hl * Math.sin(ang + d) },
                thickness: a.lineWidth || 2, color, opacity: op,
              });
            }
          }
          break;
        }
        case 'draw':
          for (let i = 0; i < (a.pts || []).length - 1; i++) {
            page.drawLine({
              start: { x: a.pts[i].x, y: H - a.pts[i].y },
              end: { x: a.pts[i + 1].x, y: H - a.pts[i + 1].y },
              thickness: a.lineWidth || 3, color, opacity: op,
            });
          }
          break;
        case 'note':
          page.drawRectangle({ x: a.x, y: H - a.y - 18, width: 18, height: 18, color, opacity: 0.9 });
          page.drawText('✎', { x: a.x + 3, y: H - a.y - 15, size: 12, font: ctx.font, color: rgb(1, 1, 1) });
          break;
        case 'image':
        case 'sign': {
          if (!a.data) break;
          const png = await ctx.out.embedPng(dataUrlBytes(a.data));
          page.drawImage(png, { x: a.x, y: H - a.y - a.h, width: a.w, height: a.h, opacity: op });
          break;
        }
      }
    } catch (e) { console.warn('annot draw err', a.type, e); }
  }
}
