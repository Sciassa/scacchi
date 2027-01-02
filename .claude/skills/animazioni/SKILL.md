---
name: animazioni
description: Regole per animazioni fluide fino a 240 Hz e tempi esatti degli effetti della scacchiera (Geniale, Errore grave, Scacco matto e gli altri). Da usare per qualsiasi cosa si muova, compresi trascinamento, transizioni e coda dei puzzle.
---

# Animazioni

A 240 Hz un fotogramma dura 4,17 ms. Il browser disegna alla frequenza del monitor solo se non lo ostacoliamo.

## Regole

1. Anima solo `transform` e `opacity`. Mai `width`, `height`, `top`, `left`, `box-shadow`, `filter`, `background-color`. Per un cambio di colore, sovrapponi un livello già colorato e anima la sua opacità.
2. Usa Web Animations API o transizioni CSS. `requestAnimationFrame` serve solo per il trascinamento e per ciò che dipende dal tempo reale, sempre calcolando dal timestamp.
3. Leggi il layout una volta, prima dell'animazione. Mai leggere e scrivere alternando.
4. `will-change` si mette all'inizio dell'effetto e si toglie alla fine.
5. **Interrompibile:** ogni scacchiera ha un numero di esecuzione. Una mossa nuova lo aumenta, annulla le animazioni in corso, rimuove i livelli temporanei e porta tutto allo stato finale corretto. Dopo ogni attesa, controlla che il numero sia ancora il tuo.
6. Lo stato logico cambia subito. L'animazione lo racconta, non lo decide.
7. Con `prefers-reduced-motion` o animazioni spente: stato finale immediato, colore delle case ed etichetta restano.
8. L'intensità "sobria" riduce ampiezze e opacità al 45%, non la durata.

**Trascinamento:** `pointermove` salva solo le coordinate, un unico `requestAnimationFrame` scrive il `transform`. Usa `setPointerCapture` e `touch-action: none` sul pezzo. Il layout si legge una volta, al `pointerdown`.

**Il pezzo in mano** (`Board.choose`, `lifting` in `src/board/drop.ts`, con test). Vale ovunque si scelga un pezzo: clic, trascinamento, tastiera, mossa prenotata.

- **La casa si accende** finché il pezzo è scelto (`.cb-sq.sel`): chiara e con una cornice, diversa dall'ultima mossa e dallo scacco, che restano dentro la cornice. Per una mossa prenotata prende il colore delle prenotate (`.sel.wish`).
- **Il pezzo si alza alla pressione del tasto**, non al rilascio: 140 ms, nello stile scelto in «Quando lasci un pezzo» (lo stesso gesto dell'atterraggio, al contrario). Resta alzato finché è scelto e scende con l'atterraggio quando si cambia idea: secondo clic, Esc, tasto destro, un altro pezzo (il primo scende mentre il secondo sale). Rimesso sulla propria casa dopo un trascinamento resta scelto.
- **Misura vera, mai un'immagine ingrandita.** In mano il pezzo è un riquadro 1,1 volte più grande (`cb-true`, `--held`) che poggia sulla base (`cb-held`, origine 50% 88%); l'animazione della salita è **sommata** (`composite: 'add'`) e parte da `scale(1/1,1)`, così un trascinamento che comincia a metà salita la continua senza salti e ciò che trasporta il pezzo è solo `translate` (più `rotate` con Oscillazione). Vale per ogni effetto che lascia un pezzo ingrandito: anche il pezzo in volo è disegnato alla misura più grande (`DRAWN`, 3,4 case) e mostrato più piccolo, mai ingrandito.
- **L'ombra non costa nulla per fotogramma.** Ogni sagoma è sfocata una volta sola quando si sceglie la serie (`src/board/shade.ts`) e diventa un secondo sfondo del pezzo, scritto come regola da `paintPieces` (mai una variabile CSS con dentro un'immagine: verrebbe riletta a ogni fotogramma): mai `filter` o `box-shadow` sui pezzi. Il pezzo alzato ha l'ombra a parte, nel livello sotto i pezzi (`.cb-cast`): più larga, più lontana, più leggera, mossa con `transform` e `opacity`. Le scacchiere piccole (`cb-mini`) non hanno ombre.
- «Sobrie» alza di meno (1,045); «Spente» e la preferenza di sistema non alzano nulla: resta la casa accesa.
- Niente di tutto questo ritarda la mossa: si gioca al rilascio o al secondo clic, e parte da dove il pezzo si trova.

