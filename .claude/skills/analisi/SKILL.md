---
name: analisi
description: Da dove viene l'analisi di una partita (quella di Lichess se c'è, altrimenti Stockfish nel browser), come si giudica una mossa (punti di probabilità persi, soglie dell'app), come leggerla e come mostrarla in Rivedi con frasi sempre vere e un riepilogo fase per fase. Da usare per Rivedi, per il motore e per ricavare esercizi dagli errori.
---

# Analisi

## La regola

**L'analisi si fa dentro l'app.** Se Lichess ha già analizzato la partita si usano le sue valutazioni, che prevalgono sempre sulle nostre. Altrimenti la analizza **Stockfish nel browser**, da solo, appena la partita finisce o la si apre. Nessuna finestra, nessun clic altrove, nessuna azione principale che porta fuori dall'app.

Il motore è ammesso **solo a partita finita** (skill `fair-play`). Tutto il resto viene ancora da Lichess: partite, puzzle, aperture, finali, tornei. `chessops` serve per le regole.

Nessuna intelligenza scacchistica **inventata** da noi: la probabilità di vittoria e la precisione usano le formule di Lichess, copiate dal suo codice e citate nei commenti; le etichette hanno regole scritte e contate (sotto); niente riconoscimento di forchette o inchiodature, niente testi scritti da un'AI, niente piani o intenzioni. Una frase può dire una **conseguenza** solo se si ricava dalle regole e dalla linea del motore (sotto, «Il perché»).

## Il motore

- Pacchetto npm `stockfish` 19.0.2, in **due edizioni** a un thread: la leggera (`stockfish-19-lite-single.js` e `.wasm`, circa 1,9 MB) e la completa (`stockfish-19-single.js` e `.wasm`, circa 99 MB). I quattro file sono copiati così come sono in `dist/engine/` da `vite.config.ts` (`engineFiles`), **mai messi nella repo**, e scaricati solo quando servono. Mai le versioni a più thread: con un thread solo non servono intestazioni speciali e la Content-Security-Policy resta com'è (il worker ha la sua).
- **Sul PC analizza la completa, sul telefono la leggera** (`src/engine/full.svelte.ts`). La completa si scarica da sola, una volta, e resta nel browser; finché non c'è analizza la leggera, così nessuno aspetta. In Aspetto si legge quale motore è in uso e l'avanzamento, e si sceglie «Completo» o «Leggero». Lo scaricamento è una richiesta dei file del motore: vale il fair play (skill `fair-play`).
- **Una partita, un motore solo, dall'inizio alla fine.** Il record porta la versione dell'edizione (`ENGINE_VERSIONS`); un'analisi cominciata continua con chi l'ha cominciata (`recordFor`). Le analisi fatte con la leggera restano valide: non si rifanno.
- **Memoria:** un motore completo occupa circa 520 MB, uno leggero 176. Completi insieme: al massimo 3, 2 con 8 GB o quando il browser non lo dice, 1 con meno (`fullEnginesFor`). Se non parte o cade si torna da soli alla leggera, e Aspetto lo dice.
- `tools/engine-check.mjs`, dentro `npm run verify`, controlla che ci sia un solo motore, a quella versione, solo quei quattro file nella build e nessuno nella repo, fuori dal codice dell'app, creato in un solo punto, mai interrogato a tempo, e che lo scaricamento della completa chieda prima ad `assistance` e si lasci tagliare.
- **Più worker in parallelo** (`src/engine/pool.ts`): core meno due, da 1 a 6, al massimo 2 sul telefono (e i limiti di memoria qui sopra per la completa); 32 MB di hash ciascuno. Un worker si crea solo lì, e solo dopo `allowed('engine')`.
- **A nodi, mai a tempo** (`src/engine/run.ts`): prima passata 200.000 nodi a posizione, a tratti di 6 posizioni consecutive presi in ordine, così la linea del vantaggio cresce da sinistra a destra; seconda passata 600.000 nodi sulle mosse vicine a una soglia, di Lichess o dell'app (tra 0,07 e 0,33 di probabilità persa per Lichess, cioè tra 3,5 e 21,5 punti su 100: `NEAR`, `NEAR_POINTS`), e sui tre errori più pesanti di ciascuno. Ogni tratto parte da un motore senza memoria (`ucinewgame`): il risultato non dipende da quanti worker ci sono.
- **Terza passata, per le etichette positive:** 600.000 nodi con **3 linee** (`LABEL_LINES`), solo dove un'etichetta si può guadagnare (`wideOf`): le mosse che offrono un pezzo e sono la prima scelta o vicine, di chiunque, e le prime scelte di chi rivede che non sono obbligate né ovvie. Circa il 15% delle posizioni. Parte quando i giudizi sono definitivi e lavora in silenzio.
- **Una partita analizzata da Lichess** non riceve la seconda passata (`judge: false`): solo la prima e le tre linee, quando la si apre in Rivedi. La sua `analysis` e la sua precisione non si toccano; il motore aggiunge `labels` e, dove serve, `hints` (sotto).
- Mai analisi infinita: a lavoro finito i worker si chiudono.
- **Si interrompe e riprende** (`src/engine/analysis.svelte.ts`): ogni posizione trovata si salva subito nell'archivio (`engine`, con la versione del motore); dopo una ricarica, una partita o una ricerca riprende da sola da dove era. Una partita si analizza una volta sola. Le posizioni fino alla 16ª semimossa si ricordano tra una partita e l'altra (`cache`).
- Un service worker minuscolo (`public/engine-cache.js`) tiene da parte solo i file del motore (la leggera dopo il primo uso, la completa quando la pagina l'ha scaricata): così l'analisi parte anche senza rete. Con un account, però, senza rete lo stato delle partite è sconosciuto e il motore resta chiuso (fair play): senza rete funziona nella demo.
- Il motore analizza solo partite finite. La partita appena giocata l'app la conosce già (`review/local.ts`): Rivedi non aspetta il download.
- **Una posizione sola, chiesta da una schermata** (`src/engine/probe.ts`): una mossa provata in «Trova la mossa» o in Allenati, la risposta a un errore, «Prova qui». Un motore suo, uno solo, aperto alla prima domanda e chiuso 8 secondi dopo l'ultima; stessa regola di fair play, perché è uno dei worker di `pool.ts`.
- **Partite vecchie** (`src/engine/old.svelte.ts`): quando l'app è ferma da 20 secondi analizza, una alla volta e con **un solo worker**, le ultime 20 partite che nessuno ha analizzato. Una partita aperta in Rivedi le passa davanti. Interruttore «Analizza le partite vecchie» in Aspetto (`scacchi:motore`), acceso all'inizio e spento sul telefono. Nelle prove parte spento (`quietly` in `e2e/harness.mjs`).

## I giudizi: la scala dell'app

Una mossa si giudica da **quanti punti di probabilità di vittoria fa perdere** a chi l'ha giocata, su 100. Sta tutto in `src/engine/judge.ts` (`pointsLost`, `gradeOf`, `SCALE`), con test.

| Punti persi | Giudizio |
|---|---|
| fino a 2 | Ottima |
| da 2 a 5 | Buona |
| da 5 a 10 | Imprecisione |
| da 10 a 20 | Errore |
| 20 o più | Errore grave |

- **Probabilità di vittoria:** `winPercent`, la formula di Lichess: `50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`, con `cp` limitato a ±1000 (scalachess, `eval.scala`). **Un matto conta come il limite**, e la stessa regola vale per i matti: nessuna tabella a parte.
- **La prima scelta di chi ha analizzato non riceve mai un giudizio negativo.** Un errore esiste solo se si conosce una mossa migliore (`betterAt`): quella di Lichess, o un suggerimento di Stockfish (`hints` sulla partita, lasciato dal motore solo dove Lichess non dà la mossa migliore, la mossa ha perso 5 punti o più e anche per Stockfish vale più di 2 punti in meno). Senza mossa migliore, niente etichetta negativa.
- **Vale per tutte le partite, anche quelle analizzate da Lichess:** l'archivio tiene il dato originale (l'`analysis` con i `judgment` di Lichess, o quella del motore scritta nella stessa forma), e **l'etichetta si ricalcola quando si legge** (`verdictAt`, `judgmentAt` in `src/review/reading.ts`). Sul sito di Lichess lo stesso conto può dare etichette diverse: le sue soglie sono più severe.
- **Precisione**, anche per fase: resta quella di Lichess (`modules/analyse/src/main/AccuracyPercent.scala`). Le fasi sono quelle di Lichess (`division`): se mancano non si mostrano.
- **Le soglie di Lichess restano nel codice** (`THRESHOLDS`, `judge`: 0,1 / 0,2 / 0,3 e le sue regole sui matti) per due cose sole: scrivere l'analisi del motore nella forma di Lichess, e `npm run test:engine`, che misura l'accordo **con Lichess** su 12 partite già analizzate (almeno l'85% dei suoi Errori ed Errori gravi, al massimo il 3% di troppo). Non devono peggiorare.

Ordine in cui un'etichetta vince sull'altra (`verdictAt`): Scacco matto, Unica mossa, Geniale, Grande mossa, Errore grave, Errore, Imprecisione, Da manuale, La migliore, Ottima, Buona.

- **Da manuale:** le mosse, dall'inizio, finché la posizione è tra le aperture con un nome (`opening.ply` di Lichess). Se una di queste perde 5 punti o più vince il giudizio negativo.
- **Unica mossa:** quando c'era una sola mossa legale si scrive «Era l'unica mossa possibile» e niente altro (`forcedMoves` in `board/replay.ts`).
- Ottima, Buona, Da manuale e Unica mossa sono **solo testo** nella zona a sinistra di Rivedi: nessun simbolo sulla scacchiera, nessun effetto, nessun segno sulla linea della partita. Nessuna mossa resta senza spiegazione.
- Accanto all'etichetta, «Come si decide?» apre un foglio breve (`views/rivedi/HowDecided.svelte`) con la tabella in parole semplici. Niente nomi di altri siti nell'interfaccia.

Misurato sulle 34 partite d'esempio (`sentence.test.ts`): con le soglie di Lichess 250 Errori gravi, 128 Errori, 289 Imprecisioni; con la scala dell'app 188, 182 e 282.

Un'analisi del motore porta `by: 'stockfish'` sulla partita e sugli esercizi che ne nascono, e finché la prima passata non è completa `partial: true`. Un giudizio che sto guardando non cambia sotto gli occhi quando la seconda passata lo rifinisce (`held` in `views/rivedi/Game.svelte`).

**Un giudizio si dà una volta sola.** Finché il motore non ha finito con una mossa che può ancora guadagnare un'etichetta (non raggiunta, prima scelta del motore, o da tre linee: `awaitedOf` in `src/engine/record.ts`), a sinistra non si scrive «Ottima» o «Buona» ma «Stockfish sta ancora guardando questa mossa.», con la posizione dalle cifre che ci sono già. Quando l'etichetta arriva si mostra lì, subito; se non arriva, la mossa prende la sua parola in quel momento. A motore fermo, fallito o non permesso non si aspetta nulla.

## Da Lichess

`GET /api/games/user/{me}` e `POST /api/games/export/_ids` con `evals=true&clocks=true&accuracy=true&opening=true&division=true`, in JSON. **Solo percorsi `/api/`**: fuori da lì la richiesta preliminare del browser riceve 404 (skill `lichess-api`).

- Il campo `analysis` c'è solo se la partita è già stata analizzata su Lichess. Se c'è, si usa quello e il motore non parte.
- Se arriva dopo (l'utente l'ha chiesta sul sito), prende il posto della nostra.
- Senza analisi la partita si scorre subito: mosse, tempi, apertura. Intanto il motore lavora.

## Leggere i dati senza sbagliare

Tutto questo sta in `src/review/reading.ts`, con test sui dati veri di `src/demo/sample/games.json`.

- `moves` è in notazione algebrica inglese, separata da spazi. Si rigioca con `chessops` per avere posizioni e mosse UCI.
- `analysis[i]` è la valutazione **dopo** la mossa `i` (da 0). Quella prima è `analysis[i-1]`; prima della mossa 0 non c'è.
- `eval` è in centesimi di pedone, `mate` in mosse: **sempre dal punto di vista del Bianco**. `mate: -3` vuol dire che il Nero dà matto in 3.
- `best` (UCI) e `variation` (algebrica inglese) di `analysis[i]` riguardano la posizione **prima** della mossa `i`: cosa andava giocato. Ci sono solo sulle mosse giudicate. `variation` può essere una mossa sola.
- `judgment.name` vale `Inaccuracy`, `Mistake` o `Blunder`: è il giudizio di Lichess, che l'archivio conserva e l'app **non mostra** (mostra il suo, dalla scala sopra). `judgment.comment` è in inglese e non si mostra.
- `analysis` può avere **meno voci delle mosse**: succede con il matto finale. L'ultima mossa allora non ha valutazione.
- `clocks[i]` è il tempo rimasto a chi ha giocato la mossa `i`, dopo averla giocata, in **centesimi di secondo**. Può esserci una voce in più alla fine: l'orologio di chi doveva muovere quando la partita è finita. Tempo pensato per la mossa `i` (da 2 in su): `clocks[i-2] - clocks[i] + incremento`. Per la prima mossa di ciascuno non si sa.
- `players.{colore}.analysis`: `inaccuracy`, `mistake`, `blunder`, `acpl`, e con `accuracy=true` anche `accuracy` e `phases` (`opening`, `middlegame`, `endgame`: la precisione per fase, presente solo per le fasi giocate).
- `division.middle` e `division.end` sono le semimosse in cui cominciano mediogioco e finale. Possono mancare.
- `opening`: `eco`, `name` (in inglese, è un nome proprio) e `ply`.

## Giudizi ed effetti in Rivedi

Imprecisione, Errore, Errore grave: dalla scala dell'app, sulle valutazioni di Lichess se la partita l'ha analizzata lui, altrimenti su quelle di Stockfish. In più Scacco matto quando la mossa dà matto, che è un fatto delle regole. Solo queste, con Geniale e Grande mossa, hanno la parola grande, l'effetto, la luce e il segno sulla linea della partita.

## Le etichette positive

Lichess non le ha: sono sempre **di Stockfish**, anche in una partita analizzata da Lichess, e le frasi lo dicono. Le regole stanno in `src/engine/labels.ts`, con test. Una mossa che è un errore non ne riceve mai una; l'ultima mossa che dà matto ha la sua.

| Etichetta | Regola |
|---|---|
| **La migliore** | è la prima scelta del motore. Si dice accanto alla mossa, con il suo anello discreto: niente parola grande, niente luce, niente pausa |
| **Grande mossa** | è la prima scelta, la seconda perde almeno 10 punti di probabilità di vittoria (scala 0-100), non è l'unica mossa legale e non è ovvia: né una ripresa sulla stessa casa, né la presa di qualcosa lasciato in presa (`winsMaterial`), né la semplice ritirata di un pezzo attaccato da uno che vale meno (`escapes`) |
| **Geniale** | tutte le condizioni sotto. Entra in Rivedi con la sua animazione completa |

**Geniale è raro**, e servono tutte:
- è la prima scelta, o entro 2 punti;
- **offre un pezzo**, non un pedone (`offered`): dopo la mossa il pezzo mosso può essere preso e, facendo tutti i cambi legali su quella casa (ognuno prende con il pezzo che vale meno, e può fermarsi), chi muove ci rimette almeno 1 punto netto, contando ciò che la mossa ha catturato. Valori 1, 3, 3, 5, 9. Conta l'offerta, anche se conviene rifiutarla. **Non è un'offerta un semplice cambio**: il pezzo preso da uno che vale altrettanto o di più, che poi viene ripreso;
- la partita non era già vinta comunque: la seconda scelta sta sotto il 97%. Eccezione: il sacrificio porta a matto forzato;
- dopo la mossa chi muove ha almeno il 50%;
- **non è la semplificazione in una patta morta**: se dopo la mossa la posizione è pari (50% entro 2 punti) e la seconda scelta vale lo stesso entro 2 punti, niente Geniale (`demo0018`, 66...Txh7+).

**Una volta per posizione.** La stessa mossa nella stessa posizione (pezzi, tratto, arrocchi, en passant: `sameKey`) riceve Geniale o Grande mossa solo la prima volta; quando la posizione torna, la mossa è al più «La migliore» (`labelsOf` in `record.ts`).

Meglio perderne uno vero che regalarne uno falso. Misurato (`npm run test:engine`, `tools/engine/labels.slow.ts`): su 20 partite d'esempio, 1678 mosse, 6 Geniali e 39 Grandi mosse; in Morphy, Parigi 1858, sono Geniali 10.Cxb5, 13.Txd7 e 16.Db8+.

Le etichette stanno sulla partita (`labels`: semimossa → `Praise`, con la seconda scelta e la distanza), e la partita ha bisogno del motore finché non le ha (`needsEngine`). Frasi (`praiseSentence`): «Offre l'Alfiere in g6. È la prima scelta di Stockfish.», «È la prima scelta di Stockfish. La seconda, Cf3, vale 14 punti di probabilità di vittoria in meno.» Sulla linea della partita compaiono Geniale e Grande mossa (le mie con il simbolo, quelle dell'avversario con un punto); nel riepilogo, le mie, tra le cose fatte bene della loro fase. Un'etichetta che arriva mentre guardo la sua mossa aspetta la prossima visita, come i giudizi.

## Il riepilogo, fase per fase

All'apertura di una partita analizzata non si parte dalla mossa 1 ma dal riepilogo. Le regole stanno in `src/review/summary.ts`, scritte prima e provate da `summary.test.ts` su tutte le partite d'esempio: nessuna frase generata.

- **A sinistra:** risultato, avversario, precisione mia e sua, **una frase che riassume** (`headlineOf`), «Vai alla mossa decisiva».
- **A destra, «Com'è andata, fase per fase»:** Apertura, Mediogioco, Finale (`division`; se manca, una colonna sola). Per ognuna: le mosse che comprende e la precisione; **cosa ho fatto bene**, al massimo due punti; **cosa ho sbagliato**, al massimo tre punti, i più pesanti, e un clic porta a quella mossa; **un solo esercizio**.
- Fase non raggiunta: «non ci siete arrivati». Fase senza errori: lo dice («Nessun errore in questa fase.»), e non inventa un difetto.
- **I momenti** (`moments`, al massimo tre: i miei errori più pesanti, per giudizio e poi per punti persi) sono tra i punti sbagliati delle colonne, e l'azione principale li percorre: dal riepilogo «Vai alla mossa decisiva» (l'errore più pesante tra quelli che la frase nomina, lo stesso di «Qui.»), poi «Prossimo momento» per gli altri in ordine di partita, mai uno già visto.
- Le colonne ci sono da subito, con i nomi e le mosse; la precisione arriva a prima passata finita; i punti e gli esercizi arrivano **tutti insieme quando il motore non ha più niente da aggiungere** (`settled`): un'etichetta o un esercizio arrivati dopo sposterebbero ciò che si sta leggendo. Intanto una riga dice che Stockfish sta finendo.

