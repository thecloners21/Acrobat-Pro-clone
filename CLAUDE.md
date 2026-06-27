# CLAUDE.md — Architettura tecnica (Acrobat Pro Clone)

Applicazione PDF nel browser. **Nessun build**: moduli ES serviti direttamente.
Rendering con **pdf.js**, modifica/scrittura con **pdf-lib**, backend **PHP +
SQLite**, operazioni opzionali **Ghostscript**.

## Stack & vincoli
- Frontend: HTML5 + CSS + JavaScript (ES modules). Va servito via HTTP (i moduli
  ES non funzionano da `file://`): usare `./avvia.sh` o `php -S`.
- Librerie **vendorizzate** in `assets/vendor/` (no CDN, per offline + GitHub Pages):
  - `pdf.min.mjs` + `pdf.worker.min.mjs` (pdf.js 4.x, ESM, worker modulo).
  - `pdf-lib.min.js` (UMD → `window.PDFLib`), incluso con `<script>` nell'HTML.

## Modello dati (`assets/js/state.js`)
- `state.bytes`: `Uint8Array` del PDF corrente (**sorgente di verità**).
- `state.pdf`: `PDFDocumentProxy` di pdf.js (per il rendering).
- `state.pages`: **piano pagine** `[{ id, src, rot }]` — ordine + rotazione extra.
  `src` = indice 0-based nel PDF corrente. Le operazioni di organizzazione
  riordinano/clonano questo array senza toccare `bytes`.
- `state.viewports[src] = { w, h, rotate }`: dimensioni **MediaBox** (rotation:0)
  e rotazione intrinseca, prefetchate al caricamento.
- `state.annots`: `{ pageId: [annot] }`. Le annotazioni sono legate all'**id** del
  piano pagine, così sopravvivono al riordino.
- Coordinate annotazioni: **PUNTI PDF** (1pt = 1px a scala 1 in pdf.js), origine
  **alto-sx, y verso il basso**. Conversione a pdf-lib (y-up): `y_pdf = H - y`.

### Tipi di annotazione
`text`, `note`, `highlight`, `draw` (polilinea `pts`), `line`/`arrow`
(`x1,y1,x2,y2`), `rect`, `ellipse`, `redact`, `image`/`sign` (dataURL PNG).

## Moduli
- **`engine.js`**: setup pdf.js (workerSrc via `import.meta.url`), helper pdf-lib
  (`rgb01`, `fileBytes`, `dataUrlBytes`, `download`, `blankPdf`).
- **`doc.js`**: `setDocument(bytes,name)` → apre con pdf.js, prefetch viewports,
  genera piano pagine. `totalRotation(plan)` = intrinseca + extra; `ptSize(plan)`.
- **`viewer.js`** (modulo centrale): rendering pagine in scroll con
  **IntersectionObserver** (lazy), overlay **SVG** per pagina con
  `viewBox = "0 0 ptW ptH"` (spazio non ruotato) e **CSS transform** per allinearsi
  al canvas ruotato. Gli eventi puntatore usano `svg.getScreenCTM().inverse()`
  → coordinate in punti **indipendenti dalla rotazione**. Gestisce creazione
  annotazioni per strumento, selezione/spostamento, editor testo inline
  (textarea), **undo/redo** (stack `history`/`future` di snapshot JSON di
  `state.annots`; `Ctrl+Z` / `Ctrl+Y`/`Ctrl+Shift+Z`) e **ricerca** testo
  (`getTextContent`, evidenziazione per item).
  Note di robustezza: le `.page` hanno `flex:0 0 auto` (altrimenti il flex-column
  le collassa ad altezza 0 → "vista a fasce"); gli elementi annotazione hanno
  `pointer-events:all` (selezione anche nell'interno delle forme non riempite);
  l'evidenziatore usa `fill-opacity`+`mix-blend-mode:multiply` (non `opacity`,
  che verrebbe sovrascritto); l'editor testo ritarda focus/blur di ~80ms (il clic
  di creazione non deve auto-chiudere la casella); `setPointerCapture` è protetto
  da try/catch. `closeDoc`/`renderAll` senza documento ripuliscono pagine,
  miniature e barre (niente refresh manuale).