**Quando lasci un pezzo** (`src/board/drop.ts`, con test; scelta in Aspetto, predefinita Oscillazione):

| | In mano | Al rilascio | Durata |
|---|---|---|---|
| Appoggio | più grande 1,1, dritto | scende, preme (0,95), si ferma | 230 ms |
| Oscillazione | più grande 1,1, si inclina con la velocità della mano, al massimo 16° | dondola smorzandosi sulla base e si raddrizza | 460 ms |
| Rimbalzo | più grande 1,1, dritto | cade, si schiaccia, rimbalza una volta | 340 ms |

- **La mossa parte al rilascio**, mai a fine animazione: `commit` gioca subito, poi `Board.land` anima. Né l'invio a Lichess né l'orologio aspettano.
- Sono due animazioni del solo `transform`, tutte e due da `fx.run`: lo scivolo fino al centro della casa (90-130 ms) e, sommato sopra (`composite: 'add'`), l'atterraggio. Il perno sta in una classe (`cb-land-press`, `cb-land-rock`, `cb-land-bounce`; `cb-lean` in mano), mai in uno stile scritto a mano. `stop()` le annulla e toglie le classi.
- Vale anche per il pezzo che torna indietro. Un'altra presa, una mossa mia o dell'avversario la interrompono pulita.
- Una mossa con un effetto suo (Geniale, Errore grave, matto…) tiene il suo effetto: l'atterraggio c'è solo con il giudizio neutro.
- L'inclinazione in mano non dipende dalla frequenza dello schermo (`sway` lavora sul tempo passato) e si ridisegna solo finché il pezzo non è dritto.
- «Sobrie» riduce l'ampiezza con `amp()`, «Spente» e la preferenza di sistema la tolgono: il pezzo si posa e basta.
- In partita la mossa trascinata sta comunque nei 400 ms (`brief.ts` conta anche l'atterraggio): Oscillazione viene accelerata, le altre due no.

**Nel mockup ci sono scorciatoie da non copiare,** perché obbligano il browser a ricalcolare o ridisegnare:
- la coda dei puzzle anima `width`, `left` e `top`: rifalla con `transform: translate() scale()`;
- l'etichetta si apre animando `width`: usa un contenitore che ritaglia e due `transform` opposti;
- le scie animano `strokeDashoffset`: usa un elemento allungato con `scaleX`;
- il trascinamento scrive lo stile a ogni evento del puntatore.

## Linguaggio

- Il movimento spiega: da dove viene il pezzo, cosa ha colpito, quanto conta la mossa.
- Più la mossa è importante, più spazio occupa l'effetto. Le mosse normali sono quasi invisibili: 170 ms più 22 ms per casa di distanza.
- Sulla scacchiera la curva di base è `cubic-bezier(.35,.05,.2,1)`. Nell'interfaccia è `cubic-bezier(.2,.85,.2,1)`: risposta entro 100 ms, controlli in 150-340 ms. Niente rimbalzi nell'interfaccia: il rimbalzo appartiene ai pezzi.
- L'interfaccia si muove solo in risposta a un gesto. Fa eccezione la colonna del tempo, che scende con l'orologio.
- Un solo effetto importante alla volta.

## Interfaccia

- **Viaggio della scacchiera.** Al cambio di sezione la stessa scacchiera va al nuovo posto e alla nuova misura in circa 600 ms: il layout cambia subito e un solo `transform` parte dalla posizione vista prima (`travel` in `ui/stage.svelte.ts`). Un secondo viaggio a metà del primo parte da dove si trova la scacchiera in quel momento.
- **Cambio dei contenuti.** Le zone ai lati escono in 220 ms ed entrano in 340 ms con 140 ms di ritardo. Solo opacità.
- **Luce.** Livelli già disegnati di cui cambia l'opacità, in 700 ms. Il colore si cambia solo sul livello spento. Mai `filter`, `backdrop-filter` o sfumature animate.
- **Colonna del tempo.** Una sfumatura alta quanto la finestra che scorre con `translateY` dentro un ritaglio: una sola animazione lineare per tutto il tempo rimasto, niente aggiornamenti a ogni fotogramma. Con le animazioni spente fa un passo al secondo.
- **Colori e sfondi non hanno transizioni**, nemmeno al passaggio del mouse: cambiano subito. Per sfumare un cambio di stato usa l'opacità.
- **Durante una partita dal vivo la luce mostra solo il tempo.** Niente colore di giudizio, niente lampo. Vedi `fair-play`.
- **Ciò che scorre da solo segue il ritmo scelto.** Una linea di mosse che si riproduce (seconda scacchiera di Rivedi, partita rivista, studio di una linea, risposte dell'avversario in Allenati) aspetta `paced(ms)` di `ui/pace.svelte.ts`: «Lenta» il doppio, «Veloce» la metà. Il ritmo si sceglie solo in Aspetto («Scorrimento delle mosse»), non sotto le scacchiere. Un'attesa che copre un effetto usa `unhurried`: mai più corta dell'effetto. Si ferma, si riprende e si scorre a mano con `ui/Transport.svelte`; un passo a mano mette in pausa; con le animazioni spente niente parte da solo.
- **Cambiando i colori dei pezzi** (Aspetto) i pezzi si girano uno dopo l'altro e mostrano la tinta nuova, mezzo secondo in tutto: `Board.turn` stringe ogni pezzo con `scaleX`, a metà gli dà i colori nuovi e lo riallarga, da `fx.run`; `stop()` lo annulla senza lasciare nulla. Non sulle scacchiere piccole, non con le animazioni spente, non mentre si trascina il selettore di un colore.
- **Frecce e cerchi disegnati a mano** compaiono in 120 ms e spariscono in 80, solo con l'opacità, da `board.animate`; con le animazioni spente ci sono o non ci sono, senza dissolvenza. Mentre si trascina non si legge il layout: la casa sotto il puntatore si calcola dalla misura presa al `pointerdown`, e l'anteprima si ridisegna in un `requestAnimationFrame` solo quando la casa cambia. Tornando su una posizione che li aveva (Rivedi, studio) ricompaiono subito.
- **Un tasto tenuto premuto non accumula animazioni.** Le ripetizioni del tasto (`held` di `navKey`) mettono la posizione con `setPosition`, senza `play`.

## Effetti

Gli anelli sono le case alla stessa distanza dalla casa di arrivo, contando anche le diagonali. Valori di partenza: rifiniscili guardandoli.

### Il volo

Nei momenti importanti il pezzo si stacca dalla scacchiera: prende spessore, viene verso chi guarda, gira su se stesso e ripiomba sulla casa, mentre la scacchiera si inclina e l'inquadratura lo segue. È **un effetto solo**, in `src/board/`: i numeri in `flight.ts` (puro, con test: 60 campioni al secondo, in case, gradi e millisecondi), le immagini in `solid.ts` (calcolate una volta per pezzo), gli elementi e i fotogrammi chiave in `air.ts`, l'aggancio in `Board.ts` (`PlayOptions.flight`). Il riferimento approvato è `riferimento/volo/`: valgono movimento, tempi e struttura, non il codice.

**Le fasi** (Cavallo, 1,7 s dal decollo all'impatto): fino al 10% si abbassa; fino al 48% sale veloce e rallenta in cima; fino al 76% resta sospeso mentre finisce la giravolta e va verso l'arrivo; poi precipita accelerando. All'impatto la casa prende il colore del giudizio, un anello si allarga, la scacchiera accusa il colpo e oscilla smorzandosi, i pezzi vicini sobbalzano con un ritardo che cresce con la distanza (`jolt`), il pezzo preso viene scagliato via rotolando **da sotto** quello che arriva, sempre rivolto a chi guarda: rotola di piatto e ruota sul proprio asse, mai inclinato in un altro verso (gli strati dello spessore si aprirebbero come fogli). Entro 0,9 s (`SETTLE`) la scacchiera è di nuovo piatta e compare l'etichetta. In cima la scacchiera è inclinata di 26°, ruotata di 4° e ingrandita di 1,3 volte (`VIEW`).

| Pezzo | Misura in cima (case) | Giri | Durata | Carattere |
|---|---|---|---|---|
| Pedone | 1,55 | 1 | 1,25 s | piccolo e svelto |
| Cavallo | 2,4 | 1 | 1,7 s | il salto di riferimento |
| Alfiere | 2,15 | 1 | 1,5 s | inclinato lungo la sua diagonale |
| Torre | 1,8 | 1 | 1,6 s | pesante: l'impatto più forte |
| Donna | 2,6 | 2 | 2,0 s | maestosa |
| Re | 1,6 | 1 | 1,9 s | un giro solo, lento |

**Tre tagli** (`Cut`): `full`; `short` (un giro, circa 1,1 s, inquadratura a metà); `low` (basso, senza giravolta, inquadratura quasi ferma). «Sobrie» usa sempre `low` (`cutAt`); «Spente» e il movimento ridotto non volano: stato finale subito, con case ed etichetta.

**Quando.** Geniale → `full`. Grande mossa → `short`. Scacco matto → il volo e poi il re (sotto), **ovunque, anche in partita**. Le altre mosse non volano. Scacchiere piccole (`mini`) mai.

**Regole del volo.**
- **Il pezzo non esce mai dallo schermo.** `shiftToFit` sposta l'inquadratura istante per istante, quanto basta; `flight.test.ts` lo prova da ogni casa a ogni casa, per ogni pezzo e taglio, a sette misure di finestra, e `e2e/run.mjs` lo rimisura sul documento vero.
- **Spessore, non un modello.** La sagoma piatta di sempre, ripetuta a strati solo mentre il pezzo è staccato: quattro strati (`LAYERS`), ognuno allargato di lato quanto serve a raggiungere il successivo per la fascia d'angolo in cui si trova (`BANDS`, `spread` in `solid.ts`), così di taglio il bordo è una superficie continua; di profilo esatto lo reggono le sezioni trasversali (`.cb-rib`). Il bordo è più chiaro verso le due facce (`edgeTone`), in un tono ricavato dal colore del pezzo (`bodyColour`: le parti chiare di un pezzo bianco, le scure di uno nero). Oltre il quarto di giro il pezzo è specchiato (`facing`): la faccia e la sua luce stanno sempre da un lato solo.
- **Solo `transform` e `opacity`, tutto da `fx.run`.** La sfocatura della scacchiera è una copia già sfocata disegnata una volta prima del decollo (`haze`), di cui cambia l'opacità; mentre la copre del tutto la scacchiera vera non viene disegnata. Ombre e riflesso sono immagini già pronte. **Mai `filter` animato.** Uno strato si mostra solo mentre si può vedere, con un gradino di opacità (`shown`); e mai un'opacità animata su un contenitore `preserve-3d`: lo schiaccerebbe.
- **Due ombre:** una stretta e scura a contatto, che svanisce appena il pezzo si alza, e una larga e morbida che si allontana e si allarga con l'altezza; stanno sul piano della scacchiera anche inclinata.
- **A riposo la scacchiera pesa come prima.** Tutto ciò che serve al volo sta in `.cb-air`, creato al decollo e tolto all'atterraggio (`air.clear()`, che `stop()` chiama in qualsiasi istante). Le immagini si preparano nei momenti liberi (`warm`), quando si sceglie la serie.
- **Se i fotogrammi cadono** (`watch`, `spare`) si toglie, in ordine: la sfocatura, il riflesso, metà degli strati. Mai rallentare il movimento. Il livello vale per la visita.
- **Niente ritarda la mossa.** La posizione è già quella nuova quando il pezzo decolla; `Board.impact` dice tra quanti millisecondi atterra, e la luce della stanza (`lightCues`) aspetta quell'istante.
- Arrocco: vola il re, la torre scivola. Promozione: atterra il pedone e diventa il pezzo nuovo. En passant: viene scagliato il pedone preso.

**Geniale** `#14a7bd`: il volo intero. La stanza si spegne mentre il pezzo è in aria e si accende all'impatto. Le case di partenza e arrivo prendono il colore all'atterraggio; prima, la casa lasciata è quella di un'ultima mossa qualsiasi.

**Grande mossa** `#8a63d2`: il volo corto. La luce della stanza arriva con l'impatto.

**La migliore** `#2f7fd1`: un solo anello, discreto.

**Imprecisione** `#d3a326`: il pezzo esita di lato, 420 ms.

**Errore** `#d9772b`: le case entro 2 anelli cedono all'80-94% e risalgono, 760 ms.

**Errore grave** `#cf4046`: il contrario di Geniale. Colpo secco, breve tremito orizzontale, crepe che partono dalla casa, il colore **scappa** verso i bordi a 38 ms per anello. Un secondo dopo torna dai bordi verso il centro.

**Scacco:** la casa del re pulsa di rosso, 520 ms.

**Scacco matto** (`mate` in `flight.ts`, `#mated` in `Board.ts`), circa 3,5 s, uguale ovunque e per chi lo dà come per chi lo riceve: il pezzo che matta vola e atterra (al massimo 1,6 s); una luce va da chi dà scacco al re (da tutti e due, se lo scacco è doppio; dal pezzo scoperto, se il matto è di scoperta); il re si alza, gira una volta e cade disteso; poi «Scacco matto». In partita parte solo a posizione già matta, cioè a partita finita: risultato e pulsanti compaiono subito e si possono premere, e un clic, un tasto o una partita nuova portano allo stato finale. In Allenati usa il taglio corto, così la fila avanza quando avanzava prima. Il distintivo «#» **sfuma insieme alla scritta** «Scacco matto» e non ricompare quando la posizione viene ridisegnata (frecce, scacchiera girata, partita riaperta): le altre etichette restano.

**Mosse normali:** sulle scacchiere grandi il pezzo si alza appena a metà strada e la sua ombra si stacca (`lift: 'shadow'`), dentro le durate di sempre; l'inquadratura resta ferma. In partita con meno di 20 secondi sul mio orologio non si alza (`lift: 'none'`). Sulle piccole e in Osserva scivola e basta. Una mossa trascinata tiene «Quando lasci un pezzo», senza aggiunte.

**Cattura normale:** il pezzo preso viene spinto nella direzione del colpo, si rimpicciolisce e svanisce in 330 ms.

**Arrocco:** re e torre si muovono insieme, la torre passa sopra. **Promozione:** il pedone si comprime e il nuovo pezzo si apre, 400 ms.

Durante le partite dal vivo valgono solo scacco, matto, mosse normali, cattura, arrocco e promozione, in versione breve: massimo 400 ms, tranne il matto. Nessun effetto di giudizio.

### Il riavvolgimento e la scena di Rivedi

Due momenti in cui la scacchiera grande si muove da sola, fatti degli stessi pezzi: mosse riprese (`Board.back`), l'inclinazione (`Board.lean`, una classe con la transizione del solo `transform`) e il volo.

| Momento | Tempi |
|---|---|
| La partita torna indietro | l'ultima posizione resta 0,7 s; i testi sfumano in 300 ms; le mosse tornano indietro in al massimo 2,4 s (`REWIND_MS`), ogni salto 200 ms, accavallati, più radi verso la fine (`rewindTimes`); 230 ms dopo l'ultimo la scacchiera si raddrizza, 170 ms dopo la mossa del momento vola intera; all'impatto «Qui.», che resta 1,25 s. Circa 6 s in tutto |
| La scena di un errore | dopo l'effetto dell'errore (1,9 s Errore grave, 1,2 s Errore; 380 ms se ci arrivo senza giocare la mossa); ogni semimossa con il volo basso (`low`), poi una pausa di 650 ms (`unhurried`); i pezzi tornano a casa in 240 ms l'uno |

- Il ritmo scelto (`paced`) allunga o accorcia riavvolgimento e pause entro limiti: il riavvolgimento sta tra 1,5 e 2,4 s, una pausa non scende sotto la durata dell'effetto che copre.
- **Mai due cose in movimento insieme:** mentre il centro recita, la seconda scacchiera aspetta attenuata; la sua mossa si gioca dopo.
- Tutto si interrompe: un clic o un tasto portano il riavvolgimento alla fine, Esc o una mossa fermano la scena, e la posizione vera torna con `setPosition`. Con le animazioni spente non c'è né l'uno né l'altra: la scacchiera si trova già sul momento, e la scena resta sul pulsante, senza voli.

## Suoni

Sintetizzati o brevi campioni propri. Legno per le mosse, colpo grave per l'impatto di un volo seguito da un accordo. Volume separato e suoni spenti finché l'utente non interagisce.