Frasi delle colonne, ognuna con la sua regola: «Le prime 7 mosse sono tutte buone.» (almeno 3), «Hai seguito la teoria fino alla mossa 5.» (almeno 2 mosse mie da manuale), «12 mosse su 18 ottime o buone.» (almeno due terzi), «Una mossa Geniale: 25. Axg6.», «Hai trasformato il vantaggio in vittoria.» (solo se ero oltre +3 e mai più sotto +1,5), «27. Dd3: eri in netto vantaggio, dopo era in vantaggio l'avversario.», «Hai mancato un'occasione alla mossa 31 (Txd5).» (solo se l'avversario aveva sbagliato di almeno 10 punti e la mia risposta ne ha restituiti almeno 10).

La frase in cima, nell'ordine in cui si prova: persa per il tempo; abbandonata in posizione non peggiore; sfuggita dopo un vantaggio; decisa da uno o più errori (miei o dell'avversario); dominata; patta (equilibrata, o con un momento di netto vantaggio o svantaggio). Mai una frase sullo stile, mai «buon inizio» se non si può contare.

**L'esercizio di una fase** (`exerciseOf`):
- apertura sbagliata (un Errore mio, o due mosse sotto la soglia delle 5 punti) o lasciata presto (i nomi finiscono entro le prime due mosse di ciascuno) → «Ripassa l'apertura»;
- miei errori di quella fase che sono esercizi → «Allena questi N errori» (`#/allenati/errori/{partita}/{apertura|mediogioco|finale}`: solo quelli);
- mediogioco o finale senza errori allenabili ma con precisione sotto il 75% → puzzle di Lichess su quella fase (`#/allenati/puzzle/{mediogioco|finale}/{partita}`, temi `middlegame` e `endgame`, 5 puzzle).

