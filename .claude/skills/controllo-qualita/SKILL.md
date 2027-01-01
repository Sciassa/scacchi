---
name: controllo-qualita
description: Lista di verifica da eseguire alla fine di ogni fase e prima di ogni pull request. Copre correttezza, aspetto, prestazioni, accessibilità e pubblicazione.
---

# Controllo qualità

Esegui tutto, guarda i risultati, correggi, ripeti. Nel resoconto separa ciò che hai visto funzionare da ciò che non hai potuto provare.

## 0. Quanto dura

Un controllo intero non supera mai la mezz'ora. In locale si esegue ciò che si è toccato: `npm run verify` (pochi minuti) e le serie del browser interessate, una per nome (`node e2e/serie.mjs rivedi`, o `node e2e/rivedi.mjs "testo"` per un gruppo solo). Tutte le serie in fila (`npm run e2e`) durano più di un'ora e mezza: quel giro lo fa la CI, dove ogni serie di `e2e/serie.mjs` è un lavoro a parte e partono tutte insieme, ognuna con il limite di 30 minuti. Una serie che da sola passa i 20 minuti si divide (come le finestre, in tre parti), non si allunga il limite.

## 1. Funziona
- Controllo dei tipi, lint, test e build senza errori né avvisi nuovi.
- Percorri in demo il flusso completo della fase, da tastiera e con il puntatore.
- Prova i casi scomodi: rete assente, 429, stream che si chiude, ricarica a metà partita, due schede aperte, dati vuoti, arrocco, en passant, promozione, patta per ripetizione.
- Console pulita.
- **Nessun pulsante muto.** Ogni pulsante che chiede qualcosa a Lichess o al motore dice che cosa sta facendo mentre aspetta e, se va male, perché e come rimediare. `e2e/pulsanti.mjs` li preme tutti con risposta 403, 404, 429 e senza risposta, e controlla che la schermata cambi ogni volta: un pulsante nuovo si aggiunge lì. `SAY=1 node e2e/pulsanti.mjs` stampa le frasi: rileggile, devono essere vere per quel caso.
- Scegli un pezzo con un clic: la casa si accende, il pezzo si alza subito e resta nitido (guardalo ingrandito a densità 1, 1,25, 1,5 e 2); cambia idea con un secondo clic, Esc, il tasto destro e un altro pezzo. Nessun pezzo di nessuna serie copre una lettera o un numero, con la scacchiera dritta e girata. Lo prova `e2e/run.mjs`.
- Trascina un pezzo con ciascuna delle tre animazioni di «Quando lasci un pezzo»: la mossa parte al rilascio, un'altra presa interrompe pulito, «Sobrie» riduce e «Spente» toglie. Lo prova `e2e/run.mjs`.

## 2. Si vede bene
- Fai screenshot a 2560×1080, 3440×1440, 1720×1080 (finestra affiancata), 1366×768, 390×844. **Guardali** uno per uno.
- Le finestre vere di un portatile 16:9 (1920×945, 1536×730, 1366×650, 1280×585 e le altre della skill `layout-21-9`): `npm run e2e:finestre` deve dare zero segnalazioni, e le fotografie di `e2e/shots/finestre/` vanno guardate lo stesso. Ogni schermata e ogni stato nuovo (un'attesa, un errore, un elenco vuoto, un nome di 20 caratteri) si aggiunge a `e2e/controllo-finestre.mjs`.
- Chi apre l'app per la prima volta, senza account: in cinque secondi deve capire che cos'è e che cosa premere. Ogni elenco vuoto dice il prossimo passo.
- Metti ogni schermata accanto alla sua in `riferimento/nuovo-stile/schermate/`, elenca le differenze e correggile finché la tua è almeno altrettanto buona.
- Chiediti: questa schermata potrebbe appartenere a un'app qualunque? Se sì, non è finita.
- Niente schede o riquadri attorno ai contenuti, niente file di pulsanti uguali, niente titoli che ripetono il nome della sezione.
- Cerca: testo tagliato o che va a capo male, sovrapposizioni, scorrimento orizzontale, elementi che si spostano al caricamento, zone vuote senza motivo.
- Cambia scacchiera e pezzi: niente deve perdere contrasto, nemmeno il testo sopra la luce accesa.
- Critica la schermata come farebbe un designer esigente e correggi le due cose peggiori prima di consegnare.

## 3. È fluido
- Registra una traccia delle prestazioni durante Geniale, Scacco matto, avanzamento della coda e trascinamento.
- Obiettivi: nessuna attività lunga sul thread principale durante gli effetti, lavoro per fotogramma sotto 4 ms, nessun ricalcolo di layout forzato, nessuno spostamento di layout.
- Premi freccia destra venti volte in fretta: la posizione finale è giusta e non resta nessun velo o etichetta.
- Il volo dei pezzi (`e2e/run.mjs`, con `?banco`): ogni tipo di pezzo, arrocco, promozione ed en passant, a scacchiera girata; tagliato in sette istanti, con la scacchiera girata e la finestra ridimensionata a metà; il pezzo non esce mai dalla finestra e alla fine non resta nulla di `.cb-air`. Su una macchina senza scheda grafica la fluidità del volo si misura alla misura del portatile (1366×650), e sul monitor vero con `?fps`.
- Lascia l'app aperta con un'analisi in corso: l'interfaccia resta pronta e la memoria non cresce senza fine. `e2e/motore.mjs` misura fotogrammi e attività lunghe durante Geniale con il motore al lavoro, e conta i worker dopo venti partite: a lavoro finito devono essere zero.
- In un ambiente senza schermo veloce non puoi certificare i 240 Hz. Dichiaralo, e lascia una vista diagnostica (`?fps`) con cui l'utente li misura sul suo monitor.

## 4. È accessibile
- Percorso completo da tastiera, focus sempre visibile, etichette sui pulsanti con sola icona.
- Contrasto AA. Nessuna informazione affidata solo al colore.
- Con movimento ridotto l'app resta comprensibile.

## 5. È pubblicabile
- La build funziona sotto `/scacchi/`, anche ricaricando la pagina.
- Nessun token o dato personale nella repo e nella cronologia.
- Nessuna richiesta a domini diversi da quello dell'app e da `lichess.org` con i suoi sottodomini.
- I test della skill `fair-play` passano, compreso il gruppo «Fair play» di `e2e/motore.mjs`: durante una partita nessun worker del motore e nessuna richiesta dei suoi file.
- `npm run verify` passa: comprende `tools/engine-check.mjs` (un solo motore in due edizioni, i suoi quattro file solo nella build e mai nella repo, fuori dal codice dell'app, creato in un solo punto).
- Se hai toccato `src/engine/`: `EDITION=full node e2e/motore.mjs` ripete tutta la serie del motore con l'edizione completa, e `npm run test:engine` (motore vero, tutte e due le edizioni, circa mezz'ora) conferma l'accordo con Lichess, rilegge Morphy ed elenca Geniali e Grandi mosse di venti partite d'esempio. **Leggi quell'elenco**: se i Geniali crescono o uno non lo è, la regola è peggiorata.
- Le etichette positive in Rivedi, «Va bene anche questa», la scena di un errore al centro con la mossa migliore a destra, «Prova qui» e le partite vecchie hanno i loro gruppi in `e2e/motore.mjs`, con il motore vero.
- Crediti e licenze aggiornati.