- **`thumbs.js`**: miniature + organizzazione (riordino drag, ruota, duplica,
  elimina). Le operazioni strutturali chiamano `viewer.rebuild()`.
- **`exporter.js`**: `buildPdf({withAnnots})` ricostruisce il PDF con pdf-lib
  rispettando ordine, rotazioni (`setRotation`) e disegnando le annotazioni
  (`drawText/Rectangle/Ellipse/Line/Image`). **Usa solo pdf-lib** (no pdf.js):
  testabile a sé.
- **`tools.js`**: operazioni documentali. Le modifiche strutturali fanno
  `buildPdf()` → `setDocument()` (ricarica il nuovo PDF come corrente):
  `mergeFiles`, `splitRange`/`splitEach`, `imagesToPdf`, `exportImages` (render
  pdf.js→PNG), `watermark`, `pageNumbers` (incl. Bates), `protect`, `exportPdf`,
  `flattenIntoDoc`.
- **`sign.js`**: tavoletta firma (canvas) o firma digitata; ritaglia il bianco e
  produce un dataURL PNG in `state.signature`.
- **`api.js`**: client backend (`project_*`, `upload`, `process` compress/protect).
  `base()` = `state.serverUrl` (vuoto = stessa origine).
- **`persist.js`**: autosave — stato in `localStorage`, bytes PDF in **IndexedDB**;
  `restore()` ripristina al refresh.
- **`main.js`**: bootstrap, tema, menu a tendina, barra strumenti, dialoghi
  (`dialog()` genera modali), wiring `store` → UI.

## Store osservabile
`store.on(reason=>…)`; `reason` ∈ `tool|page|scale|search|organize|touch|
selectAnnot|needSignature|signatureReady`. `touch/organize/scale` → autosave.

## Rotazione (chiave architetturale)
Le annotazioni vivono sempre nello spazio MediaBox **non ruotato**. Il canvas è
renderizzato ruotato da pdf.js; l'overlay SVG (non ruotato) viene **ruotato via
CSS** per combaciare, e la matrice CTM dell'SVG converte automaticamente i clic.
In export la pagina riceve `setRotation` e le annotazioni, essendo non ruotate,
ruotano insieme al contenuto → coerenza.

## Backend (`api/`, PHP 8.1 + SQLite)
- `_lib.php`: `db()` (tabella `projects`), upload sicuro (anti-traversal),
  `gs_bin()`, `can_exec()`.
- `project_save.php` / `project_load.php` / `project_list.php`: CRUD progetti.
- `upload.php`: salva PDF/immagini in `uploads/` (nome sicuro+random).
- `process.php`: `op=compress` (`-dPDFSETTINGS`) e `op=protect` (cifratura
  `-sUserPassword/-sOwnerPassword`) via **Ghostscript**.
- `.gitignore`: `uploads/*`, `renders/*`, `data/*.sqlite` non versionati.

## Test (procedure verificate)
- **Lint**: `node --input-type=module --check < file.js`; `php -l`.
- **Exporter / pipeline E2E** in Chrome reale (il worker pdf.js **si blocca**
  sotto `--virtual-time-budget`: usare **tempo reale** + `--enable-logging=stderr`):
  ```bash
  google-chrome --headless=new --no-sandbox --use-gl=angle \
    --use-angle=swiftshader --enable-unsafe-swiftshader \
    --enable-logging=stderr --v=0 http://127.0.0.1:8088/HARNESS.html
  ```
  L'harness logga `console.log('E2E …')`; `timeout` chiude il processo.
- **Test node dell'exporter** (solo pdf-lib): serve `package.json {"type":"module"}`
  temporaneo, `pdf-lib` copiato come `.cjs` (UMD), e stub `window/localStorage/atob`.
  Rimuovere gli artefatti dopo.

## Roadmap / non incluso
- OCR (tesseract.js), editing del testo esistente, moduli AcroForm interattivi,
  redazione certificata (rimozione contenuto), PDF/A.