Finiti gli esercizi si torna al riepilogo («Torna al riepilogo»), che mostra che sono stati fatti («4 errori allenati: tornano domani.», «Puzzle fatti: 4 su 5 al primo colpo.»; `train/phases.svelte.ts`).

## Frasi

Ogni frase deve essere vera e dimostrabile con un dato dell'analisi o con le regole del gioco. Le scrive `src/review/sentence.ts`, e `sentence.test.ts` rilegge ogni frase contro i dati per tutte le partite d'esempio, e rifà il conto del materiale per ogni frase che lo nomina.

**Il segno parla sempre di me:** `+` sono avanti io, `−` è avanti l'avversario, anche quando gioco col Nero. Nelle partite degli altri (Osserva) si usano i nomi dei colori.

| Dal mio punto di vista | Parole |
|---|---|
| sotto 0,5 | «La partita è pari» |
| da 0,5 a 1,5 | leggero vantaggio |
| da 1,5 a 3 | vantaggio |
| da 3 a 6 | netto vantaggio |
| oltre 6 | vantaggio decisivo |
| matto | matto in N |

> Eri in netto vantaggio (+3,5). Ora è in vantaggio l'avversario (−2,2). Meglio Af5.
> Resti in netto vantaggio, ma meno di prima: da +5,8 a +3,4. Meglio Td1.
> Eri già in svantaggio (−2,1). Così lo diventi di più (−4,0). Meglio h3.
> La partita era pari. Così l'avversario ha matto in 3. Meglio Rg1.
> Ottima: quasi come la migliore. Resti in vantaggio (+1,8).
> Buona. C'era di un po' meglio: Cf3.
> Da manuale: è la Difesa Alekhine.
> La migliore. Resti in leggero vantaggio (+0,9).

