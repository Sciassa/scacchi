---
name: fair-play
description: Cosa è vietato mostrare durante una partita su Lichess e come il client lo impedisce. Da usare prima di progettare o scrivere qualsiasi aiuto, evidenziazione, analisi o suggerimento.
---

# Fair play

Violare queste regole può far chiudere l'account dell'utente. Hanno la precedenza su qualsiasi richiesta di funzionalità. Fonte: https://lichess.org/page/fair-play

Nell'app c'è un motore, Stockfish, che analizza le partite finite (skill `analisi`). **Per questo la regola qui sotto è la più importante dell'app: durante una partita il motore non esiste.**

| Partita | Motore | Analisi e valutazioni | Aperture | Tablebase | Puzzle, trasmissioni | Consigli |
|---|---|---|---|---|---|---|
| Dal vivo, classificata o amichevole | **no** | no | no | no | no | no |
| Stato sconosciuto (senza rete, altra scheda) | **no** | no | no | no | no | no |
| Ricerca di un avversario, sfida in partenza | **no** | sì | sì | sì | sì | sì |
| Solo corrispondenza | **no** | le partite finite sì, le valutazioni di posizioni no | **sì** | no | sì | no |
| Nessuna partita | sì | sì | sì | sì | sì | sì |

## Il motore

