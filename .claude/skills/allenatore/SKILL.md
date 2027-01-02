---
name: allenatore
description: Logica di Allenati e Aperture con i soli dati di Lichess: esercizi dai miei errori, ripetizione nel tempo, puzzle sui temi deboli, etichette che si guadagnano, finali con la tablebase, analisi del tempo, le tue aperture, il percorso per impararne una, il catalogo da esplorare, studio delle linee e aperture a tre vie. Da usare per le sezioni Allenati e Aperture.
---

# Allenatore

Vale la regola della skill `analisi`: l'analisi di una partita è quella di Lichess se c'è, altrimenti quella di Stockfish nel browser; i giudizi usano la scala dell'app. Qui si sceglie cosa riproporre e quando; puzzle, aperture, finali e repertorio vengono sempre da Lichess.

## La sessione di oggi

Allenati si apre su una sola proposta: circa dieci minuti, **massimo 15 posizioni**, in quest'ordine: errori miei in scadenza, errori miei nuovi, puzzle di Lichess sui temi dove rendo meno. Un pulsante: «Comincia». Sotto, più discreti, i tre ingressi separati.

Di errori nuovi ne entrano al massimo 5 per sessione (`NEW_MAX`): il resto del posto va ai puzzle. Al primo colpo la fila avanza da sola dopo un attimo; altrimenti aspetta «Avanti» (o Invio).

A fine sessione una frase concreta, mai un voto: «12 su 15. Tornano domani 3 posizioni.» Poi l'azione principale è «Gioca».

Dalla fine di una revisione si arriva qui con «Allena questi N errori»: una corsa sui soli errori di quella partita non ancora imparati (`#/allenati/errori/{partita}`), con le stesse regole e lo stesso calendario.

Quando oggi tornano degli esercizi, la barra lo dice con un punto sotto Allenati. Niente serie di giorni, monete, trofei, medaglie o notifiche.

## I miei errori

**Import.** Rapid e Classical da `/api/games/user/{me}`: prima le ultime 50, visibili man mano; poi le altre in sottofondo fino a 300; poi solo le nuove con `since`. Le più veloci solo con un interruttore, spento all'inizio. L'import riprende da dove si era fermato e non crea doppioni.

**Da errore a esercizio** (`src/train/exercises.ts`, con test). Una mia mossa diventa un esercizio se:
- è un Errore o un Errore grave **sulla scala dell'app** (10 punti di probabilità di vittoria persi o più: skill `analisi`), sulle valutazioni di Lichess o di Stockfish: l'esercizio ricorda di chi, `by`;
- l'analisi ha dato una mossa migliore;
- la partita non era già decisa: la valutazione **prima** dell'errore, dal mio punto di vista, sta tra −5 e +5 pedoni e non è un matto;
- la stessa posizione non è già un esercizio.

La soluzione è la mossa migliore dell'analisi. Se gioco altro **il motore guarda la mia mossa** (`opinionOf` in `src/engine/probe.ts`, skill `analisi`): entro 2 punti di probabilità di vittoria dalla sua scelta è «Va bene anche questa», vale come giusta e fa avanzare il calendario; altrimenti «C'è di meglio», con la risposta di Stockfish su una scacchiera piccola, e la posizione torna com'era. La mossa che avevo giocato in partita non si chiede al motore: è l'errore. Se il motore non può esistere resta «Lichess preferisce un'altra mossa» o «Stockfish preferisce un'altra mossa» (`sourceOf`). Ogni esercizio porta alla partita da cui nasce.

Gli esercizi nascono da soli: le partite senza analisi di Lichess le analizza il motore, a partita finita, e da lì entrano in Allenati. Quando l'app è ferma il motore analizza anche le ultime 20 partite rimaste senza analisi, una alla volta (interruttore in Aspetto): così Allenati si riempie da sola. Nessun testo manda più a «analizzare su Lichess».

**Quando cambiano le soglie** (`regrade`): un esercizio già iniziato tiene id, calendario e risultati, e cambia solo la gravità; uno mai provato che non è più un errore sparisce.

**Gli errori di una fase.** Dal riepilogo di Rivedi si arriva a `#/allenati/errori/{partita}/{apertura|mediogioco|finale}`: solo gli errori di quella fase di quella partita. A fine corsa l'azione principale è «Torna al riepilogo». Allo stesso modo `#/allenati/puzzle/{mediogioco|finale}/{partita}`: 5 puzzle di Lichess sul tema `middlegame` o `endgame` (qui il tema si sa, perché l'ho scelto io).