Mai «sta meglio», mai «pedoni» per dire una valutazione, mai due numeri senza parole. Le mosse dell'avversario usano le stesse frasi viste da me: «L'avversario ha sbagliato: ora sei in vantaggio (+2,4).» La mossa migliore è in notazione italiana (C A T D R), e in «Buona» si nomina solo se qualcuno l'ha data.

**Chi giudica** si vede sempre, in piccolo e una volta sola: «Analisi di Lichess.» o «Analisi di Stockfish, in questo browser.», più ciò che accanto è del motore («La mossa migliore è di Stockfish.», «La prima scelta è quella di Stockfish.», «Il seguito è di Stockfish.»). Nel riepilogo: «Secondo l'analisi di …».

### Il perché, quando è un fatto

Una conseguenza sola, ricavata dalla linea di risposta del motore (`consequenceOf` in `src/review/material.ts`):
- «Così perdi la torre», «un cavallo per un pedone»: solo se, seguendo la linea fino a una posizione senza catture in sospeso, il materiale cambia davvero di almeno un punto rispetto a prima della mossa. Si usano gli scambi veri (`exchange`), non la prima cattura. Valori 1, 3, 3, 5, 9;
- «Permetti matto in N»: lo dice già la valutazione;
- per la mossa migliore, a destra: «L'alfiere è salvo e resti a +3,5.» (`insteadLine`), con lo stesso controllo.

