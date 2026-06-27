# Manuale d'uso — Acrobat Pro Clone

Guida pratica a tutte le funzioni. L'app è organizzata in: **barra superiore**
(menu + azioni), **barra strumenti** (annotazioni, zoom, ricerca), **pannello
miniature** a sinistra e **area documento** al centro.

---

## 1. Aprire e creare documenti
- **Apri** (📂 in alto o menu *File → Apri PDF*) oppure **trascina** un PDF
  nell'area centrale.
- **Nuovo vuoto**: crea un PDF A4 di una pagina.
- **Immagini → PDF**: seleziona una o più immagini (PNG/JPG); ognuna diventa una
  pagina.
- Il documento aperto viene **salvato automaticamente** nel browser: se ricarichi
  la pagina lo ritrovi (con piano pagine e annotazioni).

## 2. Navigare e zoomare
- Scorri con la rotella; clicca una **miniatura** per saltare alla pagina.
- **Zoom**: pulsanti `+ / −`, oppure **adatta larghezza** (↔) / **adatta pagina** (⤢).
- La barra di stato in basso mostra *Pagina X / N* e i messaggi delle operazioni.

## 3. Ricerca testo
- Scrivi nel campo **Cerca** in alto a destra: i risultati vengono evidenziati.
- `Invio` o le frecce `▲▼` spostano tra le occorrenze (il contatore mostra la
  posizione). Funziona sui PDF con testo reale (non sulle scansioni-immagine).

## 4. Organizzare le pagine
Nel pannello miniature:
- **Riordina**: trascina una miniatura sopra un'altra.
- **Ruota** la pagina corrente a sinistra/destra (↺ ↻); dal menu *Pagine* puoi
  ruotare **tutte** le pagine.
- **Duplica** (⧉) ed **elimina** (🗑️) la pagina corrente.

## 5. Commentare e annotare
Seleziona uno strumento nella barra:
| Strumento | Uso |
|-----------|-----|
| **▭ Seleziona** | seleziona/sposta un'annotazione; `Canc` la elimina |
| **✋ Mano** | scorrimento (nessun disegno) |
| **T Testo** | clicca e scrivi un riquadro di testo |
| **💬 Nota** | inserisce una nota; appare una finestrella per il testo |
| **🖍️ Evidenzia** | trascina per evidenziare un'area |
| **✏️ Disegno** | disegno libero a mano |
| **／ Linea / ➤ Freccia** | trascina dall'inizio alla fine |
| **▢ Rettangolo / ◯ Ellisse** | trascina per definire la forma |
| **▆ Oscura** | riquadro nero (redazione visiva) |

Le opzioni **Colore**, **Spessore** e **Testo px** nella barra valgono per i
nuovi elementi *e* per quello selezionato. `Ctrl+Z` annulla l'ultima annotazione.

## 6. Compilare e firmare
- Pulsante **✒️ Firma**: disegna la firma nel riquadro **oppure** digita il nome
  (stile corsivo) e scegli il colore.
- Dopo *Applica*, clicca sul documento dove vuoi inserirla. La stessa firma può
  essere riusata su più pagine.
- Per compilare moduli o aggiungere testo, usa lo strumento **T Testo**.

## 7. Strumenti documentali (menu *Strumenti* / *Pagine*)
- **Unisci**: aggiunge in coda altri PDF o immagini.
- **Dividi (intervallo)**: estrae es. `1-3,5,8-10` in un nuovo PDF scaricato.
- **Estrai ogni pagina**: un PDF separato per pagina.
- **Filigrana**: testo in diagonale su tutte le pagine (colore/dimensione/
  opacità/angolo).
- **Numeri di pagina** / **Bates**: numerazione con prefisso, posizione, "/ totale".
- **Esporta pagine come PNG**: immagini ad alta risoluzione.
- **Comprimi** e **Proteggi con password**: usano il backend Ghostscript se
  presente (vedi §9).

## 8. Esportare e salvare
- **⬇️ Esporta PDF**: scarica il documento con **tutte le annotazioni appiattite**
  e con l'ordine/rotazione delle pagine applicati.
- *Modifica → Appiattisci annotazioni*: incorpora le annotazioni nel documento di
  lavoro (utile prima di altre operazioni).
- **💾 Salva**: salva il progetto sul server (SQLite) con il PDF allegato; lo
  ritrovi da *File → Apri progetto*.

## 9. Backend e impostazioni
- Per le funzioni server avvia con `./avvia.sh` (PHP). Compressione e protezione
  richiedono **Ghostscript** (`gs`) e `shell_exec` abilitato.
- Senza server l'app funziona comunque per apertura, modifica ed export.

## 10. Scorciatoie
- `Ctrl/Cmd + Z` — annulla (undo)
- `Ctrl/Cmd + Y` oppure `Ctrl/Cmd + Shift + Z` — ripeti (redo)
- `Canc / Backspace` — elimina annotazione selezionata
- `Invio` nel campo ricerca — risultato successivo (`Shift+Invio` precedente)
- Doppio-uso pulsanti barra: **↶** annulla, **↷** ripeti, **🗑️** elimina selezione

## Limiti
- La **redazione** è una copertura visiva, non una rimozione certificata del
  contenuto sottostante.
- **OCR** ed editing del testo *già presente* nel PDF non sono inclusi in questa
  versione.
