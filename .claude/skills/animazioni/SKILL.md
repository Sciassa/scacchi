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
- **Misura vera, mai un'immagine ingrandita.** In mano il pezzo è un riquadro 1,1 volte più grande (`cb-true`, `--held`) che poggia sulla base (`cb-held`, origine 50% 88%); l'animazione della salita è **sommata** (`composite: 'add'`) e parte da `scale(1/1,1)`, così un trascinamento che comincia a metà salita la continua senza salti e ciò che trasporta il pezzo è solo `translate` (più `rotate` con Oscillazione). Vale per ogni effetto che lascia un pezzo ingrandito: anche il pezzo sospeso di Geniale è disegnato a 1,46 e rimpicciolito lungo il volo.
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
- **Ciò che scorre da solo segue il ritmo scelto.** Una linea di mosse che si riproduce (seconda scacchiera di Rivedi, partita rivista, studio di una linea, risposte dell'avversario in Allenati) aspetta `paced(ms)` di `ui/pace.svelte.ts`: «Lenta» il doppio, «Veloce» la metà. Un'attesa che copre un effetto usa `unhurried`: mai più corta dell'effetto. Si ferma, si riprende e si scorre a mano con `ui/Transport.svelte`; un passo a mano mette in pausa; con le animazioni spente niente parte da solo.
- **Frecce e cerchi disegnati a mano** compaiono in 120 ms e spariscono in 80, solo con l'opacità, da `board.animate`; con le animazioni spente ci sono o non ci sono, senza dissolvenza. Mentre si trascina non si legge il layout: la casa sotto il puntatore si calcola dalla misura presa al `pointerdown`, e l'anteprima si ridisegna in un `requestAnimationFrame` solo quando la casa cambia. Tornando su una posizione che li aveva (Rivedi, studio) ricompaiono subito.
- **Un tasto tenuto premuto non accumula animazioni.** Le ripetizioni del tasto (`held` di `navKey`) mettono la posizione con `setPosition`, senza `play`.

## Effetti

Gli anelli sono le case alla stessa distanza dalla casa di arrivo, contando anche le diagonali. Valori di partenza: rifiniscili guardandoli.

**Geniale** `#14a7bd`, circa 2,2 s. È il riferimento per tutti gli altri.
1. *0 ms* Tutte le case tranne partenza e arrivo si scuriscono al 74% in 150 ms. Le due case prendono il colore dell'effetto.
2. *0-450 ms* Il pezzo vola in diagonale e **supera** la casa di arrivo: si ferma sopra di essa di quasi una casa (metà se è sul bordo alto), ingrandito 1,42 volte. Sotto, l'ombra si allarga.
3. *450-780 ms* Resta sospeso, con una deriva appena percettibile.
4. *780-900 ms* Cade di colpo.
5. *900 ms, impatto* Il pezzo catturato viene scagliato via. La scacchiera si inclina di 3,6° verso il punto colpito e torna a posto in 820 ms: è l'unico momento tridimensionale. Il pezzo si schiaccia leggermente per 320 ms.
6. *Onda* A 62 ms per anello, dalla casa colpita: la casa si riaccende, lampeggia del colore dell'effetto, si contrae all'84% e torna, i pezzi sopra fanno un salto del 14%.
7. *+110 ms* Compare l'etichetta `!!`, poi si apre in "Geniale", resta e si richiude nel solo simbolo.

**Grande mossa** `#8a63d2`: una scia segue il percorso, poi un'onda di 3 anelli a 70 ms. Inclinazione 1,6°.

**La migliore** `#2f7fd1`: un solo anello, discreto.

**Imprecisione** `#d3a326`: il pezzo esita di lato, 420 ms.

**Errore** `#d9772b`: le case entro 2 anelli cedono all'80-94% e risalgono, 760 ms.

**Errore grave** `#cf4046`: il contrario di Geniale. Colpo secco, breve tremito orizzontale, crepe che partono dalla casa, il colore **scappa** verso i bordi a 38 ms per anello. Un secondo dopo torna dai bordi verso il centro.

**Scacco:** la casa del re pulsa di rosso, 520 ms.

**Scacco matto:** una scia fino al re, poi buio all'80% tranne il re e chi lo colpisce. Il re vacilla, cade di lato e si assesta, 760 ms. All'impatto un'onda chiara a 74 ms per anello riaccende la scacchiera e i pezzi vincitori fanno due piccoli salti in sequenza. Il distintivo «#» **sfuma insieme alla scritta** «Scacco matto» e non ricompare quando la posizione viene ridisegnata (frecce, scacchiera girata, partita riaperta): le altre etichette restano.

**Cattura normale:** il pezzo preso viene spinto nella direzione del colpo, si rimpicciolisce e svanisce in 330 ms.

**Arrocco:** re e torre si muovono insieme, la torre passa sopra. **Promozione:** il pedone si comprime e il nuovo pezzo si apre, 400 ms.

Durante le partite dal vivo valgono solo gli ultimi cinque, in versione breve: massimo 400 ms, tranne il matto.

## Suoni

Sintetizzati o brevi campioni propri. Legno per le mosse, colpo grave per l'impatto di Geniale seguito da un accordo che sale con l'onda. Volume separato e suoni spenti finché l'utente non interagisce.