Se il conto non è netto, la frase non c'è (per esempio subito dopo una cattura, a scambio in corso). Meglio niente che una spiegazione sbagliata. **Niente piani o intenzioni**: mai «per attaccare», «perché minaccia», «indebolisce».

## Ogni posto risponde a una domanda sola

Su un errore la schermata dice tre cose, una per posto, e **nessuna due volte**.

**A sinistra: cos'è successo.** Il giudizio, la mossa, la frase («Eri in netto vantaggio (+3,5). Ora è in vantaggio l'avversario (−2,2). Così perdi un alfiere per un pedone.»). La mossa migliore **non** sta nella frase: sta a destra. Sotto, piccole, le mosse che puniscono («27… hxg6  28. Dxg6+»): si accendono mentre la scena va, e un clic mostra quella posizione sulla scacchiera grande (un altro clic, o Esc, riporta alla mossa).

**Al centro: cosa mi costa.** La scacchiera grande recita ciò che accade (`sceneOf` in `src/review/why.ts`, con test): la risposta del motore (`reply`) finché la conseguenza di `consequenceOf` è compiuta, al massimo quattro semimosse (`SCENE_MAX`), con un volo basso e il colpo del colore del giudizio; poi i pezzi tornano dov'erano. Se il materiale non cambia in modo certo: solo le prime due semimosse (`SCENE_PLAIN`), con il movimento normale, senza voli e senza frasi in più. La posizione «vera» non cambia mai: indirizzo, linea della partita e mossa restano quelli.
- Prima l'effetto dell'errore, poi la scena. Parte da sola **una volta per mossa** nella visita (`review/visit.ts`), solo per Errore ed Errore grave: un'imprecisione recita solo con il pulsante.
- Se la risposta di Stockfish non c'è ancora la destra la aspetta al massimo 2,5 secondi (`ANSWER_WITHIN`); se arriva dopo, o se intanto ho toccato qualcosa, la scena non parte: c'è il pulsante.
- **«Rivedi il perché»** rifà la scena; Esc o una mossa la fermano e rimettono la posizione vera.
- Per un errore dell'avversario la scena è come lo punisco io.