**Ripetizione** (`src/train/schedule.ts`, con test). Intervalli: 1, 3, 7, 16, 35 giorni. Giusto al primo colpo: avanti di uno. Sbagliato: si riparte da 1. Con aiuto («Mostrami la mossa»): resta fermo. Dopo 35 giorni è imparato, e resta consultabile. I giorni sono giorni di calendario dell'utente: un esercizio scade a mezzanotte locale, anche quando cambia l'ora.

## Puzzle di Lichess

- **Temi deboli:** `/api/puzzle/dashboard/30`. Si prendono i temi con almeno 10 tentativi e il rapporto `firstWins / nb` più basso. Il tema del giorno gira tra i tre più deboli (`angleFor`), così chi risolve non sa quale gli è toccato. Se i dati non bastano si chiede `mix`, e lo si dice.
- **Lotti di 15:** `GET /api/puzzle/batch/{tema}?nb=15`. Non scaricarli in massa.
- **Risultati:** `POST /api/puzzle/batch/{tema}` con `{"solutions":[{"id","win","rated"}]}`. **Contano sul punteggio puzzle solo se l'utente accende l'interruttore**, che all'inizio è spento (`rated: false`). Se la rete cade, i risultati aspettano nell'archivio (`outbox`) e partono dopo, una volta sola: una riga si cancella solo quando Lichess ha risposto. `win` è vero solo se risolto al primo colpo e senza aiuto. La risposta porta il punteggio puzzle aggiornato, che si mostra.
- **Posizione di partenza:** `game.pgn` è un elenco di mosse senza numeri e ne contiene `initialPly + 1`: l'ultima è la mossa dell'avversario che crea l'occasione, e si anima. **Dopo tutte le mosse del PGN tocca a me, e `solution[0]` è la mia prima mossa**; poi si alternano la risposta dell'avversario e la mia. La soluzione ha sempre un numero dispari di mosse. (Nel database CSV dei puzzle è diverso: lì la prima mossa è dell'avversario. Qui no.) Verificato su 98 puzzle veri; lo copre un test sui puzzle di esempio. Se c'è `fen`, è la posizione dopo `initialPly` semimosse.
- **Mossa giusta:** quella della soluzione. Una mossa diversa che dà matto subito è giusta lo stesso (lo dicono le regole).
- Nomi dei temi in italiano (`src/train/themes.ts`). **Durante l'esercizio il tema resta nascosto**, perché è un aiuto.

## Le etichette si guadagnano qui

| Etichetta | Quando |
|---|---|
| **Geniale** | risolvo al primo colpo un puzzle che Lichess segna con il tema `sacrifice`, sulla mossa finale |
| **Grande mossa** | risolvo al primo colpo un puzzle almeno 200 punti sopra il mio punteggio puzzle (`glicko.rating` del lotto) |
| **La migliore** | trovo la mossa migliore dell'analisi in un mio errore, anche dopo altri tentativi (per il calendario resta un errore) |
| **Scacco matto** | la soluzione finisce con il matto |

Ogni etichetta ha una condizione che si legge nei dati: di Lichess per i puzzle, dell'analisi della partita per i miei errori. In Rivedi le stesse parole hanno un'altra regola, scritta nella skill `analisi`: lì le dà Stockfish alle mosse della partita.

## Finali perfetti

Un elenco breve di posizioni celebri (opposizione, regola del quadrato, Lucena, Philidor, donna contro pedone) più i finali fino a 7 pezzi arrivati nelle mie partite. Risponde `https://tablebase.lichess.org/standard?fen=`, senza token.

- Ogni casa d'arrivo si segna con l'esito: vince, patta, perde, con un segno oltre al colore.
- **Le `category` delle mosse descrivono la posizione dopo la mossa, vista dall'avversario: si invertono.** `loss` per lui è una vittoria per me. Test obbligatorio.
- L'avversario risponde con la prima mossa dell'elenco della tablebase, che è la difesa migliore.
- `cursed-win` e `blessed-loss` sono patte per la regola delle cinquanta mosse: si dicono così. `maybe-win` e `maybe-loss` si leggono come vittoria e sconfitta.
- I finali dalle mie partite: la prima posizione con al massimo 7 pezzi in cui tocca a me e seguono almeno 6 mosse.
- Nella demo la tablebase conosce solo le linee registrate: fuori da quelle lo dice.

## Dove perdo tempo

Tre domande, ognuna con un grafico semplice e una frase:
1. In quale fase spendo il tempo, e in quale sbaglio?
2. Gli errori arrivano in fretta o dopo aver pensato?
3. Quante partite perdo per il tempo?

«In fretta» vuol dire meno tempo della mia mossa mediana in quella partita: è scritto sotto il grafico.

Solo partite analizzate, e solo **da 20 in su**: sotto quella soglia si mostra quante ne mancano. I tempi vengono da `clocks`, le fasi da `division`, gli errori dai giudizi dell'analisi (di Lichess o di Stockfish), le sconfitte per il tempo dallo `status` `outoftime`. Ogni numero apre le partite da cui nasce. I conti stanno in un worker.

## Aperture a tre vie

La stessa posizione in tre colonne: **io** (`/player`), **i giocatori del mio livello** (`/lichess`, gruppi di punteggio attorno al mio, Rapid e Classical), **i maestri** (`/masters`). Tutte su `explorer.lichess.org`, con il token.

- Le stesse mosse stanno sulla stessa riga nelle tre colonne.
- `player` risponde a pezzi mentre indicizza: si mostra subito ciò che arriva e si segnala che sta finendo. Ogni colonna si riempie da sola, senza spostare le altre.
- Meno di 5 partite: si mostra il numero, non la percentuale.
- **Il distacco:** la prima mossa che io gioco spesso e i maestri quasi mai. «Ti stacchi qui» ci salta. È un confronto di conteggi, non un giudizio sulla mossa. Soglie in `src/openings/explorer.ts`, con test: «spesso» è almeno 3 partite e il 30% delle mie da quella posizione; «quasi mai» è meno del 2% delle partite dei maestri, su almeno 100. La frase cita i quattro conteggi e nient'altro: «Qui giochi Dh5 6 volte su 8. I maestri 49 volte su 332.635.»
- Nome dell'apertura da Lichess. Ogni mia mossa apre le partite in cui l'ho giocata (`recentGames` di `/player`), e ogni partita si apre in Rivedi a quella mossa.
- L'ordine delle richieste è fisso (livello, maestri, io) e quello delle righe non dipende da chi risponde prima. Una mossa giocata non è mai «0%»: sotto l'uno per cento si scrive «<1%».
- Da una partita in Rivedi, «Rivedi l'apertura» porta qui alla posizione in cui finisce l'apertura che Lichess le dà (`opening.ply`), dal mio lato.

## Aperture: cosa gioco, come lo imparo, cos'altro esiste

Una domanda sola per schermata. **Gli Studi di Lichess non si usano più**: niente si legge o si scrive lì, e l'accesso non ne chiede i permessi.

- **Le tue aperture** (`#/aperture`, `Mine.svelte`). Tre posti: col Bianco, col Nero contro 1. e4, col Nero contro 1. d4. Posto occupato: scacchiera dal mio lato, nome, passi fatti, un pulsante. Posto vuoto: le aperture per iniziare (`STARTERS` in `course.ts`, elenco fisso) con una frase breve, e «Vedi tutte le risposte». **Una sola azione principale in tutta la schermata**: il prossimo passo da fare. In basso «Da ripassare oggi», solo se c'è qualcosa, e una riga con ciò che dicono le mie partite (la prima regola di «Per te» che ha qualcosa da dire). Nessuna guida a comparsa.
- **Imparare** (`#/aperture/impara/…`, `Learn.svelte`). Fino a cinque passi di pochi minuti: l'idea; gioca le prime mosse; se lui risponde diversamente (le due o tre risposte più comuni al mio livello, o dei maestri se Lichess non risponde); l'errore da punire o da evitare; provala contro Stockfish. **Un passo senza contenuto vero non c'è** e il conto si adegua; nessun passo è bloccato. Finita, entra nei ripassi col calendario che c'è già.
- **La partita di prova** (`trial.svelte.ts`). Dalla fine della linea, tre livelli bassi, senza orologio né punteggio, non entra nell'archivio, si smette quando si vuole. È un uso del motore: `allowed('engine')` prima di ogni sua mossa, e si ferma dicendolo quando comincia una partita o una ricerca.
- **Esplora** (`#/aperture/esplora`, `Explore.svelte`). Scacchiere da guardare, una per famiglia, solo quelle in vista. Ricerca per nome (italiano o inglese, senza accenti), codice ECO o mosse; «La partita comincia con»; «Solo per iniziare»; «Le mie» (preferite, stati, gruppi). Una mossa sulla scacchiera grande restringe ancora. In ordine di popolarità: le partite dei maestri che restano nella famiglia (`Family.own`). Sotto il nome **una parola** (Solida, Vivace, Classica, Diretta), solo se una fonte la sostiene, con i criteri in `FONTI.md`.
- **Dati.** `tools/openings.mjs` scrive `src/openings/data/catalogue.json`: le 3.865 aperture con nome di `lichess-org/chess-openings` (CC0) in 149 famiglie, con codice ECO, mosse e partite dei maestri. `npm run openings:check` rifà il confronto con la fonte e avvisa se è cambiata. Il file si carica solo entrando in Aperture, nel worker.
- **Nomi.** Italiani ovunque nell'app (`italianOf` in `italian.ts`): tutte le famiglie e tutte le varianti. Una variante ha il nome affermato tra i giocatori italiani, dove c'è; altrimenti si traducono solo le sue parole di scacchi, dalla forma del nome («Two Pawns Attack» → «Attacco dei Due Pedoni», aggettivi accordati e dopo il nome), e i nomi propri restano come li scrive Lichess. Un nome che la regola direbbe male va in `SAID`, a mano. Il nome di Lichess può stare sotto, in piccolo, e la ricerca lo trova ancora.
- **Per te** (`foryou.ts`, con test). Tre regole sui conti delle mie partite, ognuna con il motivo e i numeri: le scelgo spesso e rendo meno che nelle altre; me le giocano contro e non le ho mai studiate; sono popolari al mio livello da una posizione che raggiungo. «Rendi meno» si dice solo con almeno 5 partite con l'apertura, 5 senza e 10 punti di distacco; sotto, e con meno di tre partite, si dice solo il conto. **Mai «il tuo stile è…»**, mai una causa.
- **Organizzare** (`shelf.ts`). I tre posti e i passi fatti, preferite, stato (Da studiare, In corso, Le so), gruppi miei. Sta in IndexedDB per account, dentro Esporta e Importa di Aspetto. Il vecchio repertorio e ciò che stavo studiando trovano posto da soli, col progresso che spetta loro.
- **Scheda** (`#/aperture/scheda/…`, un livello più sotto). Tutte le varianti, le mie partite (verso Rivedi), «Studia questa linea», le tre vie su quella posizione.
- **I testi.** Per ogni famiglia che una fonte descrive: la frase, che cosa vuole il Bianco, che cosa vuole il Nero, l'errore tipico. **Testi fissi** in `ideas.json`, scritti a mano da pagine aperte davvero (Wikibooks, Wikipedia) ed elencate in `FONTI.md` con il passo che sostiene ogni frase. Scritti **per chi ha iniziato da un mese**: frasi corte, prima lo scopo e poi le mosse, i termini spiegati alla prima comparsa. Ogni mossa citata è rigiocata da `ideas.test.ts`; ogni errore tipico lo guarda anche Stockfish (`tools/traps.mjs`): se la mossa detta sbagliata non perde davvero o la punizione non regge, l'errore si toglie e con lui il passo. Una frase senza fonte non si scrive. Mai generare questi testi mentre si usa l'app.
- **Studiare una linea.** Prima si guarda, poi la gioco io e l'avversario risponde da solo; accanto, le altre risposte che poteva dare e che nel catalogo hanno un nome. La linea si allunga con la mossa più giocata dai maestri. Una mossa diversa non è «sbagliata»: «In questa linea si gioca altro». «Mostrami la mossa» è un aiuto e il calendario lo conta così.
- **Calendario.** Gli stessi intervalli degli errori (1, 3, 7, 16, 35 giorni, `train/schedule.ts`). Allenati e il segno nella barra propongono le linee di oggi insieme agli errori; il ripasso ne prende al massimo 10.