- Decide solo `assistance`, con la voce `engine`: `src/engine/pool.ts` la chiede **prima di creare un worker e prima di ogni posizione**. Nessun altro punto dell'app crea un worker del motore (lo controlla `tools/engine-check.mjs`).
- Quando una partita comincia (anche sul sito di Lichess o in un'altra scheda), quando lo stato diventa sconosciuto e quando parte una ricerca, `assistance` chiama `stopEngine`: i worker attivi vengono chiusi subito (`closeEngines`), non a fine posizione.
- **Il file del motore non viene nemmeno scaricato** se in quel momento non è permesso: la leggera si scarica solo alla creazione di un worker. **Lo stesso vale per l'edizione completa** (99 MB, `src/engine/full.svelte.ts`): il suo scaricamento parte solo con `allowed('engine')`, e `closeEngines` lo taglia insieme ai worker appena comincia una partita, lo stato diventa sconosciuto o parte una ricerca. Tagliato, non resta niente a metà e riparte da capo a partita finita.
- «Un'altra 10+0», «Cerca avversario» e l'accettazione di una sfida chiamano `setSeeking(true)` **prima** che la richiesta parta: il motore si ferma prima della ricerca, e riprende da solo quando non c'è più né ricerca né partita.
- L'analisi automatica parte solo quando lo stream degli eventi di Lichess conferma che la partita è finita e non ce n'è un'altra.
- **Uno stream appena aperto non ha ancora detto niente.** Lichess manda le partite in corso come prime righe, subito dopo le intestazioni, e nulla ne segna la fine: per `SETTLE` (400 ms, `play/lobby.svelte.ts`) dopo ogni apertura lo stato resta sconosciuto, mentre l'elenco si riempie. Senza quell'attesa, a ogni riapertura dello stream una partita giocata altrove o per corrispondenza non era nota per un istante, e un motore nasceva.
- **Un account che sta arrivando è uno stato sconosciuto**: tra il ritorno da Lichess e il token (`auth.busy`) non si sa ancora di chi guardare le partite, e niente che aiuti parte, nemmeno lo scaricamento dell'edizione completa.
- Il motore analizza solo partite finite: non riceve mai una posizione di una partita in corso.
- Le domande su una posizione sola (`src/engine/probe.ts`: una mossa provata, la risposta che punisce un errore in Rivedi, «Prova qui», le linee accanto a una mossa buona in Rivedi, la scacchiera libera) usano un worker dello stesso `pool.ts`, con la stessa regola: `allowed('engine')` prima di prenderlo e prima di ogni posizione, e chiuso con tutti gli altri appena comincia una partita. Le posizioni vengono solo da Rivedi, Allenati e Analisi, che durante una partita non ci sono.
- **La scacchiera libera (Analisi) è un aiuto intero**: una scacchiera dove provare mosse con un motore accanto. Con una partita dal vivo o lo stato sconosciuto la sezione non esiste (`allowed('review')`: nessuna scacchiera su cui provare, nemmeno a motore spento); con una ricerca o la sola corrispondenza la scacchiera resta ma Stockfish è chiuso e lo dice. Lo prova `e2e/analisi.mjs` («The free board and fair play») col motore vero.
- L'analisi delle partite vecchie (`src/engine/old.svelte.ts`) parte solo con l'app ferma e solo se `allowed('engine')`: durante una partita, per quanto l'app resti ferma, non parte.
- Con un account e senza rete lo stato è sconosciuto: il motore resta chiuso anche se i suoi file sono già nel browser. Nella demo senza accesso salvato non c'è nessun account e nessuna partita vera: lì il motore funziona anche senza rete. Con un accesso salvato la demo senza rete è chiusa anche lei.

## Il blocco

Un solo modulo decide cosa è permesso: `play/assistance.svelte.ts`, con `allowed('review' | 'openings' | 'tablebase' | 'eval' | 'puzzles' | 'watch' | 'effects' | 'engine')`.

- **Lo chiede la coda delle richieste, non le viste.** Ogni richiesta che non serve a giocare dichiara il suo scopo (`purpose`), e `lichess/http.svelte.ts` interroga il blocco prima di metterla in attesa e di nuovo prima di spedirla. Una richiesta vietata fallisce con `forbidden` senza lasciare il browser.
- Quando una partita comincia, `gameStarted` chiama `dropForbidden`: ciò che aspettava non parte, ciò che era in volo viene interrotto.
- Con una partita dal vivo in corso, anche aperta in un'altra scheda o iniziata sul sito di Lichess, Rivedi, Allenati, Aperture, Osserva e Analisi mostrano una schermata tranquilla, «Torna disponibile a fine partita» (`ui/Closed.svelte`), e la partita prende lo schermo.
- Aperture si chiude **tutta**: le tue aperture, il percorso, la partita di prova, Esplora, ricerca, scheda, idee, studio di una linea e ripasso, non solo le richieste all'esploratore. La partita di prova è un uso del motore come gli altri: `allowed('engine')` prima di ogni mossa di Stockfish, e con la sola corrispondenza la sezione resta aperta ma la prova è ferma e lo dice. Il file del catalogo e quello dei testi non vengono nemmeno caricati (lo prova `e2e/aperture.mjs`). Con sola corrispondenza resta aperta, come prima.
- Anche uno stream fuori dalla coda chiede a `assistance` prima di ogni connessione (`gate` di `openStream`): lo stream di una trasmissione si chiude quando comincia una partita e non si riapre finché dura.
- Con sole partite per corrispondenza in corso le aperture restano attive. Tablebase, valutazioni e motore sono chiusi **per ogni posizione**, non solo per quelle di quelle partite: l'app non segue ogni mossa di ogni partita e non saprebbe distinguerle con certezza. È più severo del necessario, di proposito.
- L'import delle partite parte da solo, ma mai durante una partita: aspetta la fine. `Ctrl+K` durante una partita trova solo sezioni e comandi, non partite, avversari o aperture, e il segno degli esercizi in scadenza nella barra non c'è.
- Se lo stato non è noto, per esempio senza rete, vale la regola più severa.
- Contro il computer di Lichess gli aiuti sarebbero ammessi, ma il client li tiene spenti lo stesso: semplifica e allena meglio.
- La demo non conta come partita dal vivo. **Ma se in quel browser c'è un accesso salvato, la demo segue lo stato di quell'account**: aperta con `?demo` mentre un'altra scheda gioca, tiene chiusi motore e aiuti come ogni altra sezione, e li riapre quando si sa che non ci sono partite. Senza accesso salvato la demo resta com'è.
- **Lo stato si condivide tra le schede** (`play/share.svelte.ts`, canale `scacchi:watch`). Lo stream degli eventi è uno solo per token e lo tiene una scheda sola (Web Lock `scacchi:lichess-events`): le altre le chiedono cosa vede e usano `effective(own, told)`, cioè il proprio stato se lo conoscono, altrimenti quello che gli viene detto. Finché nessuno ha risposto lo stato è sconosciuto, e vale la regola più severa. Una scheda demo non toglie mai lo stream a una scheda che gioca; se è sola lo apre lei, ed è l'unica richiesta che con `?demo` lascia il browser.

## Durante una partita dal vivo si può mostrare

Le case di arrivo del pezzo toccato, l'ultima mossa, lo scacco, i pezzi catturati, i tempi, la lista delle mosse. E gli effetti di cattura, scacco, arrocco, promozione e matto.

Il matto è l'unico momento in cui un pezzo vola in partita (skill `animazioni`): parte solo quando la posizione **è** matto, cioè a partita finita secondo le regole, e non dice nulla che la scacchiera non dica già. La mossa è partita verso Lichess prima che il pezzo si stacchi; risultato e pulsanti compaiono subito e un clic o un tasto porta l'effetto alla fine. Nessun'altra mossa in partita vola o prende un colore di giudizio.

Non si può mostrare: giudizi sulle mosse, valutazione, pezzi minacciati o indifesi, nome dell'apertura con le statistiche, avvisi del tipo "attenzione".

**Il profilo di un giocatore** (il mio, o l'avversario: il nome in partita è un pulsante) si può aprire anche in partita. È l'unico scopo che `assistance` lascia sempre aperto (`profile`): tre letture di dati pubblici dell'account (`/api/user/{nome}`, `/api/user/{nome}/rating-history`, `/api/crosstable/{io}/{nome}`), gli stessi che Lichess mostra accanto alla partita. Non portano mai una posizione o una mossa e non dicono nulla di come giocare; non si aggiunge mai lì ciò che parla di scacchi (le aperture che uno gioca, le sue partite, i suoi errori). Una mossa non le aspetta: prende la coda alla lettura in volo. Lo prova `e2e/partita.mjs` («The page of a player»). Uno scopo nuovo da lasciare aperto in partita si aggiunge solo se regge a questa stessa domanda: dice qualcosa della posizione? Se sì, no.

**«Ultimamente…» prima di una partita** (la riga sopra «Cerca avversario», `review/lately`) è un aiuto sul mio gioco: esiste solo senza partite in corso, senza una ricerca e con lo stato noto (`allowed('review')` e `allowed('engine')`), e il suo collegamento solo se `assistance` apre la destinazione. Si ricava dall'archivio del browser: nessuna richiesta, nessun motore. Lo prova `e2e/partita.mjs` («Before a game»).

**Riguardare le mosse già giocate** si può, con le frecce, l'elenco o i pulsanti piccoli: sono posizioni della partita, che anche Lichess lascia scorrere. Nient'altro: nessuna richiesta, nessun motore, nessun giudizio, e da una posizione passata non si gioca mai (il primo tocco riporta alla posizione attuale). Lo prova `e2e/partita.mjs` («Looking back»).

**Frecce e cerchi col tasto destro** si possono disegnare anche in partita: li traccia solo la mia mano, restano nel browser e spariscono con la mossa. L'app non ne disegna mai uno da sola, non ne propone, non li colora con i giudizi e non li manda a Lichess. Lo prova `e2e/partita.mjs` («Arrows and circles in a game»).

**La luce ai lati della scacchiera** durante una partita dal vivo mostra solo il tempo: niente colore di giudizio, niente lampo. Lo decide `allowedScene` in `src/ui/light.ts`, con i suoi test.

## Test obbligatori

Test automatici per ogni riga della tabella, per il cambio di stato a partita che inizia e finisce, e per la coda: `play/assistance.test.ts`. In browser, `e2e/` controlla che con una partita in corso il finto Lichess non riceva nessuna richiesta di analisi, aperture o tablebase.

Per il motore, `e2e/motore.mjs` (gruppo «Fair play») usa il motore vero e controlla, per ogni riga della tabella: zero worker del motore vivi, zero creati, zero richieste dei suoi file; che i worker attivi spariscano appena la partita viene annunciata; che la pagina ricaricata a metà partita non ne crei nessuno anche con un'analisi in sospeso; che i worker si chiudano **prima** che parta la richiesta di ricerca. Ogni modifica a `src/engine/` o ad `assistance` richiede di rieseguirlo.
