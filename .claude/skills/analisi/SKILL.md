---
name: analisi
description: Come leggere l'analisi che Lichess ha già fatto di una partita (valutazioni, giudizi, mossa consigliata, linea, precisione, fasi, tempi) e come mostrarla in Rivedi con frasi sempre vere. Da usare per Rivedi e per ricavare esercizi dagli errori. Nell'app non c'è nessun motore.
---

# Analisi

## La regola

**Gli scacchi li pensa Lichess.** Nell'app non c'è Stockfish né altro motore, nessuna valutazione calcolata da noi, nessuna classificazione nostra delle mosse, nessun riconoscimento di forchette o inchiodature, nessun testo scritto da un'AI.

Noi facciamo tre cose: chiediamo a Lichess, mostriamo benissimo, ricordiamo cosa allenare. `chessops` serve solo per le regole: mosse legali, posizione, notazione, scacco e matto.

Quando Lichess non ha un dato, l'app lo dice e propone cosa fare. Non lo stima. `npm run verify` controlla che nella build non entri nessun motore (`tools/no-engine.mjs`).

## Da dove arriva l'analisi

`GET /api/games/user/{me}` e `GET /game/export/{id}` con `evals=true&clocks=true&accuracy=true&opening=true&division=true`, in JSON.

- Il campo `analysis` c'è **solo se la partita è già stata analizzata su Lichess**. Il client non può chiederla: Lichess lo permette solo dal suo sito.
- Se manca: l'azione principale è «Analizza su Lichess», che apre la partita in una finestra affiancata, con una riga che dice cosa premere là («Richiedi un'analisi del computer»). Al ritorno nell'app, e ogni 10 secondi per al massimo 3 minuti, si richiede la partita; appena `analysis` c'è, la revisione parte da sola. Lichess ne esegue una alla volta e ha un limite giornaliero: se non arriva lo si dice con calma, con «Controlla di nuovo».
- Senza analisi la partita si scorre lo stesso: mosse, tempi, apertura.
- Un'analisi ricevuta si salva in IndexedDB: non si chiede due volte.

## Leggere i dati senza sbagliare

Tutto questo sta in `src/review/reading.ts`, con test sui dati veri di `src/demo/sample/games.json`.

- `moves` è in notazione algebrica inglese, separata da spazi. Si rigioca con `chessops` per avere posizioni e mosse UCI.
- `analysis[i]` è la valutazione **dopo** la mossa `i` (da 0). Quella prima è `analysis[i-1]`; prima della mossa 0 non c'è.
- `eval` è in centesimi di pedone, `mate` in mosse: **sempre dal punto di vista del Bianco**. `mate: -3` vuol dire che il Nero dà matto in 3.
- `best` (UCI) e `variation` (algebrica inglese) di `analysis[i]` riguardano la posizione **prima** della mossa `i`: cosa andava giocato. Ci sono solo sulle mosse giudicate. `variation` può essere una mossa sola.
- `judgment.name` vale `Inaccuracy`, `Mistake` o `Blunder`: diventano Imprecisione, Errore, Errore grave. `judgment.comment` è in inglese e non si mostra.
- `analysis` può avere **meno voci delle mosse**: succede con il matto finale. L'ultima mossa allora non ha valutazione.
- `clocks[i]` è il tempo rimasto a chi ha giocato la mossa `i`, dopo averla giocata, in **centesimi di secondo**. Può esserci una voce in più alla fine: l'orologio di chi doveva muovere quando la partita è finita. Tempo pensato per la mossa `i` (da 2 in su): `clocks[i-2] - clocks[i] + incremento`. Per la prima mossa di ciascuno non si sa.
- `players.{colore}.analysis`: `inaccuracy`, `mistake`, `blunder`, `acpl`, e con `accuracy=true` anche `accuracy` e `phases` (`opening`, `middlegame`, `endgame`: la precisione per fase, presente solo per le fasi giocate).
- `division.middle` e `division.end` sono le semimosse in cui cominciano mediogioco e finale. Possono mancare.
- `opening`: `eco`, `name` (in inglese, è un nome proprio) e `ply`.

