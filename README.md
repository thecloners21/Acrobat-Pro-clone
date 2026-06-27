# Acrobat Pro Clone 📕

Editor **PDF completo nel browser**, ispirato ad Adobe Acrobat Pro.
Frontend HTML5 + JavaScript (moduli ES, nessun build), rendering con **pdf.js**,
modifica/scrittura con **pdf-lib**, backend PHP + SQLite, operazioni server
opzionali con **Ghostscript** (compressione/protezione).

> Parte del progetto **[The Cloners](https://thecloners.altervista.org)** —
> software libero ispirato ai grandi classici.

## ▶️ Demo online
👉 **https://thecloners21.github.io/Acrobat-Pro-clone/**

*(l'app gira interamente nel browser: apertura, modifica ed export PDF non
richiedono server. Le funzioni server — salva progetto su SQLite, compressione
e protezione Ghostscript — usano il backend PHP quando disponibile.)*

## ✨ Funzioni
- **Visualizzatore**: scorrimento continuo, miniature, zoom, adatta larghezza/
  pagina, navigazione, **rendering lazy** ad alta nitidezza.
- **Ricerca testo** con evidenziazione dei risultati e navigazione avanti/indietro.
- **Organizza pagine**: riordino **drag & drop**, ruota (singola/tutte), duplica,
  elimina.
- **Commenta/Annota**: testo, nota adesiva, evidenziatore, disegno libero, linea,
  freccia, rettangolo, ellisse — con colore, spessore e opacità, **selezione e
  spostamento**, **undo/redo**.
- **Compila & Firma**: crea una firma (disegnata o digitata) e inseriscila;
  inserimento testo ovunque sul documento.
- **Oscura (redazione)**: copri aree con riquadri neri appiattiti.
- **Strumenti**: **unisci** PDF/immagini, **dividi** per intervalli o pagina per
  pagina, **immagini → PDF**, **esporta pagine come PNG**.
- **Filigrana** testo (colore/dimensione/opacità/angolo), **numeri di pagina** e
  **numerazione Bates**.
- **Comprimi** e **proteggi con password** (server Ghostscript; fallback client).
- **Export PDF** con tutte le annotazioni "bruciate" nel documento (pdf-lib).
- **Progetti**: salva/apri su **SQLite** (con PDF allegato sul server).
- **Persistenza automatica**: il documento sopravvive al refresh
  (localStorage + IndexedDB).
- **Tema chiaro/scuro**.

## 🚀 Avvio
> Non aprire `index.html` con doppio click (i moduli ES sono bloccati da `file://`).
```bash
./avvia.sh            # avvia php -S e apre il browser (porta 8088)
# oppure
php -S 127.0.0.1:8088 # poi apri http://127.0.0.1:8088/
```
Serve **PHP 8.1+**. Le operazioni server (comprimi/proteggi) richiedono
`ghostscript` e `shell_exec`.

## 📖 Documentazione
- **[MANUALE.md](MANUALE.md)** — guida d'uso completa.
- **[CLAUDE.md](CLAUDE.md)** — architettura tecnica.

## 🧱 Stack
HTML5 · CSS · JavaScript (ES modules) · pdf.js · pdf-lib · SVG · PHP 8.1 · SQLite · Ghostscript

## ⚠️ Limiti noti (e perché)
- La **redazione** copre visivamente l'area: per la rimozione *certificata* del
  testo sottostante serve un motore server. Usa "Appiattisci" + esporta per
  ridurre il rischio.
- La **cifratura** lato client dipende dalla build di pdf-lib; in mancanza si usa
  Ghostscript sul server.
- L'**OCR** (testo da scansioni) e l'editing del testo *esistente* del PDF non
  sono inclusi in questa versione.

## 📄 Licenza
MIT