**A destra: cosa dovevo giocare.** Titolo **«Meglio 27. Af5»** (`betterTitle`; per l'avversario «Per lui era meglio 11… Af5»), sotto una riga ricavata dagli stessi fatti (`insteadLine`: «L'alfiere è salvo e resti a +3,5.»; se nulla è certo solo il valore, «Resti a −0,8.»). Poi la seconda scacchiera con la mossa giusta già giocata, i comandi e le mosse della linea (la `variation` di Lichess, o la linea di Stockfish).
- Mentre il centro recita la destra è attenuata e ferma. Finita la scena si accende e **allora** la mossa giusta si gioca, una volta, con un volo basso. **Mai due cose in movimento insieme.** Senza scena è accesa subito.
- A 21:9 la scacchiera prende l'altezza che c'è (circa 600 px a 2560×1080) e le mosse stanno in colonna alla sua destra; a 16:9 è larga quanto la colonna, con comandi e mosse sotto. In una finestra bassa cede la scacchiera, poi le mosse scorrono: i comandi restano sempre in vista.

Negli altri momenti la destra resta com'è: le fasi nel riepilogo, le linee accanto a una mossa buona o Geniale, coperta in «Trova la mossa», Stockfish in «Prova qui».

## La partita che torna indietro

Rivedi si apre sull'**ultima posizione**. Se i giudizi ci sono già, dopo un momento i testi ai lati sfumano e la partita si riavvolge: i pezzi tornano indietro una mossa dopo l'altra (`Board.back`), la scacchiera un po' inclinata (`Board.lean`), il cursore che corre sulla linea della partita, la luce verde quando ero avanti io e rossa quando lo era l'avversario (`lead` in `ui/light.ts`). Si ferma sulla posizione **prima** della mossa decisiva (`rewindTo`: l'errore più pesante tra quelli che la frase del riepilogo nomina, o il mio più pesante se non ne nomina; la stessa mossa di «Vai alla mossa decisiva»), la mossa vola e cade, e a sinistra compare, in grande, **«Qui.»**. Poi tornano i testi del riepilogo e la scacchiera resta su quella mossa.

- Il riavvolgimento dura al massimo 2,4 secondi (`REWIND_MS`; `rewindTimes` rallenta verso la fine), circa 6 in tutto.
- Un clic o un tasto saltano alla fine; «Vai alla mossa decisiva» funziona anche durante. Un tasto premuto prima che qualcosa si muova lo annulla e fa ciò che fa.
- Una volta sola per partita nella visita: riaprendola si trova lo stato finale.
- Solo se i giudizi ci sono già quando apro. Se Stockfish sta ancora lavorando resta la posizione finale, e quando finisce **non si muove niente da solo**.
- Nessun mio errore: si ferma sull'errore più pesante dell'avversario, con la luce verde. Nemmeno quello: resta la posizione finale.
- Con l'indirizzo di una mossa precisa, o con le animazioni spente: nessun riavvolgimento.

## Trova la mossa

Si torna alla posizione prima dell'errore, con linea e valutazione nascoste.

- Gioco la mossa migliore dell'analisi: **La migliore**, con il suo effetto.
- Gioco altro: mai «sbagliato». **Il motore la guarda** (`opinionOf`: la posizione prima e quella dopo, a 600.000 nodi). Entro 2 punti dalla sua scelta: **«Va bene anche questa»**, e vale come giusta. Altrimenti **«C'è di meglio»**, con la risposta di Stockfish sulla seconda scacchiera, e posso riprovare o vederla. Se il motore non può esistere resta «Lichess preferisce un'altra mossa» (o «Stockfish preferisce…»).
- Rigioco proprio la mossa della partita: lo si dice («È la mossa che hai giocato in partita»), senza chiedere al motore: è l'errore stesso.

Lo stesso vale per «I miei errori» in Allenati (`views/allenati/Run.svelte`): lì «Va bene anche questa» conta come giusta anche per il calendario. In un puzzle no: la soluzione è di Lichess.

## Prova qui

Da ogni posizione di Rivedi «Prova qui» libera i pezzi, per tutti e due: a ogni mossa Stockfish valuta la posizione (200.000 nodi), il numero grande e la barra si aggiornano, e la seconda scacchiera mostra «Stockfish giocherebbe». Un gesto solo riporta alla partita, sulla stessa mossa: il pulsante, Esc, o una mossa della linea. Non c'è con il motore chiuso.

## Accanto a una mossa che non è un errore

Su un errore la zona a destra dice che cosa c'era da giocare (vedi sopra). Su tutte le altre **non c'è il riepilogo della partita** (quello sta solo sulla prima schermata): ci sono le linee di quella mossa, sulla seconda scacchiera, con gli stessi comandi. Le regole stanno in `src/review/beside.ts`, con test.

| Mossa | Linee, in quest'ordine |
|---|---|
| Geniale | «Se accetta l'offerta» (o «Se accetti», per una mossa dell'avversario): la presa del pezzo offerto con il pezzo che vale meno, e il seguito del motore; sopra, il conto dei pezzi lungo quella linea («Dai un alfiere e prendi un alfiere e due pedoni.», «Dai la donna, poi è scacco matto.»). Poi «Come continua» |
| Grande mossa | «Come continua», «La seconda scelta» (quella che vale almeno 10 punti in meno) |
| Ottima, Buona | «La prima scelta» (di Lichess se l'ha data, altrimenti di Stockfish; mai se è la mossa giocata), «Come continua» |
| La migliore, Da manuale, Unica mossa | «Come continua» |
| Scacco matto, stallo, materiale insufficiente | nessuna: «La partita finisce qui.» |

- Il conto dei pezzi è lo stesso di `material.ts` (`swingAlong`): si dice solo ciò che le regole e la linea dimostrano, mai un piano o un'intenzione. Se la linea non cambia il materiale la frase non c'è.
- Le linee si chiedono a `probe` dopo 180 ms sulla mossa (scorrere con le frecce non chiede niente), o si prendono dal lavoro in corso se il motore sta analizzando proprio quella partita. Solo con `allowed('engine')`: altrimenti la zona dice che il motore è spento.
- Chi le ha fatte si dice accanto a chi giudica: «Analisi di Lichess. Le linee accanto sono di Stockfish.»
- «Rivedila», accanto a «Prova qui» su una mossa lodata, torna indietro di una mossa e la rigioca con il suo effetto.

## La scacchiera libera

`#/analisi` (`src/free/`, `views/analisi/Free.svelte`): una scacchiera senza partita, pezzi di tutti e due, FEN o PGN incollati, Stockfish accanto con tre linee (200.000 nodi, poi 1.500.000). La valutazione è per il Bianco, con il numero e le parole delle fasce di `standing`. È dello stesso `probe`, quindi dello stesso `pool.ts`: mai a tempo, mai durante una partita (skill `fair-play`).

## La schermata

Sinistra: il giudizio in grande (o la sola frase, per Ottima, Buona, Da manuale, Unica mossa), la mossa, la frase, il tempo pensato, chi giudica e «Come si decide?». Centro: la scacchiera con una barra del vantaggio sottile sul bordo. Destra: nel riepilogo le fasi; su un errore la mossa migliore, con la sua scacchiera e la sua linea; su ogni altra mossa la seconda scacchiera che gioca le sue linee, con le mosse cliccabili sotto. Sotto, a tutta larghezza: la partita su una riga, con vantaggio, giudizi e tempo pensato per ogni mossa. La luce prende il colore del giudizio (`ui/moveLight.ts`).

**Tutto si legge dal mio lato:** sulla linea della partita io sto sopra e l'avversario sotto («In vantaggio tu», «In vantaggio l'avversario»), e la barra accanto alla scacchiera fa lo stesso. La riga «Vantaggio del Bianco: da … a …» non esiste più.

Mentre il motore lavora la linea del vantaggio si disegna da sinistra a destra, al massimo dieci volte al secondo (`PUBLISH_EVERY`), e una riga dice «Stockfish analizza la partita, qui» con il conto delle posizioni (non letto ad alta voce a ogni passo).

La barra del vantaggio e la linea del tempo disegnano i numeri dell'analisi così come sono: per stare in uno spazio finito i centesimi di pedone si schiacciano con una curva fissa e monotona, che non è una valutazione nostra.