## Giudizi ed effetti in Rivedi

In Rivedi si usano **solo** i giudizi di Lichess: Imprecisione, Errore, Errore grave. In più Scacco matto quando la mossa dà matto, che è un fatto delle regole. Tutte le altre mosse non hanno etichetta: si giocano con l'effetto neutro.

**Geniale, Grande mossa e La migliore non si assegnano in Rivedi**, perché Lichess non le assegna. Vivono in Allenati, dove hanno un significato certo (skill `allenatore`). La migliore compare in Rivedi solo in «Trova la mossa», quando gioco proprio la `best` di Lichess.

## Il percorso guidato

All'apertura di una partita analizzata non si parte dalla mossa 1 ma da un riassunto: esito, precisione mia e sua, precisione per fase, e **i momenti più importanti, al massimo tre**. «Prossimo momento» li percorre.

Un momento è una mia mossa che Lichess ha giudicato. Tra i miei errori si scelgono quelli con il salto di valutazione più grande, in quest'ordine: prima per gravità del giudizio di Lichess (Errore grave, Errore, Imprecisione), poi per ampiezza del salto. Il salto è la differenza tra `analysis[i-1]` e `analysis[i]` dal mio punto di vista; un matto vale più di qualsiasi numero di pedoni. È un ordinamento, non un giudizio nuovo: le etichette restano quelle di Lichess.

## Frasi

Ogni frase deve essere vera e dimostrabile con un dato di Lichess o con le regole del gioco. Le scrive `src/review/sentence.ts`, e un test controlla che ogni numero e ogni mossa citati coincidano con i dati di venti partite di esempio.

Schema, in quest'ordine: il giudizio di Lichess, la valutazione prima e dopo, la mossa di Lichess.

> Errore grave. Eri in vantaggio di circa un pedone, ora sei sotto di quattro. Lichess giocava Ae7.

- La valutazione si dice in pedoni interi, dal mio punto di vista: «in parità» sotto mezzo pedone, «in vantaggio di circa un pedone», «sotto di quattro», «con un vantaggio decisivo» da dieci in su. Un matto si dice com'è: «avevi matto in 3», «ora subisci matto in 2».
- Se manca la valutazione precedente (prima mossa) si dice solo quella dopo.
- La mossa di Lichess in notazione italiana (C A T D R).

**«Mostrami perché»** fa scorrere la `variation` di Lichess sulla seconda scacchiera e, se serve, le mosse della partita che hanno punito l'errore. Si può descrivere solo ciò che accade davvero in quelle mosse, ricavato dalle regole: «l'avversario prende il cavallo», «scacco», «matto in 3», «promuove». **Niente cause, piani o intenzioni**: mai «per attaccare», «perché minaccia», «indebolisce».

## Trova la mossa

Si torna alla posizione prima dell'errore, con linea e valutazione nascoste.

- Gioco la `best` di Lichess: **La migliore**, con il suo effetto.
- Gioco altro: mai «sbagliato». «Lichess preferisce un'altra mossa», e posso riprovare o vederla. Non sappiamo quanto valga la mia mossa: non lo diciamo.
- Rigioco proprio la mossa della partita: lo si dice («È la mossa che hai giocato in partita»).

## La schermata

Sinistra: il giudizio in grande, la mossa, la frase, il cambio di vantaggio. Centro: la scacchiera con una barra del vantaggio sottile sul bordo. Destra: la seconda scacchiera che gioca la `variation`, con le mosse cliccabili sotto. Sotto, a tutta larghezza: la partita su una riga, con vantaggio, momenti e tempo pensato per ogni mossa come barre sottili. La luce prende il colore del giudizio (`ui/moveLight.ts`).

La barra del vantaggio e la linea del tempo disegnano i numeri di Lichess così come sono: per stare in uno spazio finito i centesimi di pedone si schiacciano con una curva fissa e monotona, che non è una valutazione nostra.
