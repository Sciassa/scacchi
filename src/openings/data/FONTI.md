# Le idee delle aperture: da dove vengono

I testi di `ideas.json` (in una frase, che cosa vuole il Bianco, che cosa vuole il Nero, la parola, l’errore tipico) sono scritti a mano, in italiano,
a partire dalle pagine elencate qui sotto, lette nel mese 2026-12. Sotto ogni frase c’è il passo che la sostiene, nella lingua della fonte.
Una frase senza fonte non c’è: dove le fonti non descrivono un errore tipico con le sue mosse, l’errore manca, e con lui il passo «L’errore da punire».
Le mosse citate sono verificate da `src/openings/ideas.test.ts`, che le rigioca una per una; ogni errore tipico è stato fatto guardare anche a Stockfish
(`tools/traps.mjs`): la mossa detta sbagliata deve perdere davvero e la punizione deve funzionare.

Fonti: Wikibooks, *Chess Opening Theory* (CC BY-SA 4.0) e Wikipedia in inglese e in italiano (CC BY-SA 4.0).

## La parola

Sotto il nome di un’apertura, in Esplora, c’è una parola sola. Viene da ciò che la fonte dice, con questi criteri:

- **Solida**: la fonte la dice solida, sana, sicura, affidabile, difficile da scardinare.
- **Vivace**: la fonte la dice tagliente, tattica, aggressiva, dinamica, a doppio taglio, complicata, rischiosa.
- **Classica**: la fonte la dice classica, tra le più antiche, o fedele ai principi classici (centro e sviluppo rapido).
- **Diretta**: la fonte la dice diretta, semplice, lineare, forzante, o che apre il centro o attacca subito.

Dove nessuna delle quattro è sostenuta da un passo, la parola non c’è.

## King's Pawn Game

**In una frase.** Apri con 1. e4: liberi la strada alla donna e a un alfiere e cominci subito a lottare per il centro della scacchiera.

- «1. e4 opens lines to develop the queen and the king's bishop. It also fights for control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Il Bianco.** Il Bianco vuole due pedoni affiancati al centro, in e4 e in d4. Finché ha un pedone in e4, può portare il cavallo in f3 senza che un pedone nero lo scacci.

- «The main idea is to find a way to prevent White from achieving or maintaining a two-pawn centre with both e4 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>
- «as long as there's a white pawn on e4, there can't be a black pawn on e4, which means White's g1-knight can be developed to f3 without fear of getting kicked away by a pawn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Il Nero.** Il Nero cerca di impedire al Bianco di tenere due pedoni al centro. Le risposte più giocate, 1… e5 e 1… c5, controllano tutte e due la casa d4.

- «The main idea is to find a way to prevent White from achieving or maintaining a two-pawn centre with both e4 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>
- «Black has two pawn pushes that control the d4 square: 1...e5, the open game, and 1...c5, the Sicilian defence. It is no accident that these are the most popular continuations at all levels.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**L’errore tipico.** Dopo 2. Dh5 e 3. Ac4 donna e alfiere puntano insieme al pedone f7, difeso solo dal re. Se il Nero attacca la donna con 3… Cf6, lascia f7 indifeso: 4. Dxf7# è scacco matto. Giusta è 3… g6, che chiude la strada alla donna.

- «The f7 square is the weakest point in Black's position at the start of the game, because it is the only square guarded only by Black's king.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Qh5>
- «At the lower level many players may be tempted to play 3…Nf6?? attacking White’s queen. However, Black leaves f7 undefended, and White can play the move they were intending to play when 2. Qh5 was played: 4. Qxf7#!, known as the Scholar’s Mate.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Qh5/2...Nc6/3._Bc4>
- «The two decent replies are 3...g6 and 3...Qe7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Qh5/2...Nc6/3._Bc4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 50,4 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0.

## Queen's Pawn Game

**In una frase.** Apri con 1. d4: prendi il centro con un pedone che la donna già difende e apri la strada all’alfiere c1.

- «With 1. d4 White looks to take over control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «1. d4 is also a developing move in that it opens a diagonal for the queen's bishop to venture into the game later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «As the d4 pawn is already supported by the queen, the opening moves of Queen's Pawn games tend to be less forcing than King's Pawn games.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>

**Il Bianco.** Il Bianco vuole due pedoni affiancati al centro: se il Nero lo lascia fare, spinge anche il pedone e in e4 e porta fuori i pezzi con comodo, in tutto lo spazio che ha preso.

- «If allowed, White could play 2. e4 next and achieve a big, two-pawn centre, and develop comfortably in all the space that affords them.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>

**Il Nero.** Il Nero non vuole lasciargli tutto il centro, quindi controlla la casa e4: con 1… d5, che mette un pedone al centro, oppure con 1… Cf6, che intanto porta fuori un cavallo.

- «The chief approach to preventing 2. e4 is to control the e4-square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «1...Nf6, the Indian defence, controls e4 while developing a knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «1...d5 is the classical approach to fighting for the centre: occupying it with pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5>

**L’errore tipico.** Se giochi 2. Ag5 e il Nero arriva a spingere 5… e5, non prendere quel pedone. Dopo 6. dxe5 la donna nera dà scacco con 6… Db4+ e attacca insieme il re e l’alfiere rimasto solo in h4: l’alfiere è perso.

- «The game may continue 2...h6 (forces the bishop to move back to a more vulnerable square, if White wishes to keep the pin) 3. Bh4 c6 4. e3 Qb6 5. Qc1 (to defend b2) e5! =, and White may not take 6. dxe5?? because of the tactic ...Qb4+! forking the bishop, now stranded on h4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 30,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,5 dalla sua scelta.

## Indian Defense

**In una frase.** Rispondi a 1. d4 con 1… Cf6: porti fuori un cavallo, controlli la casa e4 e non decidi ancora dove mettere i pedoni del centro.

- «Black controls e4 while developing a knight. This is the most flexible response to 1. d4. Black doesn't commit a pawn to the centre yet.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>

**Il Bianco.** Il Bianco vuole due pedoni al centro. Con 2. c4 prende più spazio e controlla la casa d5; poi può portare il cavallo dietro i pedoni e spingere in e4.

- «White would like two pawns in the centre if possible.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>
- «2. c4 is the main line: White takes more space and controls the important d5 square. After 2. c4, White can develop their knight behind their pawn line and perhaps play e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>

**Il Nero.** Il Nero sviluppa (porta fuori) il cavallo senza impegnare i pedoni. Può lasciare che il Bianco costruisca un centro di pedoni e attaccarlo più tardi con spinte di pedone al momento giusto.

- «they can fight for the centre in the hypermodern way: controlling it from afar with pieces, allowing White to construct their pawn centre but undermining it later with timely pawn advances.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>

## Sicilian Defense

**In una frase.** Rispondi a 1. e4 con il pedone c: controlli la casa d4 dal lato e vuoi cambiarlo con il pedone d bianco, per restare con due pedoni centrali contro uno.

- «Black controls the d4 square with a flank pawn, asserting that trading their flank c-pawn for White's d-pawn will surely be to their advantage, as it will leave them with two central pawns to White's one.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>

**Il Bianco.** Il Bianco porta fuori i pezzi più in fretta e per questo vuole aprire il gioco: di solito gioca 2. Cf3 e poi spinge il pedone in d4, per riprendere lì con il cavallo.

- «Therefore White will be able to develop faster, and the most principled way to press this advantage is to open the position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>
- «2. Nf3 is the Open Sicilian. This prepares 3. d4 cxd4 and White can recapture with the knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>

**Il Nero.** Il Nero vuole cambiare il suo pedone laterale con un pedone centrale del Bianco. Poi usa la colonna c, rimasta aperta, e sogna di spingere un giorno il pedone in d5.

- «Black would love to one day achieve d5, and exploit the c-file should it open.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>

**La parola.** Vivace

- «the move contests control of the d4-square, but breaks symmetry immediately, often leading to dynamic and sharp positions.» — <https://en.wikipedia.org/wiki/Sicilian_Defence>

**L’errore tipico.** Dopo 2… d6, 3. c3, 3… Cf6 e 4. Ae2 il pedone e4 sembra regalato. Non prenderlo: a 4… Cxe4 segue 5. Da4+. La donna dà scacco e insieme attacca il cavallo: parato lo scacco, il cavallo è perso.

- «The most frequent continuation is 3...Nf6 4.Be2, when 4...Nxe4? loses to 5.Qa4+» — <https://en.wikipedia.org/wiki/Sicilian_Defence>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 31,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## King's Knight Opening

**In una frase.** Con 2. Cf3 porti fuori un pezzo, controlli il centro e attacchi subito il pedone nero in e5: è il modo più giocato di cominciare.

- «White develops a piece to a more active square, asserts control in the centre and over the d4 square, and attacks Black's e5-pawn. This is the most common opening played in chess.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>

**Il Bianco.** Il Bianco vuole sviluppare (portare fuori i pezzi) e insieme creare una minaccia: il cavallo in f3 va su una casa attiva, controlla il centro e la casa d4 e attacca il pedone e5.

- «White develops a piece to a more active square, asserts control in the centre and over the d4 square, and attacks Black's e5-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>

**Il Nero.** Il Nero deve scegliere: difendere il pedone o contrattaccare. Di solito lo difende con 2… Cc6, che porta fuori un pezzo e controlla anche d4. Con 2… Cf6 attacca invece il pedone bianco in e4.

- «Black now chooses: defend the pawn, or counter-attack?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>
- «This develops a piece while also defending e5. A key advantage of 2...Nc6 over alternative moves is that 2...Nc6 controls both e5 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>
- «2...Nf6 develops a piece while counter-attacking White's e4 pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>

**L’errore tipico.** Difendere il pedone con 2… f6 non funziona: il Bianco prende lo stesso con 3. Cxe5. Se il Nero riprende con 3… fxe5 arriva 4. Dh5+ e, dopo 4… g6, 5. Dxe5+: la donna attacca insieme il re e la torre in h8, e la torre cade.

- «3. Nxe5 snaps off the pawn and opens up White's queen. Then if 3...fxe5? the typical refutation is 4. Qh5+! g6 5. Qxe5+ forking the king and Black's rook on h8.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f6>
- «4...g6 loses to 5.Qxe5+, forking king and rook» — <https://en.wikipedia.org/wiki/Damiano_Defence>
- «recommended the more reputable 2...Nc6 instead» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f6>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 14,4 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 1,1 dalla sua scelta; la mossa giusta ne perde 0.

## Zukertort Opening

**In una frase.** Cominci con 1. Cf3: un cavallo in f3 serve quasi sempre, mentre un pedone spinto non torna indietro. Così tieni aperte le tue scelte.

- «White reckons that Nf3 will almost certainly be a useful move sooner or later, whereas every pawn move is an irrevocable commitment, so 1. Nf3 keeps White's options open.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>

**Il Bianco.** Il Bianco impedisce al Nero di spingere il pedone in e5. Poi guarda come si schiera l’avversario e porta la partita nell’apertura che preferisce.

- «By playing 1.Nf3, White prevents Black from playing 1...e5, and keeps future move options open.» — <https://en.wikipedia.org/wiki/Zukertort_Opening>
- «White can feel out how Black wishes to play then transpose into their preferred line.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>

**Il Nero.** Il Nero di solito toglie al Bianco la spinta in e4: gioca 1… Cf6 oppure 1… d5, che prende anche spazio al centro.

- «Black's main way to play is to deny White 2. e4 with either 1...Nf6 or 1...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>
- «1...d5 takes space in the centre and prevents White from playing 2. e4?.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>

**La parola.** Solida

- «by others such as Aron Nimzowitsch as "certainly the most solid move» — <https://en.wikipedia.org/wiki/Zukertort_Opening>

**L’errore tipico.** Il cavallo in f3 controlla la casa e5. Se il Nero ci spinge lo stesso il pedone con 1… e5, il Bianco lo prende con 2. Cxe5: il Nero ha perso subito un pedone.

- «Because 1. Nf3 controls the e5 square, 1...e5? would be quite bad.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>
- «1...e5? has a name, the Ross gambit, but just loses a pawn immediately. If played anyway, it's sometimes with the idea of 2. Nxe5 Nc6?!» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 11,6 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,8 dalla sua scelta.

## Queen's Gambit

**In una frase.** Con 2. c4 offri un pedone sul lato per prenderti il centro: se il Nero lo cattura, smette di controllare la casa e4.

- «White offers a pawn in order to gain control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>
- «By accepting the gambit Black loses control of e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). offri un pedone sul lato per prenderti il centro.

**Il Bianco.** Il Bianco vuole il centro. Se il Nero prende in c4, il pedone in più dura poco: tenerlo non è pratico, e il Bianco può riprenderlo e prendersi più centro portando un pedone anche in e4.

- «Black is up a pawn but only temporarily, as it turns out it's impractical for Black to hold onto it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>
- «White can reclaim the gambitted pawn and take a bigger share of the centre with 3. e4, discovering an attack on c4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

**Il Nero.** Il Nero di solito rifiuta e tiene un pedone in d5. Lo sostiene con 2… e6 o con 2… c6: così, se il Bianco cambia in d5, riprende con un pedone e continua a controllare e4.

- «Most Black players choose to decline the gambit.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>
- «If Black allows White to play 3. cxd5, they would like, ideally, to retake with a pawn so as to keep a pawn on d5, controlling e4. Therefore the most common ways of declining are 2...e6, the Queen's gambit declined, or 2...c6, the Slav defence.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

**La parola.** Classica

- «The Queen's gambit is one of the oldest openings in chess.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

**L’errore tipico.** Se il Nero prende con 2… dxc4 e poi vuole tenersi il pedone a ogni costo, sbaglia. Dopo 3. e3 lo difende con il pedone b, ma su 4. a4 e 5. axb5 riprendere con 5… cxb5 apre la diagonale verso la torre a8: 6. Df3 la attacca e il Nero perde un pezzo.

- «An opening trap where Black tries clinging onto the pawn now on c4 was pointed out by Alessandro Salvio in 1604. After 3.e3, Black defends the pawn with 3...b5?, after 4.a4 c6 5.axb5 cxb5??, the a8–h1 diagonal is fatally weakened and 6.Qf3 Nc6 (preventing 7.Qxa8) 7.Qxc6 wins a minor piece.» — <https://en.wikipedia.org/wiki/Queen's_Gambit>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 17,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,3 dalla sua scelta.

## English Opening

**In una frase.** Apri con 1. c4: controlli la casa d5 dal lato e resti libero di cambiare strada, spesso verso un’apertura di pedone di donna.

- «White begins the fight for the centre by staking a claim to the d5-square from the wing, in hypermodern style.» — <https://en.wikipedia.org/wiki/English_Opening>
- «The resulting positions often resemble those that arise from 1. d4 openings rather than 1. e4 openings, and the move d4 is frequently played later on.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c4>
- «it is still effective in controlling the d5 square and is highly flexible, allowing for easy transpositions into other openings» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c4>

**Il Bianco.** Il Bianco comincia la lotta per il centro dal fianco. Il pedone c è già avanti, quindi il cavallo in c3 non lo chiuderà; spesso più tardi arriva anche il pedone d in d4.

- «Additionally, White ensures that the c-pawn will not be blocked behind a knight on c3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c4>
- «the move d4 is frequently played later on» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c4>

**Il Nero.** Il Nero ha tre strade principali: 1… Cf6, la più giocata, che porta fuori un cavallo; 1… e5, che mette un pedone al centro; 1… c5, che copia la mossa del Bianco.

- «Opening theoreticians who write on the English Opening divide it into three broad categories, generally determined by Black's choice of defensive setup.» — <https://en.wikipedia.org/wiki/English_Opening>
- «1...Nf6 (the Anglo-Indian Defense) is the most common response to 1.c4» — <https://en.wikipedia.org/wiki/English_Opening>
- «The Symmetrical Defence (classified A30–39 in ECO) is 1...c5, and is so named because both of the c-pawns are advanced two squares, maintaining symmetry.» — <https://en.wikipedia.org/wiki/English_Opening>
- «The Reversed Sicilian (classified A20–29 in ECO) is another broad category of defence, introduced by the response 1...e5.» — <https://en.wikipedia.org/wiki/English_Opening>

**La parola.** Solida

- «It is now recognised as a solid opening that may be used to reach both classical and hypermodern chess positions.» — <https://en.wikipedia.org/wiki/English_Opening>
- «The opening is considered reliable and flexible.» — <https://en.wikipedia.org/wiki/English_Opening>

## Ruy Lopez

**In una frase.** Con 3. Ab5 attacchi il cavallo che difende il pedone e5: porti fuori i pezzi in fretta, sei già pronto ad arroccare (mettere il re al sicuro) e punti al centro.

- «White threatens to trade off Black's c6 knight, the defender of e5, so indirectly threatens to win the pawn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>
- «White is playing for quick development (they are ready to castle already) and control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

**Il Bianco.** Il Bianco vuole sviluppare (portare fuori i pezzi) in fretta e comandare al centro: più avanti spinge i pedoni in c3 e in d4 per avere lì più pedoni del Nero.

- «White is playing for quick development (they are ready to castle already) and control of the centre. They'd like to eventually play c3 and d4 to build a pawn majority in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

**Il Nero.** Il Nero vuole portare il cavallo in f6: sviluppa un pezzo e minaccia il pedone e4, che non è difeso. Lo fa subito, oppure dopo aver scacciato l’alfiere con 3… a6.

- «Usually, Black wishes to play ...Nf6, which develops a piece while threatening to take White's undefended e4 pawn, so the most common lines are to develop the knight straight away (3...Nf6) or after first kicking the bishop (3...a6 usually followed by 4...Nf6).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

**La parola.** Classica

- «White is playing for quick development (they are ready to castle already) and control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

## French Defense

**In una frase.** Rispondi a 1. e4 con 1… e6: prepari la spinta del pedone in d5 e, se il Bianco lo prende, riprendi con il pedone e tieni un posto al centro.

- «If they were to play ...d5 immediately, White could take it, so first Black supports ...d5 with another pawn move. This way, they can recapture and keep a pawn on the d5 square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e6>

**Il Bianco.** Il Bianco gioca quasi sempre 2. d4 e mette due pedoni al centro. Dopo 2… d5 deve scegliere: difendere il pedone e4 con un cavallo, spingerlo in e5 oppure cambiarlo in d5.

- «White can now play 2. d4 and build a two pawn centre―which they almost invariably do―and Black can continue 2...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e6>
- «White can defend the e4-pawn with 3.Nc3 or 3.Nd2, advance it with 3.e5, or exchange it with 3.exd5.» — <https://en.wikipedia.org/wiki/French_Defence>

**Il Nero.** Il Nero attacca presto il centro bianco con il pedone c e prende spazio sul lato di donna. Il prezzo da pagare: il pedone e6 chiude la strada all’alfiere in c8, che fatica a uscire.

- «Black usually plays ...c5 soon after, attacking White's pawn centre and gaining space on the queenside.» — <https://en.wikipedia.org/wiki/French_Defence>
- «The trade-off in supporting ...d5 with ...e6 is that it obstructs Black's queen-side bishop and makes it harder to develop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e6>

**La parola.** Solida

- «The French has a reputation for solidity and resilience» — <https://en.wikipedia.org/wiki/French_Defence>

**L’errore tipico.** Quando il Bianco ha spinto in e5 e gioca 6. Ad3, il pedone d4 sembra da prendere. Ma 7… Cxd4 perde la donna: dopo 8. Cxd4 e 8… Dxd4 arriva 9. Ab5+, uno scacco che apre la strada alla donna bianca verso quella nera. Gioca prima 7… Ad7.

- «6.Bd3 is the Milner-Barry Gambit. The main line continues 6...cxd4 7.cxd4 Bd7 (7...Nxd4?? 8.Nxd4 Qxd4 9.Bb5+, winning Black's queen)» — <https://en.wikipedia.org/wiki/French_Defence>
- «The main line of the Advance Variation continues 3...c5 4.c3 Nc6 5.Nf3. There are then several common fifth moves for Black; 5...Qb6 is the most common» — <https://en.wikipedia.org/wiki/French_Defence>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 33,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,8 dalla sua scelta; la mossa giusta ne perde 0.

## King's Indian Defense

**In una frase.** Lasci per ora il centro al Bianco e porti l’alfiere in g7: da lì preme sul centro da lontano, e più tardi lo attacchi con i pedoni.

- «Their idea idea is to concede the centre for now, pressure it from afar with the bishop on g7, and plan a pawn break with either ...c5 or ...e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7>

**Il Bianco.** Il Bianco si prende il centro che gli viene lasciato: con 3. Cc3 prepara 4. e4. Di solito poi arrocca (mette il re al sicuro) e attacca sul lato di donna, dove ha più spazio.

- «3. Nc3 is the main move. This prepares to play e4. Usually, White employs a set-up with Be2, Nf3 and O-O and will attack on the queen's side.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6>
- «while White will often launch their own attack on the queenside where they have the space advantage» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7>
- «with 4. e4, White takes over the centre that Black has conceded» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7/4._e4>

**Il Nero.** Il Nero mette l’alfiere in fianchetto (in g7, sulla diagonale lunga). Poi colpisce il centro con il pedone c o con il pedone e, e spesso attacca dal lato del re spingendo il pedone f.

- «With 2...g6, Black intends to fianchetto their dark square bishop with ...Bg7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6>
- «One of the common plans for Black is to launch a kingside attack with f5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7>
- «plan a pawn break with either ...c5 or ...e5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7>

**La parola.** Vivace

- «It is a dynamic opening, exceptionally complex» — <https://en.wikipedia.org/wiki/King's_Indian_Defence>

**L’errore tipico.** Se dopo l’arrocco, 4… 0-0, il Bianco spinge 5. e5, il cavallo attaccato deve tornare indietro con 5… Ce8. Portarlo sul bordo con 5… Ch5 è un errore: 6. g4 lo attacca e il cavallo non ha più una casa dove andare. Perdi un pezzo.

- «4...O-O is also playable as, if 5. e5, Black can save the knight on the newly-available e8 square (5...Nh5?? 6. g4 traps the knight)» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7/4._e4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 33,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 1,4.

## Caro-Kann Defense

**In una frase.** Rispondi a 1. e4 con 1… c6: prepari la spinta del pedone in d5 e, se il Bianco lo prende, riprendi con il pedone c.

- «Black prepares to play 2...d5, with the c pawn ready to take back should White take it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). prepari la spinta in d5 e riprendi col pedone c.

**Il Bianco.** Il Bianco mette due pedoni al centro con 2. d4. Dopo 2… d5 sceglie: cambiare i pedoni, avanzare in e5 per prendere spazio, oppure difendere il pedone e4.

- «By not making a threat or controlling d4, Black allowed White to put two pawns in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>
- «Options include trading pawns, advancing the e-pawn to e5, or defending the e4 pawn with a piece or pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>
- «where White immediately secures a space advantage» — <https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence>

**Il Nero.** Il Nero vuole un pedone al centro senza chiudere il proprio alfiere dietro i pedoni, come capita nella Difesa Francese. In cambio il suo cavallo non può più andare in c6.

- «Compared to the French defence, which prepares 2...d5 with 1...e6 instead, this avoids blocking in Black's own bishop, but at the cost of preventing Black from playing Nc6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>

**La parola.** Solida

- «Its reputation is largely the same today: a solid, defensive reply to e4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>

**L’errore tipico.** Dopo 4… Cd7 il Bianco gioca 5. De2. Se ora il Nero porta fuori l’altro cavallo con 5… Cgf6, arriva 6. Cd6#: è scacco matto, perché il re nero è chiuso dai suoi stessi pezzi. Bisogna giocare 5… Cdf6.

- «Black must also beware of the quick mating trap for White, 5.Qe2 Ngf6?? 6.Nd6# (smothered mate), but after 5...Ndf6, Black enjoys a solid position.» — <https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 44,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0,6.

## Slav Defense

**In una frase.** Rispondi al Gambetto di Donna con 2… c6: sostieni il pedone d5 con il pedone c, così l’alfiere in c8 non resta chiuso dietro i tuoi pedoni.

- «The idea behind this defence is straightforward: instead of locking in the light squared bishop on c8, why not support the center with the c-pawn instead?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). sostieni d5 col pedone c e l’alfiere resta libero.

**Il Bianco.** Il Bianco di solito sviluppa (porta fuori) il cavallo con 3. Cf3. Può anche cambiare subito i pedoni in d5, ma così scioglie presto la tensione al centro e il Nero tende a pareggiare.

- «With the most common move in the Slav, 3. Nf3, White develops their knight and exerts more control over the e5-square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nf3>
- «This relieves the central tension perhaps too early on and tends to allow Black equality.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6>

**Il Nero.** Il Nero tiene libero l’alfiere in c8. Se più tardi prende il pedone c4, il pedone c6 appoggia la spinta in b5, con cui minaccia di tenersi il pedone in più.

- «Black's queen bishop is unblocked; the pawn structure remains balanced. Also, if Black later takes the gambit pawn with ...dxc4, the support provided by the pawn on c6 (and possibly ...a6) allows ...b5 which may threaten to keep the pawn» — <https://en.wikipedia.org/wiki/Slav_Defense>

**La parola.** Solida

- «Today, it is considered to be a sound weapon, though most grandmasters have turned to the QGD as their weapon of choice instead.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6>

## Nimzo-Indian Defense

**In una frase.** Porti l’alfiere in b4 e inchiodi il cavallo c3 (non può muoversi: dietro c’è il re). Così il Bianco non riesce a spingere il pedone in e4.

- «By pinning White's knight, Black prevents the threatened 4.e4 and seeks to inflict doubled pawns on White.» — <https://en.wikipedia.org/wiki/Nimzo-Indian_Defence>
- «By pinning the knight to the king, black indirectly controls the center by preventing the move e4.» — <https://en.wikipedia.org/wiki/Nimzo-Indian_Defence>

**Il Bianco.** Il Bianco vuole un centro di pedoni e la spinta in e4. Se il Nero cambia l’alfiere per il cavallo, al Bianco restano i due alfieri: allora cerca di aprire il gioco per farli valere.

- «White will attempt to create a pawn centre and develop their pieces to prepare for an assault on the Black position.» — <https://en.wikipedia.org/wiki/Nimzo-Indian_Defence>
- «The resulting position would be unbalanced, with White trying to open the position to utilize the power of his two bishops, and Black working to keep the position closed and exploit White's pawn weaknesses.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4>

**Il Nero.** Con 3… Ab4 il Nero ferma la spinta in e4 e minaccia di cambiare l’alfiere per il cavallo: al Bianco resterebbero due pedoni uno davanti all’altro sulla colonna c, più deboli.

- «A second implication of the pin is that Black is threatening to exchange bishop for knight and double White's pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4>
- «As dynamic compensation, they often double White's c-pawns, which represent a static weakness» — <https://en.wikipedia.org/wiki/Nimzo-Indian_Defence>

**L’errore tipico.** Dopo 4. a3 l’alfiere è attaccato. Non ritirarlo con 4… Aa5 per tenere inchiodato il cavallo: il Bianco lo insegue con 5. b4 e, dopo 5… Ab6, lo chiude con 6. c5. L’alfiere è perso. La mossa giusta è 4… Axc3+, che prende il cavallo.

- «4...Ba5?? Maintaining the pin is an error as it just loses the bishop after 5. b4 Bb6 6. c5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4/4._a3>
- «4...Bxc3+ inflicts the doubled pawns on White and is the main continuation.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4/4._a3>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 35 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,7 dalla sua scelta; la mossa giusta ne perde 0,1.

## Queen's Gambit Declined

**In una frase.** Il Bianco ti offre il pedone c4 e tu non lo prendi: con 2… e6 sostieni il pedone d5, continui a controllare la casa e4 e apri la strada a un alfiere.

- «Rather than letting White claim the full center with 3. e4 by accepting the gambit, Black declines the Queen's Gambit in the traditional fashion, bolstering the d5 pawn to continue controlling e4, and opening a diagonal for the development of the dark-squared bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). non prendi il pedone e tieni saldo il tuo in d5.

**Il Bianco.** Il Bianco sviluppa (porta fuori) un cavallo, in c3 o in f3. Con 3. Cc3 preme sul pedone d5 e controlla e4, la casa dove più avanti vorrebbe spingere il suo pedone.

- «White's two main continuations involve developing one of the knights, either to c3 or to f3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>
- «White continues development and puts pressure on the d5 pawn while also controlling the e4 square for a possible e4 break in the future.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6/3._Nc3>

**Il Nero.** Il Nero è solido, ma ha meno spazio e il suo alfiere in c8 è chiuso dal pedone e6. Vuole liberarsi spingendo il pedone in c5 e dare una strada a quell’alfiere, di solito con il pedone in b6.

- «In the Queen’s Gambit Declined, Black has a solid position, but also has less space and a problem piece on c8. Black’s goal is to both free up their position and liberate that c8 bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>
- «Black will try to get the pawn break ...c7-c5 in, hammering at White’s center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>
- «However, 2...e6 also blocks the c8-h3 diagonal for Black's light-squared bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>
- «The most common way to free up the c8 bishop is with a queenside fianchetto, where it will be a monster once the center opens up. ...b6 is the simplest and most common» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>

**La parola.** Solida

- «This is the rock-solid Queen's Gambit Declined, one of the most popular defenses against 1. d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>

**L’errore tipico.** Il cavallo in f6 sembra inchiodato (se si muove, l’alfiere prende la donna), ma 6. Cxd5 è un errore: dopo 6… Cxd5 e 7. Axd8 arriva lo scacco 7… Ab4+. Il Bianco può solo coprirsi con la donna: la perde, e resta con un pezzo in meno.

- «White thinks that, because the black knight on f6 is pinned to the queen, it cannot be moved.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>
- «Black regains the queen as White has only one legal move to get out of check.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>
- «Then after 7. Bxd8, White has not won Black's queen because of 7...Bb4+!, where the only legal move is 8. Qd2, and Black gets their queen back and emerges a minor piece ahead.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6/3._Nc3/3...Nf6/4._Bg5/4...Nbd7>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 37,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,5 dalla sua scelta.

## Queen's Indian Defense

**In una frase.** Con 3… b6 prepari il fianchetto dell’alfiere di donna (l’alfiere in b7, sulla diagonale lunga): da lì controlli meglio le case centrali e4 e d5.

- «3...b6 increases Black's control over the central light squares e4 and d5 by preparing to fianchetto the queen's bishop» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>

**Il Bianco.** Il Bianco di solito gioca 4. g3: prepara anche lui il fianchetto, con l’alfiere in g2, per contendere la diagonale lunga. Con 4. a3 punta invece a un grande centro, con il cavallo in c3 e il pedone in e4.

- «4.g3 (ECO E15–E19) has long been White's most popular line against the Queen's Indian. It contests the long diagonal by preparing to fianchetto the light-squared bishop.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «White intends to follow up with Nc3 and e4, building a large pawn center.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>

**Il Nero.** Il Nero non occupa il centro con i pedoni: lo controlla con i pezzi e ostacola la spinta bianca in e4. L’alfiere di donna va in b7 oppure in a6, da dove preme sul pedone c4.

- «Black attempts to control the center with pieces in hypermodern style, instead of occupying it with pawns in classical style.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «both openings aim to impede White's efforts to gain full control of the center by playing e2–e4» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «either by fianchettoing it on b7 to contest the long diagonal, or on a6 to put pressure on white's c-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nf3/3...b6>

**La parola.** Solida

- «The opening is a solid defense to the Queen's Pawn Game.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>

## East Indian Defense

**In una frase.** Rispondi con il cavallo in f6 e poi con 2… g6: prepari l’alfiere in g7 e giochi nello stile dell’Est-Indiana, senza decidere ancora dove va il pedone d.

- «Black prepares to fianchetto their kingside bishop and play in a King's Indian or Grünfeld style.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «Black has not committed the d-pawn to either d5 or d6» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...g6>

**Il Bianco.** Con 2. Cf3 il Bianco aspetta di vedere il piano del Nero prima di scegliere. Può rientrare nell’Est-Indiana con 3. c4, oppure preparare il fianchetto (l’alfiere in g2, sulla diagonale lunga) con 3. g3.

- «This move keeps White's options open: they can first see how Black intends to play before deciding on a response.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «White can transpose into a King's Indian with 3. c4, but other plans include 3. g3, the Przepiorka variation» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «White plays g3, planning to fianchetto their bishop on g2.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...g6/3._g3>

**Il Nero.** Il Nero prepara il fianchetto dell’alfiere di re, che andrà in g7. Tiene aperte due strade per il pedone d: può fermarsi in d6 oppure andare in d5.

- «Black prepares to fianchetto their kingside bishop and play in a King's Indian or Grünfeld style.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «A transposition position as White has yet to commit to playing c4, and Black has not committed the d-pawn to either d5 or d6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...g6>

## Italian Game

**In una frase.** Porti fuori cavallo e alfiere in tre mosse e sei pronto ad arroccare (mettere il re al sicuro). Da c4 l’alfiere punta al pedone f7, il più debole del Nero.

- «From c4 the Bishop controls d5 and pressures Black's f7-pawn, the most vulnerable pawn in Blacks position. Having developed both their kingside minor pieces quickly, White is ready to castle.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). pezzi fuori in fretta e re presto al sicuro.

**Il Bianco.** Il Bianco vuole attaccare presto il pedone f7 e costruire un grande centro: mette un pedone in c3 per poi spingere in d4.

- «White's plans include a swift attack on f7 and building a big centre with c3 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

**Il Nero.** Il Nero non ha minacce da parare e sviluppa (porta fuori) un pezzo. Con 3… Cf6 attacca il pedone e4; con 3… Ac5 la donna continua a sorvegliare la casa g5 e il gioco è più tranquillo.

- «There is no immediate threat to Black's position so they have some flexibility in how to respond. It would be good to develop a piece» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>
- «3...Nf6 is the Two Knights defence. This develops a piece and puts pressure on e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>
- «By developing the kingside bishop before the kingside knight, Black's queen keeps control of the g5 square» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>
- «it avoids the sharp Ng5 continuations in favour of a steadier, more positional game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

**La parola.** Classica

- «The Italian game is one of the oldest openings in chess.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

**L’errore tipico.** Dopo 3… Cd4 il pedone e5 sembra regalato, ma è una trappola. Se il Bianco lo prende con 4. Cxe5, il Nero risponde 4… Dg5 e guadagna materiale (pezzi o pedoni); se poi 5. Cxf7, con 5… Dxg2 il Bianco perde. Meglio cambiare i cavalli con 4. Cxd4.

- «After the natural 4.Nxe5?, Black wins material with 4...Qg5! Now the obvious 5.Nxf7?? loses to 5...Qxg2, for example 6.Rf1 Qxe4+ 7.Be2 Nf3#, a smothered mate.» — <https://en.wikipedia.org/wiki/Blackburne_Shilling_Gambit>
- «He recommends as best 4.Nxd4!» — <https://en.wikipedia.org/wiki/Blackburne_Shilling_Gambit>
- «Black pretends to blunder their e-pawn, but has a crushing response prepared: 4. Nxe5? Qg5!» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 16,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,1 dalla sua scelta; la mossa giusta ne perde 0,4.

## Pirc Defense

**In una frase.** Rispondi a 1. e4 con 1… d6: non riempi il centro di pedoni, lo lasci al Bianco e lo metti sotto pressione da lontano con i pezzi.

- «The Pirc defence is a hypermodern response to 1. e4 where, rather than fill the centre with pawns, they look to exert pressure on the centre from afar with their pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6>

**Il Bianco.** Il Bianco gioca quasi sempre 2. d4 e prende spazio. Spesso costruisce un centro enorme portando avanti anche il pedone f, in f4.

- «As Black hasn't contested the central squares yet, 2. d4 is nearly almost played, and White often builds a huge centre with f4 as well» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6>
- «Unopposed in the centre, White takes extra space.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4>

**Il Nero.** Il Nero vuole il cavallo in f6: 1… d6 controlla la casa e5, così nessun pedone lo scaccia. Poi fa il fianchetto (l’alfiere in g7, sulla diagonale lunga) e preme sul centro da lontano.

- «1...d6 controls e5 and so prepares for Black to play ...Nf6 safely. Black also intends ...g6 and ...Bg7 to project pressure over the centre from the long diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6>

**L’errore tipico.** Dopo 2… Cf6 il Bianco non deve spingere 3. e5 per scacciare il cavallo. Il Nero cambia i pedoni e poi le donne, e con 5… Cg4 il cavallo attacca insieme i pedoni e5 e f2. Il pedone e4 va invece difeso, di solito con 3. Cc3.

- «after 1...d6 2. d4 Nf6, the move 3. e5 doesn't work because of 3...dxe5 4. dxe5 Qxd1+ 5. Kxd1 Ng4! forking the pawns on e5 and f2» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>
- «Since the e-pawn cannot safely advance to e5, White must defend it, usually with 3. Nc3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 19,2 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,7 dalla sua scelta; la mossa giusta ne perde 1,2.

## Grünfeld Defense

**In una frase.** Lasci che il Bianco costruisca un grande centro di pedoni e poi lo attacchi: per te quel centro è un bersaglio.

- «The Grünfeld is therefore a key hypermodern opening, showing in stark terms how a large pawn centre can either be a powerful battering ram or a target for attack.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>
- «Black offers White the possibility of 4.cxd5, which may be followed by 4...Nxd5 and 5.e4, giving White an imposing central pawn duo.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>

**Il Bianco.** Il Bianco di solito cambia i pedoni in d5 e poi spinge in e4: ottiene due pedoni affiancati al centro, guadagna spazio e spesso li usa per attaccare il re nero.

- «White has a range of choices, the main one is to exchange the pawns on d5 and follow up with e4 in order to displace Black's pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>
- «White often uses the big centre to launch an attack against Black's king.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>
- «White's pawn center gains space, but Black has excellent play along the long, dark diagonal from a1 to h8» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>

**Il Nero.** Con 3… d5 il Nero sfida subito il centro. Poi lo colpisce da lontano: l’alfiere va in g7, sulla diagonale lunga, il pedone c avanza in c5, e tutto punta sul pedone d4.

- «here Black immediately plays 3...d5 to stop e4 (at least temporarily) and challenge White's occupation of the center» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>
- «Black has excellent play along the long, dark diagonal from a1 to h8, and can eventually target d4 with moves like ...Bg7, ...Rd8, ...c5, ...Nc6, and occasionally ...Qa5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>
- «Black generally attacks White's centre with ...c5 and ...Bg7» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>

**La parola.** Vivace

- «The Grünfeld Defence often becomes incredibly sharp and tactical due to Black quickly striking at White's vulnerable center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>

**L’errore tipico.** Dopo 5. Ag5 il Nero salta in avanti con 5… Ce4 e il pedone d5 sembra regalato. Se lo prendi col cavallo, 6. Cxd5, perdi un pezzo: dopo 6… Cxg5 e 7. Cxg5 arriva 7… e6, che attacca i tuoi due cavalli insieme. Uno cade.

- «after the nearly universal 5...Ne4, White plays 6.Bh4 or 6.cxd5, with Black then opting for either 6...Nxc3 7.bxc3 dxc4 or 6...Nxg5 7.Nxg5 e6. In the latter case, 7...c6 is sometimes tried. 6.Nxd5? grabbing the pawn loses a piece after 6...Nxg5 7.Nxg5 e6.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 36,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,5 dalla sua scelta; la mossa giusta ne perde 2,2.

## Horwitz Defense

**In una frase.** Rispondi a 1. d4 con 1… e6: non scopri ancora le tue carte e aspetti di vedere come vuole giocare il Bianco.

- «Black plays something less committal without showing their hand, and waits to see how White wants to approach the game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>

**Il Bianco.** Il Bianco decide che partita sarà. Con 2. e4 accetta l’invito e si entra nella Difesa Francese; con 2. c4, la mossa più giocata, si resta nelle aperture di pedone di donna.

- «Uniquely, this is an invitation for White to transpose into a French defence with 2. e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>
- «2. c4 is the most common reply, where White keeps the game in Queen's pawn territory.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>

**Il Nero.** Il Nero aspetta e poi sceglie. Dopo 2. c4 può passare alla Difesa Olandese con 2… f5, a una Difesa Indiana con 2… Cf6 o al Gambetto di Donna Rifiutato con 2… d5.

- «Black can then transpose into a Dutch defence with 2...f5, an Indian defence with 2...Nf6, or a Queen's gambit declined with 2...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>

## Benoni Defense

**In una frase.** Con 2… c5 attacchi dal lato il pedone bianco in d4: se il Bianco lo spinge avanti, attaccherai i suoi pedoni avanzati e giocherai sul lato di donna.

- «Black attacks White's central d-pawn from the flank.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5>
- «After 3. d5 Black tries to attack the pawn chain and play on the queenside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4>

**Il Bianco.** Il Bianco avanza con 3. d5: tiene il suo pedone centrale, prende altro spazio e lascia al Nero una posizione stretta.

- «3. d5 is the best way to hold onto the pawn. White cramps Black's position, and they must choose how to attack White's pawn chain.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5>
- «White keeps their central pawn and takes more space in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>

**Il Nero.** Il Nero deve decidere come attaccare la catena dei pedoni bianchi (in diagonale, uno difende l’altro): in punta, con il pedone e, oppure alla base, offrendo il pedone b. Gioca soprattutto sul lato di donna.

- «3...e6, the Modern Benoni, attacks the tip of the pawn chain.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>
- «3...b5, the Benko or Volga gambit, targets the base of the pawn chain.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>
- «Black's main ideas are to play on the queenside» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>

## Modern Defense

**In una frase.** Rispondi a 1. e4 con 1… g6 e porti l’alfiere in g7: lasci al Bianco il centro e lo spazio, per attaccarli più tardi.

- «Black prepares to fianchetto their bishop to g7. It is a hypermodern opening: Black allows White space and a classical centre, hoping to undermine it later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>

**Il Bianco.** Il Bianco prende il centro con 2. d4 e si tiene lo spazio in più; poi porta fuori cavalli e alfieri. Di solito continua con 3. Cc3.

- «White usually takes the centre with 2. d4 and Black completes the fianchetto with 2...Bg7. After that White has options: usually 3. Nc3 d6 follows» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>
- «Since Black has not contested the centre yet, White takes more space. They are ready to develop their minor pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4>

**Il Nero.** Il Nero completa il fianchetto (l’alfiere in g7, sulla diagonale lunga) con 2… Ag7 e attacca il centro da lontano. Poi mette il pedone in d6: così il Bianco non può spingere in e5.

- «Black would like to focus on development and attack the centre from a distance. ...Bg7 and ...d6 is the immediate plan» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4>
- «The role of ...d6 is to control the e5 square and prevent White from pushing a pawn there.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4>
- «then proceeds to attack and undermine this "ideal" center without attempting to occupy it» — <https://en.wikipedia.org/wiki/Modern_Defense>

## King's Indian Attack

**In una frase.** Usi sempre lo stesso schema: pedoni in d3 ed e4, cavalli in d2 e f3, alfiere in g2 e re al sicuro con l’arrocco corto. Da lì attacchi sul lato del re.

- «the central pawns are developed to e4 and d3, the knights are developed to d2 and f3, the king's bishop is fianchettoed at g2 following the g-pawn's move to g3, and White castles kingside.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «the ability to launch a kingside attack from a stable position» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «The idea is very similar to that of the King's Indian Defence as played by Black.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...d5/2._g3>

**Il Bianco.** Il Bianco vuole spingere il pedone da e4 a e5: toglie spazio al Nero e ottiene buone occasioni per attaccare il re nero, se ha arroccato da quella parte.

- «White's most common plan involves the central pawn push e4–e5, leading to a central bind, kingside space, and practical attacking chances against a kingside-castled black king.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

**Il Nero.** Il Nero può portare l’alfiere di donna fuori dalla fila dei propri pedoni, in g4 o in f5. Oppure occupa il centro con i pedoni in c5, d5 ed e5.

- «Black can look to develop the c8-bishop outside the pawn chain, either to g4» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «Black can also develop along the lines typically adopted by White in the King's Indian Defence: e.g. 1.Nf3 d5 2.g3 c5 3.Bg2 Nc6 4.0-0 e5 5.d3 Nf6 (the Reversed King's Indian).» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

## Petrov's Defense

**In una frase.** Rispondi a 2. Cf3 con 2… Cf6: invece di difendere il tuo pedone e5, attacchi subito il pedone e4 del Bianco.

- «Rather than defend e5, Black counterattacks e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>

**Il Bianco.** Il Bianco di solito prende il pedone rimasto indifeso con 3. Cxe5 e attacca il centro. Ne nasce quasi sempre un cambio dei pedoni centrali.

- «White's typical plan is to attack the centre, usually leading to a trade of pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>
- «As Black didn't defend their pawn, White takes it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>

**Il Nero.** Il Nero vuole riprendersi il pedone, ma non subito: prima scaccia il cavallo con 3… d6 e solo dopo cattura in e4. Ottiene una posizione solida.

- «Therefore, in order to recover the pawn, Black has to drive White's knight away first. 3...d6 4. Nf3 Nxe4 is the main line.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6/3._Nxe5>

**La parola.** Solida

- «This is the Russian game, aka Petrov's or Petroff's defence, a solid if drawish opening.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>

**L’errore tipico.** Dopo 3. Cxe5 non riprendere subito con 3… Cxe4: 4. De2 attacca il cavallo lungo la colonna e, ormai aperta. Se lo salvi con 4… Cf6, arriva 5. Cc6+: il cavallo si sposta, la donna dà scacco al re e il cavallo cattura la tua donna.

- «The natural move 3...Nxe4!?, the Damiano variation, doesn't actually recover the pawn, as after 4. Qe2 Black runs into difficulties with pins on the open e-file. The classic beginner's trap is 4...Nf6?? 5. Nc6+, winning Black's queen.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6/3._Nxe5>
- «The classic beginner's blunder of saving the knight, 4...Nf6??, allows 5. Nc6+ discovered check, winning Black's queen.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6/3._Nxe5/3...Nxe4/4._Qe2>
- «Black's best move is 4...Qe7, setting up a pin of their own» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6/3._Nxe5/3...Nxe4/4._Qe2>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 37,3 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 2,4.

## Semi-Slav Defense

**In una frase.** Sostieni il pedone d5 con due pedoni, in c6 e in e6, e intanto minacci di prendere il pedone c4 e di tenertelo spingendo il pedone b.

- «Black's supporting pawns resemble a mixture of the Orthodox Queen's Gambit Declined, e6, and the Slav Defense, c6.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «Black is threatening to capture the white pawn on c4 and hold it with ...b7–b5.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>

**Il Bianco.** Il Bianco deve pensare al pedone c4. Ha due strade molto diverse: 5. Ag5, che lascia un pedone per un gioco tagliente e pieno di colpi, oppure 5. e3, più calma, che però chiude in casa l’alfiere c1.

- «About 80% of games continue 5.Bg5 or 5.e3: the former constitutes a sharp pawn sacrifice, while the latter restricts the dark-squared bishop from its natural development to g5.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «5. Bg5 leads to sharp, tactical positions» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6>
- «5. e3 keeps the dark-squared bishop behind White's pawns» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6>

**Il Nero.** Il Nero accetta di tenere l’alfiere c8 chiuso dietro i propri pedoni: conta di liberarlo più tardi, spingendo un pedone in e5 oppure in c5.

- «Black willingly keeps the light-squared bishop behind the pawn-chain, intending to free it later with either the e5 or c5 pawn breaks.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6>

## Catalan Opening

**In una frase.** Spingi i pedoni in d4 e in c4 e porti l’alfiere in g2, sulla diagonale lunga (si chiama fianchetto): da lì preme sul lato di donna, e il tuo re sta al sicuro.

- «The Catalan Opening is a chess opening where White plays d4 and c4 and fianchettoes the white bishop on g2.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «This places pressure mainly on the queenside while hoping to keep the white king safe in the long-term.» — <https://en.wikipedia.org/wiki/Catalan_Opening>

**Il Bianco.** Il Bianco lascia indifeso il pedone c4 e spesso lo regala: in cambio si apre la diagonale lunga e l’alfiere in g2 diventa molto attivo. Più avanti vuole spingere il pedone in e4 e comandare al centro.

- «The c4-pawn is left vulnerable, however. White aims to sacrifice this pawn in exchange for opening up the h1–a8 diagonal, making the g2-bishop a very active piece.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «White usually aims for queenside pressure and ultimately aims to push e2–e4, controlling the centre.» — <https://en.wikipedia.org/wiki/Catalan_Opening>

**Il Nero.** Il Nero ha due strade. Può prendere il pedone c4, e poi tenerselo oppure restituirlo per guadagnare tempo; se non lo prende resta solido, ma per un po’ gioca con poco spazio.

- «in the Open Catalan, Black plays ...dxc4 and can either try to hold on to the pawn with ...b5 or give it back for extra time to free their game. In the Closed Catalan, Black does not capture on c4; their game can be somewhat cramped for a while, but is quite solid.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «In the Closed Variation, Black retains their strong-point on d5, attempting to block out the bishop on g2, but stays passive.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._g3>

**L’errore tipico.** Il Nero ha preso in c4 e vuole tenersi il pedone. Ma dopo 7. e3 la spinta immediata 7… b5 perde: con 8. Ce5 il cavallo si sposta e apre la diagonale dell’alfiere in g2 (è un attacco di scoperta). Prima si gioca 7… Ad7, oppure la torre in b8.

- «The immediate 7...b5? loses to 8.Ne5 (an example of a discovered attack); Black's two responses are instead 7...Rb8 and 7...Bd7.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «In the Catalan, White often has ideas related to Nf3–Ne5, opening up the g2-bishop's line of sight» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «After 6.0-0, Black's usual move is 6...Nc6 (6...b5 is the main alternative), aiming to consolidate with ...Rb8, ...b5, ...Bd7.» — <https://en.wikipedia.org/wiki/Catalan_Opening>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 19,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0.

## Dutch Defense

**In una frase.** Rispondi a 1. d4 con 1… f5: controlli la casa e4 con un pedone laterale e ti prepari ad attaccare sul lato di re.

- «Black controls the central e4 square with their flank f-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>
- «Black intends to get maximum value out of a kingside attack.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>

**Il Bianco.** Il Bianco di solito gioca 2. g3 e mette l’alfiere in g2 (il fianchetto, sulla diagonale lunga) e il cavallo in f3; poi arrocca corto (mette il re al sicuro) e spinge il pedone in c4.

- «White's main approach against the Dutch is a set-up with Bg2, Nf3, short castling, and c4 by one of a number of move orders. 2. g3 is the main move» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>

**Il Nero.** Il Nero punta tutto sull’attacco sul lato di re. Ma muovere così presto il pedone f indebolisce il suo stesso re. L’alfiere di re va in g7 oppure in e7.

- «moving the f-pawn so early, before Black has castled, is not for the faint of heart because it weakens Black's kingside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>
- «Black chooses between two plans for their kingside bishop: either to fianchetto it with ...g6 and ...Bg7» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>

**La parola.** Vivace

- «the Dutch is an aggressive and unbalancing opening» — <https://en.wikipedia.org/wiki/Dutch_Defence>

**L’errore tipico.** Contro 2. Ag5 viene voglia di inseguire l’alfiere con i pedoni, fino a intrappolarlo. Ma i pedoni avanzati lasciano il re scoperto: dopo 5. e3, prendere l’alfiere con 5… fxg3 permette 6. Dh5#, scacco matto.

- «3. Bh4 g5, and though it may appear that Black will trap White's bishop with ...f4, in fact White lays a sly trap of their own: 4. Bg3 f4? 5. e3! fxg3?? 6. Qh5#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5/2._Bg5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 27,6 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Queen's Gambit Accepted

**In una frase.** Prendi con 2… dxc4 il pedone che il Bianco offre, ma non cerchi di tenerlo: mentre lui lo riprende, tu porti fuori i pezzi.

- «Black usually allows the pawn to be recaptured and uses the time expended to play against White's centre.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Accepted>
- «Black does better not to hold on to the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...dxc4>

**Il Bianco.** Il Bianco vuole il centro che il Nero gli ha lasciato. Con 3. Cf3 impedisce al Nero di spingere il pedone in e5; il pedone lo riprende con calma, di solito con l’alfiere dopo aver mosso il pedone e.

- «As Black's 2...dxc4 surrenders the centre, White will try to seize space in the centre» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Accepted>
- «3.Nf3 prevents Black from striking at the centre with ...e5, a common third move for Black after 3.e4 and 3.e3. White delays measures to regain the pawn for the moment; the recovery of the pawn will usually be done through 4.e3 and 5.Bxc4.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Accepted>

**Il Nero.** Il Nero usa il tempo che il Bianco spende per riprendere il pedone: porta fuori i pezzi e prepara un colpo al centro, di solito con il pedone c o con il pedone e.

- «Black's biggest concern is to take advantage of the time it takes White to recover the pawn to get the pieces active and prepare for key pawn breaks in the center (usually ...c5 or ...e5).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...dxc4>

**La parola.** Solida

- «the line is currently considered sound» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Accepted>

## Scandinavian Defense

**In una frase.** Rispondi a 1. e4 attaccando subito il pedone con 1… d5: vuoi aprire il gioco e rompere il centro del Bianco, anche a costo di perdere qualche mossa.

- «They are determined to disrupt White's centre and immediately open up the board, even if they have to give up their own hopes of big centre and some tempo to do it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). attacchi subito il pedone e4 e apri il gioco.

**Il Bianco.** Il Bianco prende quasi sempre con 2. exd5. Se il Nero riprende con la donna, 3. Cc3 porta fuori un pezzo e intanto la attacca: la donna deve muoversi un’altra volta.

- «2. exd5 is almost always played.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>
- «Developing one's queen too early makes it a vulnerability, and White can develop 3. Nc3 while gaining tempo on it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>
- «After 2...Qxd5 3.Nc3 Black must spend another tempo moving the queen» — <https://en.wikipedia.org/wiki/Scandinavian_Defense>

**Il Nero.** Il Nero sa quasi sempre che partita lo aspetta, perché il Bianco di solito prende. Per non perdere mosse con la donna può giocare 2… Cf6 e riprendere il pedone più tardi con il cavallo.

- «after 1...d5 2. exd5 almost always occurs so Black dictates the course of play.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>
- «The idea is to delay recapturing the pawn on d5 and instead recapture with the knight on a later move, avoiding the loss of tempo that Black suffers in the ...Qxd5 lines.» — <https://en.wikipedia.org/wiki/Scandinavian_Defense>

**La parola.** Diretta

- «1...d5 is a very forcing response: almost invariably White captures, their plans derailed.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>

## Bogo-Indian Defense

**In una frase.** Dopo 3. Cf3 dai scacco con l’alfiere, 3… Ab4+: il Bianco deve mettere un pezzo davanti al re. Di solito ne esce una partita pari, con molti cambi.

- «Black plays Bb4+ and White must block against the check.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nf3/3...Bb4>
- «Positions tend to be roughly equal, with trades (and, consequently, draws) being very common.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nf3/3...Bb4>

**Il Bianco.** Il Bianco para lo scacco con 4. Ad2, che attacca l’alfiere, oppure con 4. Cbd2, con cui punta a prendersi l’alfiere in cambio del cavallo o a farlo tornare indietro.

- «4.Bd2 is the most common line; the bishop on b4 is now threatened and Black must decide how to meet this threat.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>
- «4.Nbd2 is an alternative aiming to acquire the bishop for the knight or forcing Black's bishop to retreat.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>

**Il Nero.** Il Nero vuole una posizione solida. Dopo 4. Ad2 deve decidere che cosa fare dell’alfiere attaccato: la scelta più giocata è difenderlo con la donna, 4… De7.

- «4...Qe7 is now the most frequently played option.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>
- «The Bogo-Indian Defence is a solid alternative to the Queen's Indian, into which it sometimes transposes.» — <https://en.wikipedia.org/wiki/Indian_Defence>

**La parola.** Solida

- «The Bogo-Indian Defence is a solid alternative to the Queen's Indian, into which it sometimes transposes.» — <https://en.wikipedia.org/wiki/Indian_Defence>

## Trompowsky Attack

**In una frase.** Porti subito l’alfiere in g5, contro il cavallo f6: sei pronto a cambiarlo per rovinare i pedoni del Nero, e salti moltissima teoria da studiare.

- «White prepares to exchange the bishop for Black's knight, inflicting doubled pawns upon Black in the process.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>
- «By playing 2.Bg5, White sidesteps immense bodies of opening theory of various Indian Defences like the Queen's Indian, King's Indian, Nimzo-Indian, as well as the Grünfeld Defence.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>

**Il Bianco.** Con 2. Ag5 il Bianco si prepara a cambiare l’alfiere per il cavallo: il Nero resterebbe con due pedoni sulla stessa colonna. Evita anche le difese indiane, che chiedono tanto studio.

- «White prepares to exchange the bishop for Black's knight, inflicting doubled pawns upon Black in the process.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>
- «By playing 2.Bg5, White sidesteps immense bodies of opening theory of various Indian Defences» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>

**Il Nero.** La risposta più giocata è 2… Ce4: il cavallo attacca l’alfiere, che deve muoversi ancora o farsi difendere. Poi il Nero cerca di tenere il cavallo in e4, o di ottenere qualcosa prima di ritirarlo.

- «2...Ne4 is the most common reply. Black violates an opening principle ("Don't move the same piece twice in the opening"), but attacks White's bishop, forcing it to either move again or be defended.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>
- «In this case, Black will try to maintain the knight on e4, or at least gain a concession before retreating it.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>

**L’errore tipico.** Se il Nero risponde 2… c6, non giocare 3. e3: la donna nera esce con 3… Da5+, uno scacco che attacca insieme il re e l’alfiere in g5. Pari lo scacco e la donna prende l’alfiere. Va bene invece 3. Cf3.

- «White can play the thematic 3.Bxf6 or 3.Nf3, but must avoid 3.e3?? Qa5+, when White resigned (in light of 4...Qxg5)» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>
- «This line also contains a trap: white must be careful and avoid 3. e3??, where 3...Qa5+ loses the bishop on g5 to a fork.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Bg5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 39,3 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0,1.

## Scotch Game

**In una frase.** Con 3. d4 apri subito il centro: cambi il tuo pedone d con il pedone e del Nero e ottieni una partita aperta, con tanto spazio per i pezzi.

- «With this aggressive pawn advance, White looks to open up the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4>
- «It releases the central tension and leads to a very open game, with a lot of space for both players.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4>
- «White aims to dominate the centre by exchanging the d-pawn for Black's e-pawn.» — <https://en.wikipedia.org/wiki/Scotch_Game>

**Il Bianco.** Il Bianco vuole comandare al centro. Dopo 3… exd4 di solito riprende con 4. Cxd4: il cavallo si piazza in mezzo alla scacchiera, sostenuto dalla donna.

- «White aims to dominate the centre by exchanging the d-pawn for Black's e-pawn.» — <https://en.wikipedia.org/wiki/Scotch_Game>
- «4. Nxd4, recapturing the pawn, is the main line. White centralises their knight, supported by their queen.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4/3...exd4>

**Il Nero.** Il Nero prende quasi sempre con 3… exd4, perché non ha un buon modo di tenere il pedone in e5. Poi sviluppa (porta fuori) un pezzo attaccando: 4… Ac5 contro il cavallo, oppure 4… Cf6 contro il pedone e4.

- «Black usually plays 3...exd4, as there is no good way to maintain the pawn on e5.» — <https://en.wikipedia.org/wiki/Scotch_Game>
- «Black has a chance to take the initiative and develop with tempo, attacking White's centre with 4...Bc5 or 4...Nf6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4/3...exd4>
- «4...Bc5, the classical variation, attacks White's knight on d4 and forces White to either move it or protect it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4/3...exd4/4._Nxd4>
- «Black puts immediate attacking pressure on White's pawn on e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4/3...exd4/4._Nxd4>

**La parola.** Diretta

- «White strikes in the centre early with 3.d4.» — <https://en.wikipedia.org/wiki/Scotch_Game>
- «With this aggressive pawn advance, White looks to open up the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4>

**L’errore tipico.** Dopo 5. Ae3 l’alfiere in c5 è in pericolo. La mossa naturale 5… Cf6 perde un pezzo: 6. Cxc6 attacca la donna e insieme scopre l’attacco all’alfiere in c5, che cade subito dopo. La mossa giusta è 5… Df6.

- «White threatens a tactic to win a piece: if, say, 5...Nf6?? 6. Nxc6! trades with tempo on Black's queen, and discovers an attack on the bishop. 6...dxc6 7. Qxd8+ Kxd8 8. Bxc5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4/3...exd4/4._Nxd4/4...Bc5/5._Be3>
- «5...Qf6 is the main move, adding pressure to f2 and another attacker to White's knight, which White defends with 6. c3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4/3...exd4/4._Nxd4/4...Bc5/5._Be3>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 39,3 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,6 dalla sua scelta; la mossa giusta ne perde 0,3.

## Alekhine Defense

**In una frase.** Con 1… Cf6 attacchi subito il pedone e4: vuoi che i pedoni bianchi avanzino, per attaccarli più tardi quando saranno troppo avanti.

- «1...Nf6 makes an immediate attack on the e4-pawn. The main idea of the Alekhine is to provoke White to advance and push pawns, which Black can pick at later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>

**Il Bianco.** Il Bianco di solito gioca 2. e5: scaccia il cavallo e prende spazio. Può spingere altri pedoni al centro, ma deve pesare ogni spinta contro il bisogno di portare fuori i pezzi.

- «2. e5 is the main move. White takes more space and kicks Black's knight, usually to d5. White is able to keep taking space in the centre: they must weigh taking more space against developing their minor pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>

**Il Nero.** Il Nero lascia inseguire il suo cavallo e spera che il centro bianco, spinto troppo avanti, diventi un bersaglio. Cedere tanto spazio, però, può essere pericoloso.

- «Black hopes that White's pawn centre will be overextended and so possible to exploit later in the game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>
- «conceding the space advantage can be dangerous for Black» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>

**La parola.** Vivace

- «This leads to an asymmetric and unbalanced game and aggressive tactical opportunities.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>

**L’errore tipico.** Nella linea con 4. Ac4, dopo il cambio dei pedoni in e5, non ritirare il cavallo con 5… Cb6: arriva 6. Axf7+. Il re è costretto a prendere l’alfiere e così smette di difendere la donna, che è persa.

- «The line contains some traps that can snare the unwary. For example, 4...dxe5 5.dxe5 Nb6?? loses the queen to 6.Bxf7+!» — <https://en.wikipedia.org/wiki/Alekhine%27s_Defence>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 37,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Hungarian Opening

**In una frase.** Con 1. g3 prepari il fianchetto (l’alfiere in g2, sulla diagonale lunga): il centro non lo occupi subito con i pedoni, lo controlli da lontano con l’alfiere.

- «This move doesn't immediately influence the center, but White prepares to fianchetto the Bishop to g2, which does.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «was all about controlling the center from a distance with pieces rather than occupying it with pawns» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>

**Il Bianco.** Il Bianco vuole l’alfiere in g2, da dove preme sul centro e sul lato di donna del Nero. Spesso aggiunge il cavallo in f3 e l’arrocco corto (il re al sicuro), che qui è facile.

- «The move 1. g3 has many long term prospects of applying pressure on the center and Black's queenside. The ease with which White can castle Kingside often aids White's position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «with a Bishop on g2, a Knight on f3, and kingside castling» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «By playing 1.g3, White prepares to fianchetto the king's bishop on the long diagonal» — <https://en.wikipedia.org/wiki/King's_Fianchetto_Opening>

**Il Nero.** Il Nero può mettere subito un pedone al centro e prendersi spazio, con 1… d5 oppure con 1… e5. Può anche copiare il Bianco con 1… g6.

- «which place a pawn in the center and gain space» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «Black can mirror White's move with» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>

## Réti Opening

**In una frase.** Attacchi il pedone d5 dal lato con 2. c4, senza impegnare i tuoi pedoni del centro: così puoi scegliere più tardi come schierarti.

- «White attacks Black's pawn from the flank.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>
- «without having committed a centre pawn, White can choose between different setups depending on the scenario.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...d5/2._c4>

**Il Bianco.** Il Bianco non occupa il centro con i pedoni. Spesso mette i due alfieri in fianchetto (in g2 e in b2, sulle diagonali lunghe), porta il re al sicuro con l’arrocco corto e avanza sul lato di donna.

- «It is considered a hypermodern opening due to White's avoidance of direct occupation of the center with pawns, unlike most openings.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>
- «White often fianchettoes both bishops, castles kingside, and avoids playing e4 and d4, instead expanding on the queenside, frequently playing b4.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>

**Il Nero.** Il Nero ha tre strade: difendere il pedone con 2… e6 o 2… c6, avanzare con 2… d4, che tiene chiuso il gioco, oppure prendere con 2… dxc4, che lo apre.

- «If Black defends the pawn with 2...c6 or 2...e6, this transposes to the English Opening. Thus, the two main independent lines of the Réti begin with either Black pushing by with 2...d4, keeping the game closed, or capturing with 2...dxc4, opening the game.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>

## Benko Gambit

**In una frase.** Con 3… b5 offri un pedone sul lato: in cambio vuoi le colonne a e b aperte per le tue torri e una pressione che dura a lungo sul lato di donna del Bianco.

- «Black's idea is long term positional pressure: they offer a pawn in the hope of opening the b and a files for their rooks and a single kingside pawn island.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>
- «Black gets strong pressure against White's queenside from two half-open files, an open diagonal for the bishop to control from g7, and a good pawn structure.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>

**Il Bianco.** Il Bianco di solito accetta con 4. cxb5. Rifiutare ha un costo: il Nero può spingere il pedone in b4, guadagna spazio e controlla le case a3 e c3, dove il cavallo bianco vorrebbe andare.

- «Declining comes with disadvantages so White usually accepts it, at least for now.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>
- «Generally, declining at this stage is suboptimal because it allows Black to play ...b4!, expanding on the queenside and controlling a3 and c3, where White's knight would like to develop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>

**Il Nero.** Il Nero offre anche un secondo pedone con 4… a6. In cambio vuole due colonne per le torri, la diagonale lunga per l’alfiere in g7 e una buona disposizione dei pedoni.

- «If White accepts, 4. cxb5, Black offers the a-pawn, 4...a6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>
- «Black gets strong pressure against White's queenside from two half-open files, an open diagonal for the bishop to control from g7, and a good pawn structure.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>

## Three Knights Opening

**In una frase.** Porti fuori prima i cavalli e poi gli alfieri: i cavalli vanno in f3 e in c3, dove li metteresti comunque, quindi giochi subito quelle mosse.

- «White prioritises development of their knights, sticking to the maxim to develop "knights before bishops," with the idea that they will always want to place Nc3 and Nf3, so why not play those moves first?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>

**Il Bianco.** Con 3. Cc3 il Bianco sviluppa (porta fuori i pezzi) cominciando dai cavalli. La mossa non minaccia nulla, ma lascia al Nero poche risposte davvero comode.

- «White prioritises development of their knights» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>
- «while White's move didn't make any threats, it is surprisingly forcing simply because none of the ways to break symmetry are very appealing» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>

**Il Nero.** Il Nero di solito porta fuori anche il suo secondo cavallo, con 3… Cf6: nasce la tranquilla Partita dei Quattro Cavalli. Le altre mosse, che rompono la simmetria, convincono poco.

- «Black usually develops their knight next, too, and the best place for that is 3...Nf6, entering the quiet but respectable Four knights game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>

## Four Knights Game

**In una frase.** Porti fuori tutti e due i cavalli prima degli alfieri, e il Nero fa lo stesso: la posizione è simmetrica e di solito tranquilla.

- «The position is now completely symmetrical, leading to a somewhat drawish position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>
- «The Four Knights often leads to quiet positional play and has a drawish reputation, though there are also sharp variations. The opening is fairly popular with beginners who strictly adhere to the opening principle: "Develop knights before bishops."» — <https://en.wikipedia.org/wiki/Four_Knights_Game>

**Il Bianco.** Il Bianco di solito sceglie tra 4. Ab5, che sviluppa (porta fuori) l’alfiere e preme sul centro, e 4. d4, che apre il centro come nella Partita Scozzese.

- «There are a range of moves played here, but by far the main tries are 4. Bb5, developing the bishop and pressuring the centre, and 4. d4, opening the centre and transposing into a variation of the Scotch game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>

**Il Nero.** Il Nero ha la stessa posizione del Bianco. Contro 4. Ab5 le sue due risposte principali sono 4… Ab4, che copia ancora una volta, e 4… Cd4.

- «The position is now completely symmetrical» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>
- «The two main lines are 4...Bb4 and 4...Nd4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>
- «After 4.Bb5, Black's most common move is the symmetrical 4...Bb4, leading to the Double Spanish Variation or Double Ruy Lopez.» — <https://en.wikipedia.org/wiki/Four_Knights_Game>

**La parola.** Classica

- «The opening is fairly popular with beginners who strictly adhere to the opening principle: "Develop knights before bishops."» — <https://en.wikipedia.org/wiki/Four_Knights_Game>
- «One of the most classical lines in chess, with 19th century games still influencing assessments of certain lines» — <https://en.wikipedia.org/wiki/Four_Knights_Game>

## Benko Gambit Accepted

**In una frase.** Prendi il pedone che il Nero offre sul lato di donna e provi a tenerlo: hai un pedone in più, ma devi reggere una pressione che dura a lungo.

- «5. bxa6 fully accepts the Benko gambit. This consolidates White's material lead.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5/4._cxb5/4...a6>
- «Black sacrifices a pawn for enduring queenside pressure.» — <https://en.wikipedia.org/wiki/Benko_Gambit>

**Il Bianco.** Con 5. bxa6 il Bianco consolida il pedone in più. È però indietro con i pezzi e deve risolvere un problema: come far uscire l’alfiere che sta in f1.

- «First, White, who is already behind in development, must solve the problem of developing the f1-bishop.» — <https://en.wikipedia.org/wiki/Benko_Gambit>

**Il Nero.** Il Nero, con un pedone in meno, porta fuori i pezzi in fretta, controlla la diagonale lunga con l’alfiere in g7 e preme con le torri sulle colonne a e b, contro i pedoni bianchi di quel lato.

- «Black also obtains fast development, good control of the a1–h8 diagonal, and can exert pressure down the half-open a- and b-files whereby White's a- and b-pawns can become vulnerable.» — <https://en.wikipedia.org/wiki/Benko_Gambit>

**L’errore tipico.** Nella linea con 5. Cc3, dopo 7. Cb5 il pedone e4 sembra regalato. Se il Nero lo prende con 7… Cxe4, il Bianco gioca 8. De2; e se il cavallo torna indietro con 8… Cf6 arriva 9. Cd6#. È scacco matto: il pedone e7 non può prendere, perché scoprirebbe il re alla donna.

- «6...b4 7. Nb5 is the Nescafé frappé attack (yes, really), which sets a cunning trap. Did White just blunder their e-pawn? 17...Nxe4? 8. Qe2! Nf6?? 9. Nd6#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5/4._cxb5/4...a6>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 19,6 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Nimzo-Larsen Attack

**In una frase.** Con 1. b3 prepari l’alfiere in b2: da lì lotta per le case del centro, che controlli da lontano senza pedoni, e guarda verso il lato del re nero.

- «1. b3 prepares to fianchetto the queen's bishop to b2, where it will fight for the central squares and point towards Black's kingside. This is a hypermodern opening, preparing to control the centre from afar with a bishop rather than a central pawn (the classical style).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>

**Il Bianco.** Il Bianco mette l’alfiere in fianchetto (in b2, sulla diagonale lunga). Lascia che il Nero occupi il centro con i pedoni e pensa di attaccarlo dopo, dai lati, con i pedoni c e f.

- «normally, White is happy to allow Black to take over the centre with both e5 and d5, planning to later attack it with the flank c and f pawns» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3/1...e5>
- «where it will help control the central squares in hypermodern fashion and put pressure on Black's kingside» — <https://en.wikipedia.org/wiki/Nimzowitsch–Larsen_Attack>

**Il Nero.** Il Nero si prende il centro con un pedone. La risposta più giocata è 1… e5, che accorcia la vista dell’alfiere in b2; dopo 2… Cc6 il Nero prepara un secondo pedone al centro, in d5.

- «This allows Black to seize the centre with a pawn themselves, which they usually choose to do with either 1...e5 or 1...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>
- «Black usually limits the scope of White's bishop and gets a big centre with both d and e pawns after 2. Bb2 Nc6 3. e3 d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>

**L’errore tipico.** Dopo 1… Cf6 e 2… g6 il Bianco può spingere 3. e4. Quel pedone non si prende: con 3… Cxe4 il cavallo lascia f6 e non copre più la diagonale dell’alfiere in b2. Arriva 4. Axh8 e il Nero perde la torre.

- «However, if Black does play g6 after 2. Bb2, White can play 3. e4!, threatening to kick the knight on f6. 3...Nxe4?? loses to 4. Bxh8.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 39,2 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Philidor Defense

**In una frase.** Difendi il pedone e5 con un altro pedone, 2… d6: è una scelta solida ma passiva, perché il tuo alfiere di re resta chiuso dietro i pedoni.

- «Black defends their e5 pawn with 2...d6, sparing a piece from being saddled with the job.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d6>
- «Though solid, this is considered a more passive reply than 2...Nc6, as Black does not develop a piece and Black's pawn chain will get in the way of developing their dark square bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d6>

**Il Bianco.** Il Bianco sfida subito il centro con 3. d4 e minaccia di aprirlo prendendo in e5.

- «3. d4 is the main line, threatening to immediately crack open the centre with dxe5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d6>

**Il Nero.** Il Nero sceglie: cambiare i pedoni con 3… exd4, che apre il gioco ma lascia il centro al Bianco, oppure tenere il pedone in e5 e sostenerlo con 3… Cd7.

- «After 3. d4, Black's best approaches are to give up their centre and open the game with 3...exd4, the Exchange variation, or to hold on to e5 and keep the tension with 3...Nd7, the Hanham variation.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d6>

**La parola.** Solida

- «The solid move 2...d6 defends Black's pawn on e5.» — <https://en.wikipedia.org/wiki/Philidor_Defence>
- «Today, the Philidor is known as a solid but passive choice for Black» — <https://en.wikipedia.org/wiki/Philidor_Defence>

**L’errore tipico.** Dopo 3… Ag4 e 4. dxe5 il Nero non deve riprendere con 4… dxe5. Il Bianco cambia le donne con 5. Dxd8+: il re nero deve riprendere con 5… Rxd8 e non può più arroccare (mettere il re al sicuro). Poi 6. Cxe5 guadagna un pedone.

- «White imagines a continuation like 3...Bg4?! 4. dxe5 dxe5? 5. Qxd8+ Kxd8 6. Nxe5 Be6 +- (White is up material and controls the centre, while Black has lost castling rights).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d6>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 13,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,4 dalla sua scelta.

## Old Indian Defense

**In una frase.** Rispondi con 2… d6 e porti l’alfiere f8 in e7, non in g7 come nella Difesa Est-Indiana: una scelta solida, ma meno attiva.

- «This opening is distinguished from the King's Indian Defense in that Black develops their king's bishop on e7 rather than by fianchetto on g7.» — <https://en.wikipedia.org/wiki/Old_Indian_Defense>
- «The Old Indian is considered sound, though developing the bishop at e7 is less active than the fianchetto, and it has never attained the popularity of the King's Indian.» — <https://en.wikipedia.org/wiki/Old_Indian_Defense>

**Il Bianco.** Il Bianco può prendere spazio al centro con i pedoni in c4, d4 ed e4. Nella linea principale, quando i pezzi sono usciti, sta leggermente meglio.

- «The Main line, also known as the Ukrainian Variation, arises after 3.Nc3 e5 4.Nf3 Nbd7 5.e4» — <https://en.wikipedia.org/wiki/Old_Indian_Defense>
- «After 5...Be7 6.Be2 0-0 7.0-0 c6 8.Re1 (or 8.Be3), White stands slightly better.» — <https://en.wikipedia.org/wiki/Old_Indian_Defense>
- «The idea behind it is that 3...Bf5 prevents White from immediately grabbing space with 4.e4.» — <https://en.wikipedia.org/wiki/Old_Indian_Defense>

**Il Nero.** Il Nero costruisce un centro con i pedoni in d6 ed e5. La sua posizione è solida, ma di solito ha poco spazio e meno possibilità di attacco che nella Difesa Est-Indiana.

- «It is similar to the King's Indian in that both feature a ...d6 and ...e5 pawn centre, but in the Old Indian Black's king bishop is developed to e7 rather than being fianchettoed on g7. The Old Indian is solid, but Black's position is usually cramped and it lacks the dynamic possibilities found in the King's Indian.» — <https://en.wikipedia.org/wiki/Indian_Defence>

**La parola.** Solida

- «The Old Indian is solid, but Black's position is usually cramped and it lacks the dynamic possibilities found in the King's Indian.» — <https://en.wikipedia.org/wiki/Indian_Defence>

## Bishop's Opening

**In una frase.** Porti subito l’alfiere in c4: controlla la casa d5 e punta f7, il pedone più debole del Nero. E il tuo pedone f resta libero di avanzare.

- «With 2. Bc4 White develops their bishop to increase control over d5 and pressure f7, the weakest pawn in Black's position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «White leaves the f-pawn unblocked, preserving the possibility of an f2–f4 push.» — <https://en.wikipedia.org/wiki/Bishop's_Opening>

**Il Bianco.** Con 2. Ac4 il Bianco preme su f7. Il cavallo non è ancora in f3, quindi il pedone f può ancora spingersi in f4; da qui la partita può prendere molte strade diverse.

- «The Bishop's opening is very transpositional: by not having played Nf3 yet, White retains the option of f4 and may plan to transpose into Vienna or King's gambit lines, or the game can be taken into a Russian or Italian direction.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «White attacks Black's f7-square and prevents Black from advancing the d-pawn to d5.» — <https://en.wikipedia.org/wiki/Bishop's_Opening>

**Il Nero.** Il pedone e5 non è attaccato, quindi il Nero ha più scelta. Le mosse principali sono 2… Cf6, che attacca il pedone e4, e 2… Ac5, che porta fuori l’alfiere.

- «Compared to 2. Nf3, White has not threatened Black's e5 pawn, so Black is afforded flexibility in their reply. The main moves are 2...Nf6 or 2...Bc5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «2...Nf6 and Black attacks White's e pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «2...Bc5 is the classical response, developing Black's bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>

**La parola.** Classica

- «The Bishop's Opening is one of the oldest openings to be analyzed; it was studied by Lucena and Ruy Lopez.» — <https://en.wikipedia.org/wiki/Bishop's_Opening>

**L’errore tipico.** Dopo 2… Cc6 il Bianco può uscire con la donna, 3. Dh5: donna e alfiere puntano insieme il pedone f7. Se il Nero gioca 3… Cf6, la donna prende con 4. Dxf7# ed è scacco matto. Il matto si ferma con 3… g6.

- «In chess, scholar's mate is the checkmate achieved by the following moves, or similar: e4 e5 Qh5 Nc6 Bc4 Nf6?? Qxf7#» — <https://en.wikipedia.org/wiki/Scholar's_mate>
- «The same mating pattern may be reached by various move orders. For example, White might play 2.Bc4. In all variations, the basic idea is the same: the queen and bishop combine in a simple mating attack, occurring on f7 for White or on f2 for Black.» — <https://en.wikipedia.org/wiki/Scholar's_mate>
- «After 3.Bc4, Black can stop the mate with 3...g6» — <https://en.wikipedia.org/wiki/Scholar's_mate>
- «In amateur games, 3. Qh5 or 3. Qf3 may follow, expecting that Black will allow Qxf7#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 50,4 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0.

## Vienna Game

**In una frase.** Porti fuori il cavallo di donna e lasci libero il pedone f: l’idea è spingerlo poi di due passi per attaccare il pedone e5 del Nero.

- «White's wish is to advance the f-pawn two squares to remove Black's powerful e5 pawn and strike at the heart of their position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3>
- «White develops the queen's knight instead of immediately committing to Nf3, White's most common second move.» — <https://en.wikipedia.org/wiki/Vienna_Game>

**Il Bianco.** Il Bianco minaccia la spinta del pedone f, che il Nero non può impedire. Con 3. f4 offre quel pedone per aprirsi la colonna f e portare via dal centro il pedone e del Nero. Oggi sceglie spesso mosse più tranquille.

- «Black for the moment has no threat to respond to, save the threat of f4 which cannot be reasonably prevented.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3>
- «White sacrifices their f-pawn for an open f-file and to divert Black's e-pawn away from the center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3/2...Nf6>
- «The original idea behind the Vienna Game was to play a delayed King's Gambit with f4, but in modern play White often adopts a more quiet approach, such as by playing 3.Bc4 or 3.g3.» — <https://en.wikipedia.org/wiki/Vienna_Game>

**Il Nero.** Il Nero di solito sviluppa (porta fuori) un cavallo. Con 2… Cf6 attacca il pedone e4 e si prepara a rispondere alla spinta del pedone f con il proprio pedone in d5.

- «When in doubt, develop a knight» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3>
- «The most common reply as it prepares to counter f4 with d5, adding to the equation another variable for White to keep track of.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3>
- «After 2... Nf6, Black attacks e4 and contests d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3/2...Nf6>

## Torre Attack

**In una frase.** Dopo il pedone in d4 e il cavallo in f3 giochi 3. Ag5: porti fuori i pezzi in fretta e in modo ordinato, in un’apertura tranquilla e con poca teoria da studiare.

- «White pursues quick and harmonious development» — <https://en.wikipedia.org/wiki/Torre_Attack>
- «Due to its calm nature and relative lack of theory, however, it is popular at club level» — <https://en.wikipedia.org/wiki/Torre_Attack>

**Il Bianco.** Il Bianco rinforza il pedone d4 con il pedone in c3 e poi spesso spinge in e4, per cercare l’attacco sul lato di re. La sua disposizione tipica: alfieri in d3 e g5, cavalli in d2 e f3.

- «will bolster his d4-pawn by c2–c3, then often enforces e2–e4 to obtain attacking chances on the kingside» — <https://en.wikipedia.org/wiki/Torre_Attack>
- «with the light-squared bishop at d3 and the dark-squared bishop at g5, and the knights at d2 and f3» — <https://en.wikipedia.org/wiki/Torre_Attack>

**Il Nero.** Il Nero può rispondere in più modi: con il pedone in e6, in d5, in b6 oppure in g6, per mettere poi l’alfiere in g7. In questo caso il Bianco di solito continua con il cavallo in d2.

- «A variation of East Indian Defence, after 1.d4 Nf6 2.Nf3 g6 3.Bg5, is often also called Torre Attack. After 3...Bg7, White usually plays 4.Nbd2 but can also play 4.c3.» — <https://en.wikipedia.org/wiki/Torre_Attack>
- «3. Bg5 (ECO code A46)» — <https://en.wikipedia.org/wiki/Torre_Attack>
- «or the Tartakower Variation in the Queen's Pawn Game (ECO code D03):» — <https://en.wikipedia.org/wiki/Torre_Attack>
- «or the Torre Attack in the Indian Defence (ECO code A47):» — <https://en.wikipedia.org/wiki/Torre_Attack>

## Yusupov-Rubinstein System

**In una frase.** Giochi 3. e3 come nel sistema Colle: metti i pezzi sempre allo stesso modo, con l’alfiere in d3, e prepari con calma la spinta del pedone in e4.

- «3. e3, like the Colle, is called the Yusupov-Rubinstein system.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «a system opening where their main idea is to prepare an eventual e4 pawn-break» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «Since White's next few moves are fairly predictable, Black can choose their own set-up quite freely.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «A major theme of the Colle System is the ambition to play a well-timed e4, where the square is defended by the bishop on d3» — <https://en.wikipedia.org/wiki/Colle_System>
- «the Colle System is not a fixed line of play, but rather a system for White where the moves may be permuted at the player's discretion» — <https://en.wikipedia.org/wiki/Colle_System>

**Il Bianco.** Il Bianco tiene i pedoni in d4 ed e3, porta l’alfiere in d3 e arrocca corto (mette il re al sicuro). Tutto serve a spingere il pedone in e4 al momento giusto.

- «White's center pawns are developed to d4 and e3, the king's knight is developed to f3, the king's bishop is developed to d3» — <https://en.wikipedia.org/wiki/Colle_System>
- «Common continuations include development of the queen's knight to d2 (Nbd2) and kingside castling (0-0).» — <https://en.wikipedia.org/wiki/Colle_System>

**Il Nero.** Con 2… e6 il Nero apre la strada all’alfiere di re e poi può arroccare. Un piano attivo è lo schieramento dell’Ovest-Indiana, con l’altro alfiere in b7: i pezzi neri minano il centro bianco e attaccano sul lato di donna.

- «2...e6 allows black to develop the f8 bishop, after which castling will be possible» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...e6>
- «One of the most dynamic is to aim for a Queen's Indian Defense setup. White's pawn push to e4 slashes at empty space, while Black's pieces are poised to undermine White's centre and attack the queenside.» — <https://en.wikipedia.org/wiki/Colle_System>

## King's Indian Attack, with e6

**In una frase.** Giochi il tuo schema con l’alfiere in g2 contro un Nero che mette presto il pedone in e6: è la situazione in cui l’Attacco Est-Indiano si usa più spesso.

- «The King's Indian Attack is most frequently employed against Black setups that include an early ...e6» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

**Il Bianco.** Il Bianco arrocca (mette il re al sicuro) e poi sceglie. Con i pedoni in d3 ed e4 resta nel suo schema e prepara la spinta in e5; con 5. c4 passa invece all’Apertura Catalana.

- «the Catalan Opening (after e.g. 1.Nf3 Nf6 2.g3 d5 3.Bg2 e6 4.0-0 Be7 5.c4)» — <https://en.wikipedia.org/wiki/Zukertort_Opening>
- «White's most common plan involves the central pawn push e4–e5» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «Note that the position after 8.Re1 could also have been obtained via a 1.Nf3 move order (e.g. 1.Nf3 d5 2.g3 Nf6 3.Bg2 c5 4.0-0 Nc6 5.d3 e6 etc.).» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

**Il Nero.** Con il pedone in e6 l’alfiere di donna del Nero resta chiuso dietro i propri pedoni. Se più tardi il Nero spinge ancora quel pedone, da e6 a e5, per liberarlo, resta indietro di mosse.

- «the queen's bishop on c8 is trapped behind the pawn chain. If Black were to attempt to resolve this by playing a subsequent ...e6–e5, they would find themselves two moves down in a standard main line of the King's Indian Defence.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

## Bird Opening

**In una frase.** Apri con 1. f4: controlli la casa e5 dal lato e prepari il cavallo in f3. Il prezzo è un re un po’ più scoperto.

- «1. f4 controls e5 from the flank, and means White will be able to soon play Nf3 without it keeping their f-pawn back. A danger in moving their f-pawn so soon is that it weakens White's kingside, and White must be aware of potential attacks on the e1-h4 diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>

**Il Bianco.** Il Bianco porta il cavallo in f3 e spesso fa il fianchetto (l’alfiere in g2, sulla diagonale lunga), poi arrocca (mette il re al sicuro). Deve sorvegliare la diagonale da e1 a h4, che porta al suo re.

- «Then, a common plan for White is to adopt a reversed Leningrad Dutch set-up: 3. g3, 4. Bg2, and 5. O-O» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>
- «A danger in moving their f-pawn so soon is that it weakens White's kingside, and White must be aware of potential attacks on the e1-h4 diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>

**Il Nero.** Il Nero di solito risponde 1… d5: prende spazio al centro e controlla la casa e4. Oppure offre un pedone con 1… e5, per aprire linee d’attacco contro il lato di re indebolito del Bianco.

- «1...d5, the Dutch variation, is the main line. Black takes space in the centre and controls e4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>
- «From's gambit, offers the pawn to open lines of attack. It is an immediate attempt to exploit White's weakened kingside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>

**La parola.** Vivace

- «Bird's opening is an aggressive and less common first move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>

**L’errore tipico.** Se accetti il pedone offerto con 1… e5, sorveglia la casa h4. Dopo 3… Axd6 la mossa 4. Cc3 perde subito: 4… Dh4+, il pedone g copre lo scacco, la donna si sacrifica in g3 e l’alfiere dà matto con 6… Axg3#. Giusta è 4. Cf3, che controlla h4.

- «Now white will have to be careful to not allow a quick knockout in the opening, after d6 exd6 Bxd6. For example: 4.Nc3?? Qh4+ g3 Qxg3+!! hxg3 Bxg3# is a slam dunk finish.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4/1...e5/2._fxe5>
- «as long as White prevents infiltration of their position via h4 (2. fxe5 d6 3. exd6 Bxd6 4. Nf3!), they are better.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 50,2 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0,1.

## Nimzowitsch Defense

**In una frase.** Rispondi a 1. e4 portando fuori un cavallo con 1… Cc6: lasci che il Bianco occupi il centro con i pedoni e aspetti il momento per colpirlo.

- «This opening is an example of a hypermodern opening in which Black invites White to occupy the centre of the board at an early stage with pawns.» — <https://en.wikipedia.org/wiki/Nimzowitsch_Defence>
- «Black postpones contesting the centre with pawns, usually to strike back after White has expanded some more.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nc6>

**Il Bianco.** Il Bianco può prendersi il centro con due pedoni giocando 2. d4. Più spesso gioca 2. Cf3 e invita il Nero a tornare, con 2… e5, in un’apertura più comune.

- «it doesn't prevent White from achieving the two pawn centre because after 2. d4, White's queen can see d4 too» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nc6>
- «White can also play 2.Nf3, offering a transposition to a more common opening if Black plays 2...e5.» — <https://en.wikipedia.org/wiki/Nimzowitsch_Defence>
- «More popular is 2. Nf3, the declined Nimzowitsch, which offers to let Black transposed into to a mainline open game with 2...e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nc6>

**Il Nero.** Il Nero rimanda la lotta dei pedoni al centro. Dopo 2. d4 risponde di solito con 2… d5 oppure con 2… e5; il suo piano è fermare i pedoni bianchi e poi attaccarli con i propri.

- «Play usually continues 2.d4 d5 (the Scandinavian Variation) or 2.d4 e5 (the Kennedy Variation).» — <https://en.wikipedia.org/wiki/Nimzowitsch_Defence>
- «Black's intent is to block or otherwise restrain White's central pawns and, if allowed to do so by inaccurate play by White, eventually undermine the White pawn centre by well-timed pawn advances of their own or by attacking the white pieces defending the centre.» — <https://en.wikipedia.org/wiki/Nimzowitsch_Defence>

## Tarrasch Defense

**In una frase.** Spingi subito 3… c5 per prenderti spazio al centro. In cambio accetti un pedone isolato in d5, cioè senza pedoni vicini che lo possano difendere.

- «Black aggressively attempts to gain space in the centre, with the caveat of a potentially isolated pawn on d5 after a few pawn exchanges.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6/3._Nc3/3...c5>
- «After White plays cxd5 and dxc5, Black will be left with an isolated pawn on d5. Such a pawn may be weak, since it can no longer be defended by other pawns» — <https://en.wikipedia.org/wiki/Tarrasch_Defense>

**Il Bianco.** Il Bianco di solito cambia i pedoni con 4. cxd5, per lasciare al Nero quel pedone isolato. Poi lo prende di mira, spesso con l’alfiere in g2, sulla diagonale lunga (si chiama fianchetto).

- «4. cxd5 is considered to be the main line, making sure the c3 knight won't be pushed around by Black's pawns and trying to create an isolated queen's pawn to play against.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6/3._Nc3/3...c5>
- «the most common setup is to fianchetto the king's bishop with 6.g3 in order to put pressure on Black's isolated d-pawn» — <https://en.wikipedia.org/wiki/Tarrasch_Defense>

**Il Nero.** Il Nero accetta il pedone isolato: può diventare debole, ma gli dà un punto fermo al centro, e i suoi alfieri hanno le linee aperte per uscire. Conta sulla libertà di movimento dei suoi pezzi.

- «Such a pawn may be weak, since it can no longer be defended by other pawns, but it grants Black a foothold in the center, and Black's bishops will have unobstructed lines for development.» — <https://en.wikipedia.org/wiki/Tarrasch_Defense>
- «the increased mobility Black enjoys is well worth the inherent weakness of the isolated center pawn» — <https://en.wikipedia.org/wiki/Tarrasch_Defense>

**La parola.** Vivace

- «Black's third move is an aggressive bid for central space.» — <https://en.wikipedia.org/wiki/Tarrasch_Defense>
- «Black aggressively attempts to gain space in the centre» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6/3._Nc3/3...c5>

## London System

**In una frase.** Giochi quasi sempre lo stesso schema, qualunque cosa faccia il Nero: pedone in d4, alfiere in f4, cavallo in f3, pedone in e3. C’è poca teoria da studiare.

- «The system can be used against virtually any Black response (although most popular against 1...d5) and thus comprises a smaller body of opening theory than many other openings.» — <https://en.wikipedia.org/wiki/London_System>
- «The London System consists of a set-up for White employing the following moves (which can be played in a variety of move orders): d4, Nf3, Bf4, e3, Bd3, Nbd2, c3.» — <https://en.wikipedia.org/wiki/London_System>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). lo stesso schema contro quasi tutto.

**Il Bianco.** Il Bianco sostiene il pedone d4 con i pedoni in e3 e c3, mette l’altro alfiere in d3 e i cavalli in f3 e d2. Spesso punta a portare un cavallo in e5, difeso dal pedone e dall’alfiere.

- «White supports the d pawn and bishop with a pawn on e3, the other bishop is developed to d3, the knights are developed to f3 and d2, and the d pawn is reinforced again by c3.» — <https://en.wikipedia.org/wiki/London_System>
- «often involves a plan to put a knight on e5, supported by the pawn and bishop» — <https://en.wikipedia.org/wiki/London_System>

**Il Nero.** Il Nero può portare fuori i pezzi liberamente, perché lo schema bianco preme poco sul suo lato. Una risposta frequente: spingere il pedone c e portare la donna in b6, contro il pedone b2 rimasto senza difesa.

- «White's London structure exerts little influence on Black's side of the board. Black may therefore develop freely.» — <https://en.wikipedia.org/wiki/London_System>
- «Black's most common response to the system involves playing c5 and Qb6 (pressuring White's now undefended pawn).» — <https://en.wikipedia.org/wiki/London_System>

**La parola.** Solida

- «Although it has a reputation as a solid opening» — <https://en.wikipedia.org/wiki/London_System>

## King's Gambit

**In una frase.** Offri subito un pedone con 2. f4, un gambetto (regali un pedone per fare più in fretta), per allontanare il pedone nero dal centro e aprire una colonna alla torre.

- «White seeks to pry Black's pawn away from control of d4, so that they may place their own pawn there. In addition, White's trying to open the f-file so that once they have castled, their rook is activated on the open file immediately.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «With 2.f4, White offers a pawn to divert Black's e-pawn from the center» — <https://en.wikipedia.org/wiki/King's_Gambit>

**Il Bianco.** Il Bianco vuole che il pedone e5 lasci il centro, per mettere un suo pedone in d4. Vuole anche aprire la colonna f per la torre, dopo l’arrocco (la mossa che mette il re al sicuro). In cambio il suo re resta più scoperto.

- «White seeks to pry Black's pawn away from control of d4, so that they may place their own pawn there.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «By moving the f-pawn so early, before they have castled, White has greatly weakened their kingside and exposed their king to danger.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>

**Il Nero.** Il Nero può prendere il pedone con 2… exf4 e poi cercare di tenerlo. Oppure lo rifiuta: con 2… Ac5 porta fuori l’alfiere, con 2… d5 offre a sua volta un pedone per aprire il gioco.

- «In most lines, Black will try to hold on to the pawn with ...g5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «There are several effective ways Black may decline the gambit instead. The most popular and sound are 2...Bc5 and 2...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «they want to trade it for an open position and easy development» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>

**La parola.** Vivace

- «The king's gambit is a very aggressive opening that comes with severe trade offs.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «often giving rise to extremely sharp, tactical positions» — <https://en.wikipedia.org/wiki/King's_Gambit>

**L’errore tipico.** Dopo 2… Ac5 non prendere il pedone: 3. fxe5 lascia entrare la donna nera con 3… Dh4+. Se pari con 4. g3, 4… Dxe4+ dà scacco e attacca la torre in h1, che è persa. Gioca prima 3. Cf3, che sorveglia la casa h4.

- «if 3. fxe5?? Qh4+! 4. g3 (4. Ke2?? Qxe4#) Qxe4+ picking up the rook on h1. 3. Nf3 is the main move: controlling h4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «3...Qh4+! 4.g3 leading to the loss of a rook after 4...Qxe4+ 5.Qe2 Qxh1» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4/2...Bc5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 33,6 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 1,2 dalla sua scelta; la mossa giusta ne perde 1,1.

## Wade Defense

**In una frase.** Rispondi a 1. d4 con 1… d6 e, dopo 2. Cf3, porti subito l’alfiere in g4: invece di rientrare in una difesa più nota, prendi una strada tua.

- «The Wade Defence is a chess opening characterised by the initial moves:» — <https://en.wikipedia.org/wiki/Wade_Defence>
- «2.Nf3 can transpose to any of the earlier mentioned lines, or Black may play 2...Bg4 (the Wade Defence). 2.c4 e5 is another independent line» — <https://en.wikipedia.org/wiki/Queen's_Pawn_Game>

**Il Bianco.** Con 2. Cf3 il Bianco tiene aperte le sue scelte e controlla la casa e5.

- «2. Nf3, keeping the options open while controlling the e5 square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6>

**Il Nero.** Il Nero deve essere pronto anche ad altro: se il Bianco risponde a 1… d6 con 2. e4, la partita diventa una Difesa Pirc o una Difesa Moderna.

- «it does allow White to transpose into the Pirc or Modern defence by playing 2. e4, so Black must enjoy playing these defences or should shy from this move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6>

## Semi-Slav Defense Accepted

**In una frase.** Con 5… dxc4 prendi il pedone che il Bianco ha lasciato indifeso. È una scelta coraggiosa: ne nascono posizioni caotiche, piene di tattica.

- «Black boldly accepts the gambit pawn, but their material advantage is only temporary.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6/5._Bg5/5...dxc4>
- «The resulting positions will be very chaotic and theoretical, making it very dangerous for an unprepared player.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6/5._Bg5/5...dxc4>
- «the pawn of c4 remains unprotected» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>

**Il Bianco.** Il Bianco occupa il centro con 6. e4 e vuole spingere ancora in e5, contro il cavallo in f6 che il suo alfiere inchioda (il cavallo non può muoversi senza lasciare in presa la donna).

- «6. e4, establishing a large center and planning to continue with e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6/5._Bg5/5...dxc4>
- «White refuses to shut in the dark-squared bishop, instead developing it to an active square where it pins the black knight.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «Black breaks the pin on the h4–d8 diagonal» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «White lacks the usual counterplay with e4–e5 against the pinned knight» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>

**Il Nero.** Il Nero difende il pedone in più con 6… b5. Il vantaggio di materiale dura poco, ma in cambio completa presto lo sviluppo (porta fuori i pezzi) e ottiene un gioco molto attivo.

- «White takes control of the center with 6.e4 as Black defends his extra pawn with 6...b5.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «Black will soon complete his development, gaining great dynamic compensation» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>

**La parola.** Vivace

- «5...dxc4 (triggering the ultra-sharp Botvinnik Variation)» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>

## Slav Indian

**In una frase.** Con 2… c6 prepari la spinta del pedone in d5: quasi sempre è solo un’altra strada per arrivare alla Difesa Slava.

- «This move is often used as an alternative move-order to get into the Slav defence or, sometimes, the Czech Indian. If White plays 3. Nf3 or 3. Nc3 Black is most likely to respond with 3...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c6>

**Il Bianco.** Il Bianco di solito porta fuori un cavallo, con 3. Cf3 o con 3. Cc3. Può anche provare 3. Af4, che porta la partita su una strada tutta sua.

- «If White plays 3. Nf3 or 3. Nc3 Black is most likely to respond with 3...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c6>
- «However, there is two independent lines in this variation. The first occurs after 3. Bf4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c6>

**Il Nero.** Contro un cavallo il Nero quasi sempre spinge il pedone in d5 ed entra nella Difesa Slava. Contro 3. Af4 la risposta più seria è 3… Db6: la donna punta insieme i pedoni b2 e d4.

- «If White plays 3. Nf3 or 3. Nc3 Black is most likely to respond with 3...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c6>
- «The first occurs after 3. Bf4, where the most critical response is 3...Qb6 (targeting the b- and d-pawns)» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c6>

## Rat Defense

**In una frase.** Rispondi a 1. d4 con 1… d6 e, dopo 2. c4, spingi 2… e5: sfidi il centro del Bianco e lotti per lo sviluppo, cioè per portare fuori i pezzi.

- «2...e5 is the Rat defense, a 'pure' d4-d6 line.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6/2._c4>
- «The Rat Defence is a solid option for black in the Old Indian. It mainly challenges white’s center and fights for development.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6/2._c4/2...e5>

**Il Bianco.** Il Bianco può prendere il pedone con 3. dxe5. Oppure, già alla seconda mossa, può giocare 2. e4 e portare la partita nella Difesa Pirc o nella Difesa Moderna.

- «White may take the pawn with 3. dxe5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6/2._c4/2...e5>
- «It is certainly not a bad move on Black's part, but it does allow White to transpose into the Pirc or Modern defence by playing 2. e4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6>

**Il Nero.** Il Nero comincia con una mossa che di solito porta in altre aperture più conosciute. Se il Bianco prende in e5, il Nero punta a un finale solido.

- «As with many of Black's off-beat 1st move alternatives, this move does not hold independent status as it usually transposes into other mainstream openings.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6>
- «Black aims for a solid endgame position if 3.dxe5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6/2._c4/2...e5>

**La parola.** Solida

- «The Rat Defence is a solid option for black in the Old Indian.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d6/2._c4/2...e5>

## English Defense

**In una frase.** Con 1… e6 e 2… b6 lasci che il Bianco formi un largo centro di pedoni: poi cercherai di farlo crollare attaccandolo da lontano, a partire dall’alfiere in b7.

- «After 1.d4 e6 2.c4 b6, Black allows White to form a broad pawn centre with 3.e4, which Black will then attempt to undermine in hypermodern style with moves such as ...Bb7, ...Bb4, and sometimes even ...Qh4 and/or ...f5.» — <https://en.wikipedia.org/wiki/English_Defence>

**Il Bianco.** Il Bianco può accettare l’invito e formare un largo centro con 3. e4. Se invece rinuncia, per esempio con 3. Cc3, la partita passa facilmente a un’altra apertura.

- «Black allows White to form a broad pawn centre with 3.e4» — <https://en.wikipedia.org/wiki/English_Defence>
- «If White decides against playing e4, for example by opting for 3.Nc3, play will likely transpose to a form of b6 Nimzo-Indian Defence» — <https://en.wikipedia.org/wiki/English_Defence>

**Il Nero.** Il Nero attacca il centro bianco con i pezzi: gli alfieri in b7 e in b4, e a volte perfino la donna in h4 o la spinta del pedone f.

- «which Black will then attempt to undermine in hypermodern style with moves such as ...Bb7, ...Bb4, and sometimes even ...Qh4 and/or ...f5.» — <https://en.wikipedia.org/wiki/English_Defence>

## Neo-Grünfeld Defense

**In una frase.** Spingi il pedone in d5 come nella Grünfeld, anche se il Bianco non ha ancora portato il cavallo in c3: così sfidi subito il suo centro.

- «Systems in which White delays the development Nc3 are known as the Neo-Grünfeld Defence» — <https://en.wikipedia.org/wiki/Grünfeld_Defence>
- «Black continues playing in a Grünfeld style.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._f3/3...d5>
- «here Black immediately plays 3...d5 to stop e4 (at least temporarily) and challenge White's occupation of the center» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>

**Il Bianco.** Il Bianco aspetta a portare il cavallo in c3. Con 3. f3 prepara la spinta in e4 con un pedone, per un grande centro; con 3. g3 sceglie invece il fianchetto (l’alfiere in g2, sulla diagonale lunga).

- «It prepares e4 with a pawn to secure a big center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._f3>
- «they may also choose to fianchetto it, in which case they may start with 3. g3» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6>
- «more commonly, 1.d4 Nf6 2.c4 g6 3.g3 d5» — <https://en.wikipedia.org/wiki/Grünfeld_Defence>

**Il Nero.** Il Nero spinge lo stesso il pedone in d5, nello stile della Grünfeld. Contro 3. f3, dopo il cambio in d5 e la spinta bianca in e4, il suo cavallo non trova un cavallo da prendere in c3: deve ritirarsi, meglio in b6.

- «This is different from the usual Grünfeld since after 4...Nxd5 5. e4 Black's knight doesn't have the option of taking on c3, so it must move to b6 or f6 (b6 being the better option).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._f3/3...d5>

## Rapport-Jobava System

**In una frase.** Giochi il Sistema di Londra con il cavallo in c3 invece che in d2: alfiere in f4 e cavallo puntano insieme alla casa c7 del Nero.

- «It combines Bf4 with Nc3 (this knight would usually be developed to d2 in the standard London System), creating potential threats against Black's c7.» — <https://en.wikipedia.org/wiki/London_System>

**Il Bianco.** Il Bianco spesso porta il cavallo in b5, alla quarta o alla quinta mossa: da lì minaccia una forchetta in c7 (il cavallo attacca due pezzi insieme).

- «White often plans to threaten a knight fork on the c7 square after Nb5, usually played on the fourth or fifth move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bf4>

**Il Nero.** Il Nero di solito attacca subito il centro con 3… c5. Oppure gioca 3… a6, che toglie al cavallo la casa b5, o la mossa naturale 3… e6, che aiuta a portare fuori i pezzi.

- «Black typically challenges the center immediately with 3...c5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bf4>
- «Alternatively, Black often plays the 3...a6 Anti-Jobava to control the b5 square or the natural 3...e6 development move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bf4>

## Van Geet Opening

**In una frase.** Apri con 1. Cc3: il cavallo va su una buona casa, da cui controlla il centro. Spesso la partita rientra poi in un’apertura più comune.

- «1. Nc3 is an unusual opening that allows for a variety of transpositions, along with some independent lines.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nc3>
- «Though it is a sensible move, developing a knight to a good square to control the centre, it is much less common than 1. Nf3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nc3>

**Il Bianco.** Il Bianco sviluppa (porta fuori) un pezzo su una buona casa. Ma ci sono due difetti: il cavallo sta davanti al pedone c, che così non può avanzare, e non impedisce al Nero di occupare il centro.

- «The reasons for 1.Nc3's lack of popularity are that it does not stop Black from occupying the center» — <https://en.wikipedia.org/wiki/Dunst_Opening>
- «it blocks White's c-pawn from advancing to c3 or c4 (often desirable) without first moving the knight» — <https://en.wikipedia.org/wiki/Dunst_Opening>

**Il Nero.** Il Nero di solito risponde 1… d5: occupa il centro e minaccia di spingere ancora il pedone in d4, per guadagnare spazio e costringere il cavallo a muoversi di nuovo.

- «In fact 1...d5 is the main response. 1...d5 threatens 2...d4 to take space and force White's knight to move again.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nc3>
- «This is one of Black's best replies, occupying the center and undermining the unsettled position of White's knight.» — <https://en.wikipedia.org/wiki/Dunst_Opening>

## Richter-Veresov Attack

**In una frase.** Porti fuori in fretta cavallo e alfiere dal lato di donna, in c3 e in g5: poi vuoi arroccare lungo (il re verso il lato di donna) e spingere il pedone in e4.

- «White's plans typically include rapid queenside castling and an early f3 and e4.» — <https://en.wikipedia.org/wiki/Richter%E2%80%93Veresov_Attack>
- «As a tool for rapid piece development, it resembled a king pawn opening, and required fewer pawn moves than standard queen pawn fare.» — <https://en.wikipedia.org/wiki/Richter%E2%80%93Veresov_Attack>

**Il Bianco.** Con 3. Ag5 il Bianco minaccia di cambiare l’alfiere per il cavallo f6 e di lasciare al Nero due pedoni sulla colonna f. Poi prepara la spinta in e4 con il pedone in f3 e attacca dal lato di re.

- «White would be happy to reduce Black's control of the centre and play against Black's doubled f-pawns. Because White has prioritised developing their queen's side minor pieces, they also have plans to castle long and attack on the king's side. Another common theme is f3 to prepare e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bg5>

**Il Nero.** Il Nero spesso risponde 3… Cbd7: un cavallo difende l’altro, e così i suoi pedoni non vengono rovinati. Poi vuole liberarsi spingendo il pedone e e portando l’alfiere in e7.

- «3...Nbd7 is the modern main line. Though for the moment this leaves Black's c8-bishop on the bench, it defends the knight with the other knight, and so disincentivises 4. Bxf6?!» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bg5>
- «Black usually looks to continue with ...e6 and ...Be7 to free their position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bg5>
- «Black has several options to avoid doubling their pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bg5>

**La parola.** Vivace

- «This is an offbeat, aggressive system.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bg5>

## Czech Defense

**In una frase.** Contro 1. e4 metti il pedone in d6 e il cavallo in f6, poi giochi 3… c6: il pedone controlla le case b5 e d5 e apre una strada alla tua donna.

- «The move 3...c6 serves several key functions: it supports control over critical squares b5 and d5, helping to prevent White’s knight or bishop from infiltrating there. Additionally, it opens up possibilities for Black’s queen to develop actively with ...Qa5 or ...Qb6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...c6>
- «After 1.e4 d6 2.d4 Nf6 3.Nc3, an alternative to 3...g6 is 3...c6, which has been called the Pribyl System and the Czech Defence.» — <https://en.wikipedia.org/wiki/Pirc_Defence>

**Il Bianco.** Il Bianco, lasciato solo al centro, si prende spazio con due pedoni in d4 e in e4. Con 3. Cc3 difende il pedone e4, attaccato dal cavallo nero, e sviluppa (porta fuori) il cavallo nella sua casa più attiva.

- «Unopposed in the centre, White takes extra space.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4>
- «White defends their e4 pawn, which was under attack, by developing their knight to its most active square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3>

**Il Nero.** Il Nero costruisce una posizione solida ma elastica: spesso mette la donna in c7, il cavallo in d7 e l’alfiere in e7, e aspetta il momento giusto per spingere un pedone in e5 o in d5.

- «Black often follows with ...Qc7, ...Nbd7, and ...Be7, aiming for a solid but dynamic structure where ...e5 or ...d5 can be played at the right moment.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...c6>
- «The Czech Defense is a flexible and multipurpose system within the Pirc family.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...c6>

**La parola.** Solida

- «Black often follows with ...Qc7, ...Nbd7, and ...Be7, aiming for a solid but dynamic structure where ...e5 or ...d5 can be played at the right moment.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...c6>

## Kangaroo Defense

**In una frase.** Dopo 1… e6 dai subito scacco con 2… Ab4+. Spesso poi la partita passa a un’altra apertura più conosciuta, secondo come il Bianco para lo scacco.

- «The game often transposes to a Nimzo-Indian Defence, a Dutch Defence, a Queen's Gambit Declined, an English Defence, or a Bogo-Indian Defence.» — <https://en.wikipedia.org/wiki/Keres_Defence>
- «A unique opening order is 2...Bb4+, the Keres Defense. This is usually also a transpositional tool» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6/2._c4>

**Il Bianco.** Il Bianco può parare lo scacco in tre modi: con un cavallo in c3 o in d2, oppure con 3. Ad2, che oggi è la risposta abituale.

- «White can respond 3.Nc3, 3.Nd2, or 3.Bd2.» — <https://en.wikipedia.org/wiki/Keres_Defence>
- «The standard reply today, 3.Bd2, was recommended by Howard Staunton.» — <https://en.wikipedia.org/wiki/Keres_Defence>

**Il Nero.** Dopo 3. Ad2 il Nero può cambiare gli alfieri con 3… Axd2+, oppure giocare 3… De7 e lasciare che il Bianco spinga il pedone in e4.

- «After 3.Bd2, Black can continue with 3...Bxd2+ into a line of the Bogo-Indian, and 3...a5 will also usually transpose to a Bogo-Indian when White plays Nf3. Or Black can allow White to play e4: 3...Qe7 4.e4 d5» — <https://en.wikipedia.org/wiki/Keres_Defence>

## King's Gambit Accepted

**In una frase.** Prendi con 2… exf4 il pedone che il Bianco regala: hai un pedone in più e tocca a lui dimostrare che ne valeva la pena.

- «Black grabs the extra pawn. Accepting the gambit and forcing White to justify an advantage is the most testing response.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>

**Il Bianco.** Il Bianco deve prima togliere alla donna nera lo scacco in h4: per questo gioca 3. Cf3. Poi vuole spingere il pedone in d4, prendere il centro e riprendersi il pedone in f4.

- «3. Nf3 is the most obvious approach: control the h4 square and develop a piece to its most active square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4/2...exf4>
- «Now, White at last threatens to play d4, taking over the centre and discovering an attack on f4 to recover the pawn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4/2...exf4>

**Il Nero.** Il Nero ha due strade. Può tenersi il pedone in più, difendendolo con il pedone g. Oppure lo restituisce presto, spingendo il pedone d di due case per portare fuori i pezzi più in fretta.

- «Black's two main approaches are to attempt to hold on to the pawn with ...g5, sometimes after preparing the move with ...h6, or to return the pawn with an early ...d5 in order to facilitate development.» — <https://en.wikipedia.org/wiki/King's_Gambit>

## Pseudo Queen's Indian Defense

**In una frase.** Con 2… b6 decidi subito dove andrà il tuo alfiere di donna: in b7, sulla diagonale lunga (questo si chiama fianchetto).

- «2...b6, the Pseudo-Queens Indian defence, and 2...d6, the Wade-Tartakower defence, make a decision about Black's queenside bishop instead.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «Queen's Indian-type defence: Nf6, b6, Bb7, e6, d6, Be7, Nbd7.» — <https://en.wikipedia.org/wiki/London_System>

**Il Bianco.** Con 2. Cf3 il Bianco ha tenuto aperte le sue scelte; ora decide lo schema. Può giocare 3. c4, preparare anche lui il fianchetto con 3. g3, oppure portare fuori l’alfiere con 3. Ag5.

- «This move keeps White's options open: they can first see how Black intends to play before deciding on a response.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «Then, White chooses which line they would like to play, generally from the options 3. c4, 3. g3 (preparing to fianchetto), 3. Bg5 or 3. Bf4, or 3. e3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>

**Il Nero.** Il Nero resta flessibile. Contro il Sistema di Londra, per esempio, mette l’alfiere in b7 e guarda come gioca il Bianco prima di decidere dove vanno i pedoni del centro e da che parte arroccare (mettere il re al sicuro).

- «Black adopts a flexible hypermodern defence, preventing a knight incursion on e5, and then waits to see how White will proceed before deciding on the placement of the central pawns and on which side to castle.» — <https://en.wikipedia.org/wiki/London_System>

## King's Indian Attack, with Bf5

**In una frase.** Schieri i pezzi come nella Difesa Est-Indiana, ma con il Bianco e una mossa in più: cavallo in f3, fianchetto (l’alfiere in g2, sulla diagonale lunga) e re al sicuro.

- «In the King's Indian Attack, White uses the same setup adopted by Black in the King's Indian Defence. Due to White's extra tempo, however, the nature of the subsequent play is often different from a typical King's Indian Defence.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «A sound, but very unambitious opening move where white almost certainly intends to fianchetto his bishop and enable castling.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...Nf6/2._g3>

**Il Bianco.** Il Bianco fa il fianchetto e arrocca (mette il re al sicuro). In questo schema il suo piano più comune è spingere il pedone e fino in e5, per guadagnare spazio e attaccare dal lato di re.

- «White's most common plan involves the central pawn push e4–e5, leading to a central bind, kingside space, and practical attacking chances against a kingside-castled black king.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

**Il Nero.** Con 4… Af5 il Nero porta l’alfiere fuori dalla catena dei suoi pedoni: così non resta chiuso in c8 dietro di loro, come gli capita in altre linee.

- «Alternatively, Black can look to develop the c8-bishop outside the pawn chain, either to g4 (the Keres System, e.g. 1.Nf3 d5 2.g3 Nf6 3.Bg2 c6 4.0-0 Bg4) or to f5 (giving a reversed London System).» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «the queen's bishop on c8 is trapped behind the pawn chain» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

**La parola.** Solida

- «A sound, but very unambitious opening move where white almost certainly intends to fianchetto his bishop and enable castling.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...Nf6/2._g3>

## Lion Defense

**In una frase.** Vuoi un pedone in e5, ma senza farti cambiare le donne: per questo prima metti il cavallo in d7 con 3… Cbd7.

- «A sideline in the Pirc defence, where Black wants to play ...e5. Playing ...Nd7 first increases Black's control of e5 by unpinning the d6 pawn from the queen: whereas if 3...e5, White had the option of a favourable queen trade (dxe5 dxe5 Qxd8+ Kxd8), 3...Nd7 obstructs the d-file and so threatens 4...e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...Nbd7>

**Il Bianco.** La mossa più comune è 4. Cf3, che porta fuori un pezzo ma lascia al Nero la spinta in e5. La più severa è 4. f4: un pedone in più che controlla la casa e5.

- «4. Nf3, developing a piece, is the most common move but allows 4...e5: Black takes some central space at last and is happy to allow 5. dxe5 dxe5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...Nbd7>
- «4. f4, the Anti-Philidor, is the most critical move. It increases White's control of e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...Nbd7>

**Il Nero.** Il Nero vuole spingere il pedone in e5, sostenuto da quello in d6. Il cavallo in d7 chiude la colonna d: se i pedoni si cambiano in e5, il Bianco non può più cambiare le donne a suo vantaggio.

- «The resulting structure, with pawns on e5 and d6, is the same as the Philidor defence» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...Nbd7>
- «3...Nd7 obstructs the d-file and so threatens 4...e5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6/2._d4/2...Nf6/3._Nc3/3...Nbd7>

## Polish Opening

**In una frase.** Apri con 1. b4: invece di occupare subito il centro guadagni spazio sul lato di donna e prepari l’alfiere in b2, sulla diagonale lunga.

- «The purpose of this move is to fight for a spatial advantage on the queenside instead of immediately taking control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>
- «2. Bb2, fianchettoing the bishop on the powerful a1-h8 diagonal» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>

**Il Bianco.** Il Bianco porta l’alfiere in b2 (un fianchetto: l’alfiere sulla diagonale lunga) e solo dopo spinge un pedone al centro. A volte avanza ancora il pedone b, fino in b5, per scacciare un cavallo da c6.

- «White will claim their share of the centre after getting the queen’s bishop fianchettoed and an eventual pawn advance in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>
- «At some point a quick b4-b5 might dislodge a knight on c6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>

**Il Nero.** Il Nero di solito risponde 1… e5: si prende una fetta di centro un po’ più grande del solito e apre la strada all’alfiere, che ora può prendere il pedone b4.

- «Black plays the most common reply. This pawn move gives Black a share of the centre slightly larger than in standard openings, while freeing the bishop on f8 to take White's b4 pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4/1...e5>

**L’errore tipico.** Dopo 1… e6 e 2. Ab2 il pedone b4 sembra gratis, ma 2… Axb4 è un errore: l’alfiere bianco prende in g7 con 3. Axg7, attacca la torre nell’angolo e il Nero la perde.

- «The idea after Bb2 is that the black can't play Bxb4 right away. For example, after 1. b4 e6 2. Bb2 Bxb4??, White responds with 3. Bxg7, at which point Black loses a rook.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 43,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 1,5 dalla sua scelta.

## Benko Gambit Declined

**In una frase.** Il Nero ti offre il pedone b, ma tu non lo prendi: così eviti le posizioni del gambetto (un pedone regalato per avere gioco) accettato. Il modo più semplice è 4. Cf3.

- «There are various alternatives that avoid some of the problems entailed in the main line. The simplest is to just decline the gambit with 4.Nf3.» — <https://en.wikipedia.org/wiki/Benko_Gambit>

**Il Bianco.** Il Bianco difende il pedone c4 con 4. Cf3. Oppure gioca 4. Cd2: lascia prendere il pedone, spinge in e4 e lo riprende con l’alfiere. Con 4. a4, invece, obbliga il pedone b5 a decidersi subito.

- «Defending the c-pawn with 4. Nf3 is the "main line" of the Benko gambit declined on turn four.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>
- «4. Nd2 is the quiet line. White's idea is to allow 4...bxc4, then play 5. e4, supported by the knight and recover the pawn with the bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>
- «Black cannot leave their b-pawn there and maintain the tension» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>

**Il Nero.** Se il Bianco rifiuta, il Nero può spingere il pedone in b4: prende spazio sul lato di donna e toglie al cavallo bianco la casa c3. Spesso però aspetta, per vedere se il Bianco prenderà più tardi.

- «Generally, declining at this stage is suboptimal because it allows Black to play ...b4!, expanding on the queenside and controlling a3 and c3, where White's knight would like to develop. In practice, Black often leaves the tension between the b- and c-pawns to see if White will accept the invitation to transpose back into a Benko gambit accepted.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>

## Blumenfeld Countergambit

**In una frase.** Offri un pedone sul lato con 4… b5, un gambetto (regali un pedone per avere altro): in cambio vuoi un centro imponente, con tre pedoni vicini.

- «Black sacrifices a wing pawn to establish an imposing centre with pawns on c5, d5 and e6.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>

**Il Bianco.** Il Bianco può accettare con 5. dxe6 e poi prendere il pedone b: resta con un pedone in più. La mossa più giocata è però 5. Ag5. Più avanti cerca di reagire al centro spingendo il pedone in e4.

- «Accepting the gambit with 5.dxe6 fxe6 6.cxb5 is a common continuation, though slightly less common than 5.Bg5.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>
- «leading to a position where White has an extra pawn but Black has achieved central domination» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>
- «White, on the other hand, will typically look to counter in the centre by playing e4 at some point» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>

**Il Nero.** Il Nero vuole dominare il centro con i pedoni. Poi mette gli alfieri in b7 e in d6 e usa per la torre la colonna f, rimasta mezza aperta: così gioca dal lato del re.

- «The natural development of the bishops to b7 and d6, combined with the half-open f-file for a rook, tend to facilitate Black's play on the kingside.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>

## Mexican Defense

**In una frase.** Rispondi a 1. d4 portando fuori subito i due cavalli, in f6 e in c6: metti in gioco i pezzi in fretta e decidi dopo dove vanno i pedoni del centro.

- «Black begins the game by developing both knights, keeping their central pawn options flexible.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...Nc6>
- «Black develops quickly, has a flexible pawn structure» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>

**Il Bianco.** Il Bianco gioca di solito 3. Cf3, che impedisce al Nero di spingere in e5. Può anche avanzare con 3. d5, una mossa ambiziosa ma rara.

- «the most common is 3. Nf3 to discourage the e5 break.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...Nc6>
- «The most common move, preventing 3...e5.» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>
- «This ambitious move is playable but rarely seen. Black normally responds with 3...Ne5.» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>

**Il Nero.** Il Nero vuole colpire al centro con i pedoni: spinge subito 3… e5 se il Bianco glielo permette, oppure mette prima un pedone in e6 e poi uno in d5.

- «is prepared to strike back in the center with 3...e5, or with ...e6 and ...d5.» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>
- «This is White's second-most popular move. After the thematic 3...e5» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>

**L’errore tipico.** Dopo 3. d5 il cavallo va in e5 e il Bianco spinge 4. e4, lasciando il pedone in presa. Se il Nero lo prende con 4… Cxe4, arriva 5. Dd4: la donna attacca i due cavalli insieme e ne guadagna uno. Meglio 4… e6.

- «Then after 4.e4 (inviting 4...Nxe4?? 5.Qd4 winning a knight)» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>
- «He and Palliser both recommend 4...e6 instead» — <https://en.wikipedia.org/wiki/Black_Knights'_Tango>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 26,3 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0.

## Owen Defense

**In una frase.** Rispondi a 1. e4 con 1… b6 per fare il fianchetto (l’alfiere in b7, sulla diagonale lunga): lasci il centro al Bianco e lo controlli da lontano.

- «1...b6 is Owen's defence. Black intends Bb7 to control the other long diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>
- «It is offbeat in that Black allows White to play 2. d4 and easily control the centre. Black usually fianchettos the light-squared bishop to b7, and may plan to assault White's big centre with ...c5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...b6>

**Il Bianco.** Il Bianco gioca 2. d4 e si prende il centro senza fatica. Poi protegge il pedone e4: di solito mette l’alfiere in d3, oppure il cavallo in c3.

- «It is offbeat in that Black allows White to play 2. d4 and easily control the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...b6>
- «After 1. e4 b6 2. d4 Bb7 the mainline has historically been 3. Bd3 e6 4. Nf3» — <https://en.wikipedia.org/wiki/Owen's_Defence>
- «The main 3rd move alternative for White has been to defend the e4-pawn with 3. Nc3» — <https://en.wikipedia.org/wiki/Owen's_Defence>

**Il Nero.** Il Nero mette l’alfiere in b7 e poi vuole attaccare il grande centro del Bianco, per esempio spingendo il pedone c in c5.

- «Black usually fianchettos the light-squared bishop to b7, and may plan to assault White's big centre with ...c5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...b6>

**L’errore tipico.** Dopo 3. Ad3 non spingere 3… f5 per attaccare il centro: indebolisci il lato del tuo re. Il Bianco prende con 4. exf5 e, se l’alfiere mangia in g2, dà scacco con 5. Dh5+. Nella linea più nota finisce con il matto dell’alfiere, 8. Ag6#.

- «it is harder for Black to augment their pressure against the centre with ...f5, which weakens the kingside» — <https://en.wikipedia.org/wiki/Owen's_Defence>
- «In the 17th century Greco had already given the line 4. exf5! Bxg2 5. Qh5+ g6 6. fxg6 (diagram) Nf6?? 7.gxh7+ Nxh5 8.Bg6#.» — <https://en.wikipedia.org/wiki/Owen's_Defence>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 22,2 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 2,2 dalla sua scelta.

## Center Game

**In una frase.** Apri subito il centro con 2. d4: i pedoni si cambiano, le linee si aprono e i tuoi pezzi escono in fretta.

- «White strikes in the center, attacking Black's e-pawn and aiming to open lines for rapid development.» — <https://en.wikipedia.org/wiki/Center_Game>
- «White threatens to take on e5, but really they are provoking exd4, and planning to develop their pieces rapidly by opening up the d-file for their queen and bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>

**Il Bianco.** Il Bianco di solito riprende il pedone con la donna, 3. Dxd4. Quando il cavallo nero la attacca, la sposta con 4. De3: da lì più tardi può andare in g3 e puntare il pedone g7.

- «The most common continuation is the exchange 2...exd4 3.Qxd4» — <https://en.wikipedia.org/wiki/Center_Game>
- «The best move for the queen seems to be 4.Qe3, which has been called the Paulsen Attack.» — <https://en.wikipedia.org/wiki/Center_Game>
- «From e3, the queen may later move to g3, where pressure would be exerted on the square g7, defended only by Black's bishop.» — <https://en.wikipedia.org/wiki/Center_Game>

**Il Nero.** Il Nero quasi sempre prende il pedone, 2… exd4, e poi gioca 3… Cc6: porta fuori un cavallo e intanto costringe la donna bianca a muoversi una seconda volta.

- «Black has some options, but almost always takes the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>
- «Black's usual response is 3...Nc6, which develops with a gain of tempo, as White must move the queen a second time.» — <https://en.wikipedia.org/wiki/Center_Game>

**La parola.** Diretta

- «White plays 2. d4 to smash open the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>
- «White strikes in the center, attacking Black's e-pawn and aiming to open lines for rapid development.» — <https://en.wikipedia.org/wiki/Center_Game>

## Center Game Accepted

**In una frase.** Il Bianco spinge 2. d4 per aprire il centro e tu prendi il pedone con 2… exd4: è la risposta più giocata, e anche la migliore.

- «White plays 2. d4 to smash open the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>
- «2...exd4, the Centre game accepted, is Black's most common and objectively best move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>

**Il Bianco.** Il Bianco vuole aprire il centro per sviluppare (portare fuori) i pezzi in fretta. Di solito riprende subito il pedone con 3. Dxd4; oppure con 3. c3 lo lascia al Nero, per fare ancora più in fretta.

- «White threatens to take on e5, but really they are provoking exd4, and planning to develop their pieces rapidly by opening up the d-file for their queen and bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>
- «3. Qxd4 is the main move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4>
- «3. c3 is the Danish gambit. White offers to let Black keep the pawn in return for rapid development.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4>

**Il Nero.** Il Nero, dopo 3. Dxd4, porta fuori il cavallo con 3… Cc6: attacca la donna, che deve muoversi un’altra volta, e così il Nero guadagna una mossa.

- «3. Qxd4 is the main move. This allows Black to develop 3...Nc6 with tempo, forcing White to move their queen again.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4>

**La parola.** Diretta

- «White plays 2. d4 to smash open the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4>

## Queen's Indian Accelerated

**In una frase.** Giochi 2… b6 per preparare subito il fianchetto dell’alfiere di donna (l’alfiere in b7, sulla diagonale lunga): una mossa prima del solito.

- «Black prepares to fianchetto their queenside bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...b6>

**Il Bianco.** Con 2. c4 il Bianco ha preso spazio e controlla di più la casa d5. Il suo cavallo di donna può uscire in c3, una casa attiva, senza chiudere la strada al pedone c.

- «White takes more space and increases the control of the important d5 square. This move order allows White's queenside knight to develop to the active c3 square without blocking the c-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4>

**Il Nero.** Il Nero prepara l’alfiere in b7. Di solito l’Ovest-Indiana nasce in un altro ordine: prima 2… e6 e solo dopo, quando il cavallo bianco è in f3, il pedone in b6. Qui il Nero lo gioca per primo.

- «2...b6 is the Accelerated Queen's Indian. Black prepares to fianchetto their queenside bishop. It is "accelerated" as the Queen's Indian is usually reached through the move order 2...e6 3. Nf3 b6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4>

## Mikenas Defense

**In una frase.** Rispondi a 1. d4 con 1… Cc6, una mossa rara: porti fuori un cavallo e prepari la spinta del pedone in e5.

- «A rare move. 1...Nc6 develops a knight and prepares ...e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>

**Il Bianco.** Il Bianco di solito gioca 2. Cf3, che porta fuori un pezzo e controlla la casa e5. Può anche attaccare subito il cavallo con 2. d5 e cacciarlo via.

- «2. Nf3 is most common move, developing and controlling e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>
- «White attacks the knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6/2._d5>
- «most importantly 2.d5 which chases the knight away, usually to e5» — <https://en.wikipedia.org/wiki/Bogoljubov–Mikenas_Defense>

**Il Nero.** Il Nero invita il Bianco ad avanzare troppo al centro, per poi contrattaccare. Paga un prezzo: il cavallo in c6 sta davanti al pedone c e lo blocca.

- «to encourage White to overextend in the centre before counter-attacking» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>
- «The move 1...Nc6 is a fairly committal move which blocks Black's c-pawn» — <https://en.wikipedia.org/wiki/Bogoljubov–Mikenas_Defense>

## Ponziani Opening

**In una frase.** Con 3. c3 prepari la spinta del pedone in d4, per avere due pedoni al centro; intanto apri alla donna la strada verso a4.

- «White announces they are determined to achieve 4. d4. It also opens up a diagonal allowing the queen to reach a4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._c3>

**Il Bianco.** Il Bianco vuole un forte centro di pedoni in e4 e d4. Paga un prezzo: il pedone in c3 toglie al cavallo la sua casa più naturale, e il pedone e4 resta senza difesa.

- «White's third move prepares to build a powerful pawn center with 4.d4» — <https://en.wikipedia.org/wiki/Ponziani_Opening>
- «The cost of c3, supporting d4, is that Nc3 is unavailable.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._c3>
- «takes away the most natural square for White's queen knight» — <https://en.wikipedia.org/wiki/Ponziani_Opening>
- «By not having played Nc3, White's e4 pawn is loose.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._c3>

**Il Nero.** Il Nero attacca subito il pedone e4, che è rimasto senza difesa: con 3… Cf6 oppure con 3… d5.

- «The strongest replies for Black therefore are those that target e4: either 3...Nf6 or 3...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._c3>

**La parola.** Vivace

- «it has a reputation for leading to sharp and dynamic play» — <https://en.wikipedia.org/wiki/Ponziani_Opening>

**L’errore tipico.** Portare fuori l’alfiere con 3… Ac5 è un errore frequente tra i dilettanti: il Bianco spinge 4. d4 e ottiene senza fatica i due pedoni al centro che voleva. Meglio attaccare subito il pedone e4 con 3… Cf6.

- «After a move like 3...d6 or 3...Bc5? (a common amateur mistake), White plays 4. d4 and secures their two pawn centre with smug satisfaction.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._c3>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 10,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,1 dalla sua scelta; la mossa giusta ne perde 1,5.

## Rubinstein Opening

**In una frase.** Giochi uno schema fisso: pedoni in d4 ed e3, cavallo in f3, alfiere in d3. Poi con 5. b3 prepari il posto all’altro alfiere in b2, sulla diagonale lunga.

- «White's center pawns are developed to d4 and e3, the king's knight is developed to f3, the king's bishop is developed to d3» — <https://en.wikipedia.org/wiki/Colle_System>
- «The dark-squared bishop is quite passive in the Colle system, so instead of playing c3, White can play b3, preparing to fianchetto the bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «One variation of the Colle is the Colle–Zukertort System (named after Johannes Zukertort), characterised by developing the dark-squared bishop on b2. The typical plan is: 1.d4 d5 2.Nf3 e6 3.e3 Nf6 4.Bd3 c5 5.b3 Nc6 6.0-0 Bd6 7.Bb2 0-0» — <https://en.wikipedia.org/wiki/Colle_System>

**Il Bianco.** Il Bianco porta fuori i pezzi con calma e prepara la spinta del pedone e in e4. Il pedone b3 appoggia anche una futura spinta in c4. Più avanti punta ad attaccare dal lato di re.

- «a system opening where their main idea is to prepare an eventual e4 pawn-break» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «The b3-pawn also supports the potential c2-c4 in the future.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «where White, despite their apparently innocuous development, will eventually play for a kingside attack» — <https://en.wikipedia.org/wiki/Colle_System>

**Il Nero.** Le prossime mosse del Bianco sono prevedibili, quindi il Nero sceglie con libertà il proprio schema: di solito alfiere in d6, pedone in c5 e pedone in b6.

- «Since White's next few moves are fairly predictable, Black can choose their own set-up quite freely.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «Black will usually go for their own set-up with ...Bd6, either ...Nc6 or ...Nbd7, ...c5 and ...b6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>

## Queen's Indian Defense, with e3

**In una frase.** Spingi il pedone in b6 per portare l’alfiere in b7, sulla diagonale lunga: da lì controlli le case e4 e d5 senza occuparle con i pedoni.

- «3...b6 increases Black's control over the central light squares e4 and d5 by preparing to fianchetto the queen's bishop, with the opening deriving its name from this maneuver.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defence>

**Il Bianco.** Con il pedone in e3 il Bianco sceglie uno sviluppo tranquillo: apre la strada all’alfiere di re, che spesso va in d3, e poi arrocca (mette il re al sicuro) dal lato corto.

- «Preparing to develop the king's bishop and castle kingside was also a favorite of Tigran Petrosian. This apparently quiet development may lead to complex middlegame play. Black usually replies 4...Bb7, then play may continue 5.Bd3 d5 6.0-0 or 5.Nc3 Bb4, transposing into the Nimzo-Indian Defense.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defence>

**Il Nero.** Il Nero di solito risponde portando l’alfiere in b7. Come nelle altre difese indiane, controlla il centro da lontano con i pezzi invece di occuparlo con i pedoni.

- «Black usually replies 4...Bb7» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defence>
- «As in the other Indian defenses, Black attempts to control the center with pieces in hypermodern style, instead of occupying it with pawns in classical style.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defence>

**La parola.** Solida

- «The opening is a solid defense to the Queen's Pawn Game.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defence>

## English Orangutan

**In una frase.** Apri con il pedone c e poi spingi anche 3. b4, come nell’Apertura Polacca: guadagni spazio sul lato di donna invece di occupare subito il centro.

- «The purpose of this move is to fight for a spatial advantage on the queenside instead of immediately taking control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>
- «The move b4 can always be played later in the game which is the reason why this opening is seldom seen nowadays» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>

**Il Bianco.** Il Bianco lotta per il centro dai lati: il pedone in c4 tiene d’occhio la casa d5 e, dopo la spinta in b4, l’alfiere di donna può andare in b2, sulla diagonale lunga (si chiama fianchetto).

- «White begins the fight for the centre by staking a claim to the d5-square from the wing, in hypermodern style.» — <https://en.wikipedia.org/wiki/English_Opening>
- «White will claim their share of the centre after getting the queen’s bishop fianchettoed and an eventual pawn advance in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>

**Il Nero.** Il Nero porta fuori il cavallo in f6 senza scoprire i suoi piani. Con il pedone in g6 prepara lo schema della Difesa Indiana di Re: l’alfiere in g7 e poi l’arrocco, che mette il re al sicuro.

- «Black keeps their options open with this move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c4/1...Nf6>
- «a direct King's Indian Defence setup with Nf6, g6, Bg7, 0-0» — <https://en.wikipedia.org/wiki/English_Opening>
- «English Opening, Anglo-Indian Defense, King's Indian Formation» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...Nf6/2._c4/2...g6>

## Van't Kruijs Opening

**In una frase.** Apri con 1. e3: liberi l’alfiere di re e la donna con una mossa modesta, e tieni aperta la strada verso molte altre aperture.

- «It releases the king's bishop, and makes a modest claim in the center (supporting a future d4), but the move is somewhat passive» — <https://en.wikipedia.org/wiki/Van_%27t_Kruijs_Opening>
- «its ability to transpose into many different openings explains its attraction for some players» — <https://en.wikipedia.org/wiki/Van_%27t_Kruijs_Opening>
- «White opens lines for their bishop and queen to enter the game» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>

**Il Bianco.** Il Bianco prepara la spinta del pedone in d4 e può passare ad aperture note, per esempio spingendo poi in c4 o in d4. Il difetto: il pedone e3 chiude la strada all’alfiere di donna.

- «play can transpose into lines of the English Opening if White plays c4, Queen's Pawn Opening with d4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>
- «A consideration is that the pawn on e3 prevents development of White's queenside bishop» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>

**Il Nero.** Il Nero ha l’occasione di prendersi il centro con i pedoni in e5 e d5. Vanno bene anche il cavallo in f6 o il fianchetto (il pedone in g6 e l’alfiere in g7, sulla diagonale lunga).

- «Black is given the opportunity to take over the centre with ...e5 and ...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>
- «1...Nf6, 1...e5, 1...d5, 1...c5 are all reasonable. 1...g6, intending ...Bg7, or 1...Nf6 followed by 2...g6, is a typical approach» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>

## King's Gambit Declined

**In una frase.** Non prendi il pedone che il Bianco regala e rispondi con 2… d5 al centro, oppure con 2… Ac5 che porta fuori l’alfiere: due modi sicuri di evitare le complicazioni.

- «There are several effective ways Black may decline the gambit instead. The most popular and sound are 2...Bc5 and 2...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «Overall 2...Bc5 gives an even game and avoids the fireworks of the king's gambit accepted» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>
- «Black declines the gambit in the "classical" way by developing the king's bishop to c5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4/2...Bc5>

**Il Bianco.** Dopo la spinta nera in d5 il Bianco di solito prende con 3. exd5. Contro l’alfiere in c5 gioca 3. Cf3, poi prepara la spinta in d4 con il pedone c: vuole un grande centro di pedoni.

- «3. exd5 is the main move» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4/2...d5>
- «3. Nf3 is the main move: controlling h4 so that fxe5 (or Nxe5) is now a threat, 3...d6 to defend the pawn then White has a variety of plans including c3 & d4 and building a mammoth three pawn centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>

**Il Nero.** Il Nero sfida il Bianco al centro e porta fuori i pezzi in fretta. Sa che la spinta del pedone f ha scoperto il re bianco: se il Bianco prende in e5, la donna nera dà scacco in h4.

- «Black rejects the pawn offered as a sacrifice, instead challenging White in the center and enabling quick development.» — <https://en.wikipedia.org/wiki/Falkbeer_Countergambit>
- «Black doesn't need to defend the e5-pawn directly, (say with 2...d6!?) because if White takes on e5, Black has the reply ...Qh4+!.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4>

**L’errore tipico.** Dopo 2… d5 il Bianco non può prendere il pedone e: 3. fxe5 è un errore noto. Dai scacco con 3… Dh4+ e, se lui para con 4. g3, 4… Dxe4+ attacca insieme il re e la torre in h1: la torre è tua. La mossa giusta era 3. exd5.

- «White has the choice of two centre pawns they may take, though 3. fxe5?? is a blunder as 3...Qh4+! 4. g3 Qxe4+ 5. Qe2 Qxh1 is most embarrassing.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._f4/2...d5>
- «White's standard reply is instead 3.exd5.» — <https://en.wikipedia.org/wiki/Falkbeer_Countergambit>
- «White usually plays 3.exd5 in response, as 3.fxe5 Qh4+ 4.g3 Qxe4+ wins White's rook.» — <https://en.wikipedia.org/wiki/King's_Gambit>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 38,2 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 2,4 dalla sua scelta; la mossa giusta ne perde 0.

## Anderssen's Opening

**In una frase.** Cominci con 1. a3, una mossa d’attesa: non porti fuori pezzi e non prendi il centro, lasci che sia il Nero a scegliere per primo.

- «Anderssen's Opening does little in the way of development or control of the center, and is rather more of a waiting move.» — <https://en.wikipedia.org/wiki/Anderssen's_Opening>
- «this is a prophylactic waiting move that allows Black to choose an opening down a tempo, should a3 be useful in such cases.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3>

**Il Bianco.** Il Bianco gioca come se avesse i pezzi neri, ma con il pedone già in a3. Spera in una posizione dove quel pedone torni utile: per esempio, dopo 1… e5, con 2. c4.

- «this opening is based on the idea that White is playing with the black pieces, but he has the move 1. a3 already played.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3>
- «1...e5 may transpose into an English (1. c4 e5 2. a3), where a3 is a useful move for White.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3>
- «White can then play 2.c4 (as occurred in the Morphy-Anderssen match), transposing to a Reversed Sicilian structure where a pawn on a3 may be useful.» — <https://en.wikipedia.org/wiki/Anderssen's_Opening>

**Il Nero.** Il Nero può mettere subito un pedone al centro con 1… d5; anche 1… e5 si può giocare. Con 1… g6 prepara invece il fianchetto (l’alfiere in g7, sulla diagonale lunga).

- «1...d5, which makes a straightforward claim on the center,» — <https://en.wikipedia.org/wiki/Anderssen's_Opening>
- «1...g6, which prepares to fianchetto the king's bishop to g7,» — <https://en.wikipedia.org/wiki/Anderssen's_Opening>
- «1...e5, also playable» — <https://en.wikipedia.org/wiki/Anderssen's_Opening>

## Mieses Opening

**In una frase.** Apri con 1. d3, una mossa prudente: liberi un alfiere ma prendi poco centro. Spesso la partita passa poi nello schema dell’Attacco Est-Indiano.

- «White's 1.d3 releases their c1-bishop and makes a modest claim for the centre» — <https://en.wikipedia.org/wiki/Mieses_Opening>
- «It would normally transpose into the King's Indian Attack, or with colours reversed, a Modern, Pirc, or King's Indian defence.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d3>

**Il Bianco.** Il Bianco libera l’alfiere in c1 e si prende solo una piccola parte del centro. Il rischio è chiudere l’altro alfiere, quello in f1, dietro il pedone d3.

- «White's 1.d3 releases their c1-bishop and makes a modest claim for the centre» — <https://en.wikipedia.org/wiki/Mieses_Opening>
- «This move is playable but not played much as it does little to claim the center and potentially locks in the light squared bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d3>

**Il Nero.** Il Nero ha molte risposte ragionevoli, tra cui 1… e5 e 1… d5: il Bianco non ha preso una parte grande del centro, come avrebbe fatto spingendo il pedone di due case.

- «Black has many reasonable responses, such as 1...e5, 1...d5, 1...c5, 1...Nf6, and 1...g6.» — <https://en.wikipedia.org/wiki/Mieses_Opening>
- «since it does not stake out as large a share of the centre as 1.d4 does, it is not a popular opening move» — <https://en.wikipedia.org/wiki/Mieses_Opening>

## Pterodactyl Defense

**In una frase.** Metti l’alfiere in g7, sulla diagonale lunga, e colpisci subito il centro con il pedone c: vuoi sorprendere l’avversario con una pressione immediata.

- «Black enters the rare and sharp Pterodactyl Defense, delaying ...Nf6 to strike at the center with pawns and the fianchettoed bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4/2...Bg7/3._Nc3/3...c5>
- «the Pterodactyl aims to catch opponents off guard with early pressure and queenside activity like ...Qa5 and ...Nc6» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4/2...Bg7/3._Nc3/3...c5>

**Il Bianco.** Se il Bianco ha il cavallo in c3 e prende il pedone in c5, il Nero può cambiare l’alfiere per quel cavallo: il Bianco resta con due pedoni sulla colonna c e fatica a difenderli tutti e due.

- «If White captures with 4. dxc5, then after Bxc3+ 5. bxc3, White is left with doubled c-pawns and must work hard to defend both c3 and c5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4/2...Bg7/3._Nc3/3...c5>

**Il Nero.** Il Nero rimanda l’uscita del cavallo in f6 per attaccare il centro con i pedoni e con l’alfiere. Poi porta la donna in a5 e il cavallo in c6, per farsi sentire presto sul lato di donna.

- «delaying ...Nf6 to strike at the center with pawns and the fianchettoed bishop» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4/2...Bg7/3._Nc3/3...c5>
- «the Pterodactyl aims to catch opponents off guard with early pressure and queenside activity like ...Qa5 and ...Nc6, often leading to dynamic, imbalanced play.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4/2...Bg7/3._Nc3/3...c5>

**La parola.** Vivace

- «With 3...c5!?, Black enters the rare and sharp Pterodactyl Defense» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6/2._d4/2...Bg7/3._Nc3/3...c5>

## Polish Defense

**In una frase.** Rispondi a 1. d4 con 1… b5: prepari l’alfiere in b7, sulla diagonale lunga, e impedisci al Bianco di spingere il pedone in c4.

- «Black prepares their queen's side bishop to be fianchettoed, and Black's pawn on b5 prevents White from playing c4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...b5>

**Il Bianco.** Il Bianco approfitta del centro lasciato libero: con 2. e4 mette due pedoni al centro e minaccia già di prendere il pedone b5 con l’alfiere.

- «However, this allows 2. e4 and White is able to occupy the centre with both pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...b5>
- «With ...b5, Black tries to take control of c4, but 1.d4 b5 is generally considered dubious after 2.e4, threatening 3.Bxb5.» — <https://en.wikipedia.org/wiki/Polish_Defense>

**Il Nero.** Il Nero vuole controllare la casa c4 e mettere l’alfiere sulla diagonale lunga (si chiama fianchetto). Però trascura il centro: è una difesa rischiosa, da giocare con attenzione.

- «With ...b5, Black tries to take control of c4» — <https://en.wikipedia.org/wiki/Polish_Defense>
- «MCO-9 (1957) states that the Polish "fails because it neglects the centre".» — <https://en.wikipedia.org/wiki/Polish_Defense>
- «1...b5 is the Polish Defence, a risky line that should be played with care.» — <https://en.wikipedia.org/wiki/Queen's_Pawn_Game>

## Blumenfeld Countergambit Accepted

**In una frase.** Prendi il pedone che il Nero offre sul lato di donna: resti con un pedone in più, mentre il Nero in cambio ottiene il dominio del centro.

- «Black's main move is then 6...d5, leading to a position where White has an extra pawn but Black has achieved central domination.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>

**Il Bianco.** Il Bianco accetta con 5. dxe6 e 6. cxb5. Poi di solito cerca di reagire al centro spingendo il pedone in e4; il pedone in più gli dà qualcosa da fare anche sul lato di donna.

- «Accepting the gambit with 5.dxe6 fxe6 6.cxb5 is a common continuation» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>
- «White, on the other hand, will typically look to counter in the centre by playing e4 at some point, while the additional queenside pawn also offers some initiative on that side of the board.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>

**Il Nero.** Il Nero regala un pedone laterale per costruire un centro imponente, con i pedoni in c5, d5 ed e6. Gli alfieri vanno in b7 e d6, la torre usa la colonna f: tutto aiuta il gioco sul lato di re.

- «Black sacrifices a wing pawn to establish an imposing centre with pawns on c5, d5 and e6.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>
- «The natural development of the bishops to b7 and d6, combined with the half-open f-file for a rook, tend to facilitate Black's play on the kingside.» — <https://en.wikipedia.org/wiki/Blumenfeld_Gambit>

## Queen's Indian Defense, with e3, Bb4+ Line

**In una frase.** Dai scacco con l’alfiere in b4, poi porti l’altro alfiere in b7: sulla diagonale lunga tiene d’occhio le case chiare del centro.

- «Black plays Bb4+ and White must block against the check.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nf3/3...Bb4>
- «3...b6 increases Black's control over the central light squares e4 and d5 by preparing to fianchetto the queen's bishop» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defense>

**Il Bianco.** Il Bianco para lo scacco con 4. Cbd2: così l’alfiere nero deve scegliere, scambiarsi con il cavallo oppure tornare indietro. Con 5. e3 prepara l’uscita dell’alfiere di re e l’arrocco corto (il re al sicuro).

- «4.Nbd2 is an alternative aiming to acquire the bishop for the knight or forcing Black's bishop to retreat.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>
- «Preparing to develop the king's bishop and castle kingside was also a favorite of Tigran Petrosian.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defense>

**Il Nero.** Con 4… b6 il Nero prepara il fianchetto dell’alfiere di donna (in b7, sulla diagonale lunga). Da lì controlla le case chiare e4 e d5: il centro lo sorveglia con i pezzi, senza occuparlo con i pedoni.

- «Black's most common replies are 4...b6, 4...0-0, and 4...d5.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>
- «As in the other Indian defenses, Black attempts to control the center with pieces in hypermodern style, instead of occupying it with pawns in classical style.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defense>
- «Black aims to fianchetto the queenside bishop and fight for e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nf3>

**La parola.** Solida

- «The opening is a solid defense to the Queen's Pawn Game.» — <https://en.wikipedia.org/wiki/Queen's_Indian_Defense>

## Robatsch Defense

**In una frase.** Lasci che il Bianco occupi il centro con i pedoni e metti l’alfiere in g7, sulla diagonale lunga (fianchetto): da lì attacchi quel centro senza occuparlo.

- «Black allows White to occupy the center with pawns on d4 and e4, then proceeds to attack and undermine this "ideal" center without attempting to occupy it.» — <https://en.wikipedia.org/wiki/Modern_Defense>
- «Black prepares to fianchetto their bishop to g7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>

**Il Bianco.** Il Bianco prende il centro con i pedoni. Mettendo un pedone anche in c4 ottiene lo schieramento che di solito si vede contro la Difesa Est-Indiana.

- «White can try 3. c4, obtaining structure normally seen against the King's Indian defence» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>

**Il Nero.** Il Nero aspetta a decidere dove va il cavallo di re: prima viene il fianchetto. L’idea è che l’alfiere in g7 lavori meglio se il cavallo non gli sta davanti.

- «In the Modern, Black delays a decision on the g8 knight and so doesn't need to commit to d6 just yet. They prioritise the fianchetto» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>
- «wouldn’t the bishop be more effective if it wasn’t blocked by the knight?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>

**La parola.** Solida

- «The Modern Defence is a solid, if not offbeat, response to White's 1. d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...g6>

## St. George Defense

**In una frase.** Rispondi a 1. e4 con 1… a6: lasci il centro al Bianco e ti allarghi sul lato di donna, spingendo poi il pedone in b5 e mettendo l’alfiere in b7.

- «Black lets White grab the center like in a "hypermodern" opening, while gaining power on the queenside. Usually, b5 and Bb7 will follow soon (attacking e4 pawn, eventually with help of Nf6).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a6>

**Il Bianco.** Il Bianco di solito comincia a prendersi il centro con 2. d4. Cercare invece di impedire la spinta in b5 con 2. c4 è considerato inferiore.

- «But this last move is considered inferior because of 2...e5, where Black would have a slight advantage (the same goes for 2. a4).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a6>
- «In response to this move, White can either start taking control of the center with 2. d4 or try to prevent the b5 move with 2. c4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a6>

**Il Nero.** Il Nero spinge il pedone in b5 e porta l’alfiere in b7: da lì attacca il pedone e4, più tardi anche con l’aiuto del cavallo in f6.

- «Usually, b5 and Bb7 will follow soon (attacking e4 pawn, eventually with help of Nf6).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a6>

**L’errore tipico.** Se il Bianco gioca 2. Ac4, non spingere subito 2… b5 contro l’alfiere. Il Bianco lo sacrifica con 3. Axf7+ e, quando il re lo ha preso, dà scacco con 4. Dh5+: con la donna arriva a guadagnare una torre.

- «If 2...b5, then 3. Bxf7+ Kxf7 4. Qh5+ and White can manage to win a rook.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a6>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 21,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,7 dalla sua scelta.

## London System, with Be2

**In una frase.** Giochi il tuo solito schema con l’alfiere in f4; ma contro l’alfiere nero in g7 metti l’altro alfiere in e2 e non in d3, dove avrebbe poco da fare.

- «White may prefer to post the king's bishop on e2 rather than d3 in this line, as Black's fianchetto structure means that a bishop on d3 would have limited scope.» — <https://en.wikipedia.org/wiki/London_System>

**Il Bianco.** Il Bianco porta l’alfiere in f4 prima di spingere il pedone in e3: così l’alfiere non resta chiuso dietro i pedoni. Lo schema si può giocare quasi contro ogni risposta del Nero.

- «White develops their dark-squared bishop, so that they may play e3 to support the d4 pawn without leaving the bishop stuck behind the pawn chain.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Bf4>
- «The system can be used against virtually any Black response (although most popular against 1...d5) and thus comprises a smaller body of opening theory than many other openings.» — <https://en.wikipedia.org/wiki/London_System>

**Il Nero.** Il Nero mette l’alfiere in g7 (il fianchetto: l’alfiere sulla diagonale lunga), il pedone in d6 e arrocca. Poi di solito prepara la spinta di un pedone in e5 oppure in c5.

- «King's Indian-type defence: Nf6, g6, Bg7, d6, 0-0. Black will typically aim for either ...e5 (after suitable preparation with Nbd7 and Re8) or ...c5 (in which case the game will resemble a Réti Opening with colours reversed).» — <https://en.wikipedia.org/wiki/London_System>

**La parola.** Solida

- «Although it has a reputation as a solid opening, the London System has been criticized for resulting in repetitive games and a lack of dynamic play.» — <https://en.wikipedia.org/wiki/London_System>
- «the London System has become popular amongst club-level players due to its solid nature, clear plans and lack of aggressive responses by Black» — <https://en.wikipedia.org/wiki/London_System>

## Polish Opening, with d5

**In una frase.** Contro 1. b4 rispondi 1… d5: ti prendi un posto al centro con un pedone che l’alfiere bianco, una volta arrivato in b2, non attacca.

- «1...d5 also makes a claim to the centre, but without exposing the pawn to an attack from the bishop.» — <https://en.wikipedia.org/wiki/Sokolsky_Opening>

**Il Bianco.** Il Bianco continua con il suo piano: con 2. Ab2 mette l’alfiere sulla diagonale lunga, mentre il pedone in b4 gli dà spazio sul lato di donna.

- «After 2.Bb2, one possibility is 2...Qd6, attacking b4 and supporting ...e7–e5.» — <https://en.wikipedia.org/wiki/Sokolsky_Opening>
- «The purpose of this move is to fight for a spatial advantage on the queenside instead of immediately taking control of the centre. White will claim their share of the centre after getting the queen’s bishop fianchettoed» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b4>

**Il Nero.** Il Nero, dopo 2. Ab2, può giocare 2… Dd6: la donna attacca il pedone b4 e sostiene la spinta dell’altro pedone centrale in e5.

- «After 2.Bb2, one possibility is 2...Qd6, attacking b4 and supporting ...e7–e5.» — <https://en.wikipedia.org/wiki/Sokolsky_Opening>

## Latvian Gambit

**In una frase.** Invece di difendere il pedone e5 contrattacchi subito con 2… f5: è aggressivo ma poco sicuro, e rende soprattutto contro chi non lo conosce.

- «The Latvian gambit is an aggressive counterattack. It is utterly unsound but sharp and has some practical chances against unprepared players. Rather than defend the attack on their e5 pawn, Black counterattacks and threatens ...fxe4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

**Il Bianco.** Il Bianco di solito prende il pedone indifeso con 3. Cxe5. Può prendere anche l’altro, quello in f5: in tutti e due i casi il gioco diventa molto teso.

- «3. Nxe5 is the main line. White takes the undefended e-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>
- «White can take either pawn and sharp play ensues.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

**Il Nero.** Il Nero vuole rompere il controllo bianco del centro, anche al prezzo di un pedone e di una diagonale aperta verso il proprio re. Dopo 3. Cxe5 gioca di solito 3… Df6, che attacca il cavallo.

- «Black intends to prise open White's control of the centre, even at the cost of a pawn and the opening of the weakening e8-h5 diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>
- «3...Qf6 is the main move, attacking the knight and adding control to g6» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

**La parola.** Vivace

- «It is an aggressive but objectively dubious opening for Black which often leads to wild and tricky positions.» — <https://en.wikipedia.org/wiki/Latvian_Gambit>

**L’errore tipico.** Dopo 3. Cxe5 non riprendere subito il pedone: 3… fxe4 permette 4. Dh5+ e il Bianco guadagna almeno la qualità (una torre in cambio di un cavallo o di un alfiere). Gioca prima 3… Df6: attacca il cavallo e controlla la casa g6, così quello scacco non fa più paura.

- «they dare not take it yet because of 3...fxe4?? 4. Qh5+! and White wins an exchange or more. 3...Qf6 is the main move, attacking the knight and adding control to g6 (so that 4. Qh5+? g6 gets White nowhere)» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 15,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0.

## Saragossa Opening

**In una frase.** Con 1. c3, una mossa prudente che chiede poco al centro, apri una diagonale alla donna e prepari la spinta del pedone in d4.

- «It opens a diagonal for the queen, but it makes only a timid claim to the center. It prepares to play d4, but White could simply have played that move immediately.» — <https://en.wikipedia.org/wiki/Saragossa_Opening>

**Il Bianco.** Il Bianco prepara il pedone in d4 e spesso arriva a schieramenti solidi con i pedoni in c3, d4 ed e3. Il prezzo: il cavallo non può più uscire in c3, e la mossa non aiuta a portare fuori cavalli e alfieri.

- «This is a rarely played move, as it takes away the knight's developing square c3, doesn't take space in the centre, and doesn't prepare to develop a minor piece.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c3>
- «White may play as in a London system, Torre attack, or Colle system, where White's pawn structure is generally c3, d4, e3» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c3>

**Il Nero.** Il Nero ha diverse buone risposte. Con 1… e5 prende spazio al centro e prepara l’uscita dei pezzi; sono buone anche 1… d5 e 1… Cf6.

- «1...e5 is a natural move where Black takes space in the centre and prepares to develop their pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c3>
- «Black has a number of responses, the most common (and effective) being 1...d5, 1...e5, and 1...Nf6.» — <https://en.wikipedia.org/wiki/Saragossa_Opening>

## Marienbad System

**In una frase.** Giochi 2… b6 per mettere l’alfiere di donna in b7, sulla diagonale lunga (fianchetto): la scelta su quell’alfiere la fai subito.

- «2...b6, the Pseudo-Queens Indian defence, and 2...d6, the Wade-Tartakower defence, make a decision about Black's queenside bishop instead.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «Queen's Indian-type defence: Nf6, b6, Bb7, e6, d6, Be7, Nbd7.» — <https://en.wikipedia.org/wiki/London_System>

**Il Bianco.** Il Bianco sceglie lo schema con 3. g3: prepara anche lui il fianchetto, con l’alfiere in g2.

- «Then, White chooses which line they would like to play, generally from the options 3. c4, 3. g3 (preparing to fianchetto), 3. Bg5 or 3. Bf4, or 3. e3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>

**Il Nero.** Come in tutte le difese indiane, il Nero lascia che il Bianco si prenda il centro e conta di attaccarlo più tardi.

- «They are all to varying degrees hypermodern defences, where Black invites White to establish an imposing presence in the centre with the plan of undermining and ultimately destroying it.» — <https://en.wikipedia.org/wiki/Indian_Defence>

## Gunderam Defense

**In una frase.** Difendi il pedone e5 con la donna, 2… De7. Così però chiudi in casa l’alfiere f8, che resta bloccato dietro di lei.

- «This move attempts to defend Black's e-pawn, but in doing so it shuts the king's bishop in.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Qe7>

**Il Bianco.** Il Bianco ha attaccato il pedone e5 con il cavallo: vuole eliminarlo per poi spingere il proprio pedone in d4 senza rischi. Se gioca con energia, il Nero non riesce a completare del tutto lo schema che ha in mente.

- «White's usual continuation is 2. Nf3, a threat to eliminate the e5 pawn so that they may play d4 securely.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>
- «but with forceful play this option is not entirely possible.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Qe7>

**Il Nero.** Il Nero dovrà muovere ancora la donna oppure fare il fianchetto (l’alfiere in g7, sulla diagonale lunga). Un’altra idea è arroccare lungo (il re al sicuro sul lato di donna), dal lato opposto al Bianco.

- «This blocks in Black's bishop: Black will have to move their queen again or fianchetto it with g6 and Bg7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>
- «One of the ideas behind this awkward queen move is to unbalance the game by castling queenside while White will presumably castle kingside.» — <https://en.wikipedia.org/wiki/Gunderam_Defense>

## Vienna Gambit, with Max Lange Defense

**In una frase.** Prima porti fuori il cavallo in c3, poi offri il pedone f con un gambetto (regali un pedone): vuoi togliere di mezzo il pedone e5 e prenderti il centro.

- «White first brings the queenside knight out to Nc3, then intends to play f4 to divert Black's e-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3/2...Nc6/3._f4>
- «With 2...Nc6 3.f4, White sacrifices a pawn to gain control of the center, with a similar idea to the King's Gambit.» — <https://en.wikipedia.org/wiki/Vienna_Game>

**Il Bianco.** Con 3. f4 il Bianco sacrifica un pedone per comandare al centro. Se il Nero prende, il pedone e5 sparisce: il pedone d bianco ha via libera, e più tardi può arrivare in d5 a cacciare il cavallo c6.

- «With 2...Nc6 3.f4, White sacrifices a pawn to gain control of the center» — <https://en.wikipedia.org/wiki/Vienna_Game>
- «If Black accepts the gambit with 3...exf4, the e5-pawn disappears and White's d-pawn gains a clear path forward. White can later push d5, kicking Black's knight on c6 to an awkward square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3/2...Nc6/3._f4>

**Il Nero.** Il Nero può prendere il pedone con 3… exf4 e poi spingere 4… g5. Da lì il Bianco arriva spesso a sacrificare il cavallo in f3 o l’alfiere in f7, in cambio di un forte attacco al re.

- «The Vienna Gambit 3. f4 exf4 4. Nf3 g5 often leads to White sacrificing a knight on f3 or a bishop on f7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3/2...Nc6>
- «White sacrifices the knight on f3 in return for a powerful attack against the black king.» — <https://en.wikipedia.org/wiki/Vienna_Game>

## Elephant Gambit

**In una frase.** Dopo 2. Cf3 non difendi il pedone e5: con 2… d5 offri un pedone (è un gambetto) per aprire il centro e attaccare. Ma se il Bianco gioca bene, ci rimetti.

- «Black ignores the attack on their e-pawn and tries to gain time and space. Black wants to open the centre and attack, however the gambit is unsound.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>
- «If White plays accurately, Black does not get sufficient compensation for the sacrificed pawn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>

**Il Bianco.** Il Bianco può prendere l’uno o l’altro pedone e resta in vantaggio. La mossa più giocata è 3. exd5; se il Nero avanza con 3… e4, il Bianco risponde 4. De2, che tiene fermo quel pedone.

- «Capturing either pawn, 3. Nxe5 or 3. exd5, is winning for White, but the main move is 3. exd5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>
- «Therefore the only move is 4. Qe2, pinning the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5/3._exd5>

**Il Nero.** Il Nero vuole guadagnare tempo e spazio e conta sulla sorpresa. Dopo 3. exd5 il suo piano è avanzare con 3… e4, che attacca il cavallo, invece di riprendere subito il pedone.

- «Black ignores the attack on their e-pawn and tries to gain time and space.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>
- «it is sometimes used as a surprise opening for Black» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>
- «After 3. exd5, rather than recapturing the pawn immediately and allowing White to develop with tempo (3...Qxd5?! 4. Nc3), Black's plan is 3...e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>
- «3...e4 is the main move. White's knight is hanging» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5/3._exd5>

**La parola.** Vivace

- «the resulting positions can be sharp and it is sometimes used as a surprise opening for Black» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...d5>

## Blackmar-Diemer Gambit Accepted

**In una frase.** Prendi il pedone che il Bianco regala al centro e te lo tieni: in cambio il Bianco porta fuori i pezzi in fretta e attacca, quindi devi difenderti con cura.

- «Black must be careful if they choose to take the pawn as there are many traps in this opening.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._e4>
- «White aims to achieve rapid development and active posting of their pieces in order to rapidly build up an attack at the cost of the gambit pawn.» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>

**Il Bianco.** Il Bianco dà un pedone per portare fuori i pezzi in fretta, usare la colonna f (dove non ha più il suo pedone) e costruire presto un attacco. Dopo 4… exf3 riprende di solito con 5. Cxf3.

- «White obtains a tempo and a half-open f-file in return for a pawn» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «After 1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 exf3 5.Nxf3, Black has five main options» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>

**Il Nero.** Il Nero vuole difendersi bene e far valere il pedone in più verso la fine della partita. Una difesa solida è 5… c6: controlla la casa d5 e prepara l’uscita dei pezzi, facendo attenzione ai tranelli.

- «many consider that Black has good chances of defending successfully and converting the extra pawn in the endgame» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «Il Nero dopo aver accettato il sacrificio, muove il pedone in c6, consolidando il controllo sulla casa d5» — <https://it.wikipedia.org/wiki/Gambetto_Blackmar-Diemer>
- «Con la mossa c6, il Nero prepara una solida struttura difensiva» — <https://it.wikipedia.org/wiki/Gambetto_Blackmar-Diemer>

**La parola.** Vivace

- «This gambit is considered an aggressive opening» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>

**L’errore tipico.** Dopo 5… c6, 6. Ac4 e 6… Ag4 il Bianco gioca 7. Ce5 e lascia la donna in presa. Non prenderla: a 7… Axd1 segue 8. Axf7#, scacco matto. L’alfiere dà scacco protetto dal cavallo, che toglie al re anche la casa d7.

- «In questo caso il Nero deve fare attenzione, perché il Bianco può tendere una trappola con la sequenza» — <https://it.wikipedia.org/wiki/Gambetto_Blackmar-Diemer>
- «e se il Nero non è attento e viene allettato dalla presa della Donna, si prende matto all'istante» — <https://it.wikipedia.org/wiki/Gambetto_Blackmar-Diemer>
- «7...Axd1 8.Axf7#» — <https://it.wikipedia.org/wiki/Gambetto_Blackmar-Diemer>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 31,6 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Blackmar-Diemer Gambit

**In una frase.** Offri un pedone con 2. e4, un gambetto (regali un pedone per fare più in fretta): in cambio vuoi pezzi fuori subito e linee aperte per attaccare.

- «White offers their e4 pawn in exchange for quick development and open lines.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._e4>

**Il Bianco.** Dopo 2… dxe4 il Bianco gioca 3. Cc3, che preme sul pedone in e4, e poi spinge il pedone f di una casa. Guadagna tempo e una colonna f mezza aperta: vuole un attacco rapido.

- «White intends to follow up with f3, usually on the fourth move. White obtains a tempo and a half-open f-file in return for a pawn» — <https://en.wikipedia.org/wiki/Blackmar–Diemer_Gambit>
- «The best move for White would be Nc3, putting pressure on the e4-pawn and preparing the move f3» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._e4/2...dxe4>
- «White aims to achieve rapid development and active posting of their pieces in order to rapidly build up an attack at the cost of the gambit pawn» — <https://en.wikipedia.org/wiki/Blackmar–Diemer_Gambit>

**Il Nero.** Il Nero può prendere il pedone e difendersi: molti pensano che abbia buone possibilità di resistere e far valere il pedone in più a fine partita. Deve però stare attento: le trappole sono molte e un’imprecisione si paga subito.

- «many consider that Black has good chances of defending successfully and converting the extra pawn in the endgame» — <https://en.wikipedia.org/wiki/Blackmar–Diemer_Gambit>
- «Black must be careful if they choose to take the pawn as there are many traps in this opening.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._e4>
- «"inaccuracies can be swiftly punished"» — <https://en.wikipedia.org/wiki/Blackmar–Diemer_Gambit>

**La parola.** Vivace

- «This gambit is considered an aggressive opening» — <https://en.wikipedia.org/wiki/Blackmar–Diemer_Gambit>

**L’errore tipico.** Nella linea con 4. Ag5, dopo 4… Af5 e 5. De2 il pedone in d4 sembra regalato. Prenderlo con 5… Dxd4 è un errore: 6. Db5+ dà scacco e attacca insieme l’alfiere in f5 e il pedone b. Il Nero non può salvare tutto.

- «4.Bg5 is an older idea played in 1889 by Ignatz von Popiel. The most common reply is 4...Bf5, adding a defender to the pawn. A common trap occurs after 5.Qe2 Qxd4? 6.Qb5+, forking Black's bishop, king, and b-pawn.» — <https://en.wikipedia.org/wiki/Blackmar–Diemer_Gambit>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 35,5 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Danish Gambit

**In una frase.** Con 3. c3 regali uno o due pedoni (è un gambetto) per portare fuori i pezzi molto in fretta e attaccare.

- «White will sacrifice one or two pawns for the sake of rapid development and the attack.» — <https://en.wikipedia.org/wiki/Danish_Gambit>

**Il Bianco.** Mentre il Nero è occupato a prendere pedoni, il Bianco mette in gioco i pezzi. Dopo 4. Ac4 e 5. Axb2 ha due pedoni in meno, ma i suoi due alfieri puntano verso il lato di re del Nero.

- «White hopes to use the tempi to get their pieces developed, while Black busy capturing pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>
- «4...cxb2 5. Bxb2, White is down two pawns but in compensation has two pieces developed and centre control.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>
- «Accepting the pawn allows White's two bishops to rake the Black kingside after 4...cxb2 5.Bxb2.» — <https://en.wikipedia.org/wiki/Danish_Gambit>

**Il Nero.** Il Nero, con attenzione, può prendere uno o tutti e due i pedoni. Oppure rifiuta il regalo: con 3… d5 lascia che il Bianco riprenda il pedone, ma non gli concede pezzi così attivi.

- «However, with care, Black can accept one or both pawns safely, or simply decline the gambit altogether with good chances.» — <https://en.wikipedia.org/wiki/Danish_Gambit>
- «Therefore it is more common for Black to decline the gambit at this stage, with 3...d5, the Sörensen defence. In lieu of giving White piece activity, Black allows White to recover the pawn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>

**La parola.** Vivace

- «This is an aggressive gambit which, if accepted, leads to a tactical game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>

## Grob Opening

**In una frase.** Apri spingendo il pedone g di due case, 1. g4. È considerata una delle prime mosse peggiori, ma può sorprendere chi non la conosce.

- «Grob's Attack is generally considered to be one of the worst starting moves, and is possibly the single worst starting move, for White. However, if White knows enough theory and Black is caught by surprise, this opening can be playable even at relatively high levels.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g4>

**Il Bianco.** Il Bianco fa il fianchetto (l’alfiere in g2, sulla diagonale lunga) e vuole che l’alfiere la domini. Per questo tiene il centro libero dai pedoni e spesso spinge presto il pedone c in c4.

- «A key element of the Grob is deploying the king's bishop on g2 and having it rule the diagonal. In order to further this goal, White must keep the center clear of pawns. This leads to frequent "tearing at the center" with c4 often being White's third move.» — <https://en.wikipedia.org/wiki/Grob's_Attack>

**Il Nero.** Il Nero di solito risponde 1… d5: prende spazio al centro e minaccia il pedone g4. Può occupare il centro e continuare ad attaccare quel pedone.

- «Black responds by taking up central space as well as threatening capture on g4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g4/1...d5>
- «Also, Black can occupy and take control of the centre, and continually threaten the pawn, gaining initiative.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g4>

## Latvian Gambit Accepted

**In una frase.** Il Nero lascia indifeso il pedone e5 per contrattaccare con 2… f5: tu lo prendi con il cavallo, 3. Cxe5, e minacci subito uno scacco di donna in h5.

- «Rather than defend the attack on their e5 pawn, Black counterattacks and threatens ...fxe4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>
- «3. Nxe5 is the main line. White takes the undefended e-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>
- «White is threatening the fearsome Qh5+, which, supported by the knight on e5, can't be successfully defended by ...g6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5/3._Nxe5>

**Il Bianco.** Dopo 3. Cxe5 il Bianco minaccia lo scacco di donna in h5: con il cavallo in e5 il Nero non si salva spingendo il pedone g. Poi il Bianco sceglie tra 4. d4 e 4. Cc4.

- «White is threatening the fearsome Qh5+, which, supported by the knight on e5, can't be successfully defended by ...g6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5/3._Nxe5>
- «then White has a choice of 4. d4 or 4. Nc4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

**Il Nero.** Il Nero vuole scardinare il centro bianco anche a costo di un pedone. Risponde di solito con 3… Df6: la donna attacca il cavallo e sorveglia la casa g6, così lo scacco in h5 non serve più a nulla.

- «Black intends to prise open White's control of the centre, even at the cost of a pawn and the opening of the weakening e8-h5 diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>
- «3...Qf6 is the main move, attacking the knight and adding control to g6 (so that 4. Qh5+? g6 gets White nowhere)» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

**La parola.** Vivace

- «It is an aggressive but objectively dubious opening for Black which often leads to wild and tricky positions.» — <https://en.wikipedia.org/wiki/Latvian_Gambit>
- «It is utterly unsound but sharp and has some practical chances against unprepared players.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

**L’errore tipico.** Dopo 3. Cxe5 il Nero non può ancora prendere il pedone e4. Se gioca 3… fxe4 arriva 4. Dh5+: dopo 4… g6 il cavallo prende, 5. Cxg6, e dopo 5… hxg6 la donna cattura la torre con 6. Dxh8. La mossa giusta è 3… Df6.

- «3...fxe4?? ignores the threat and gives up the exchange after 4. Qh5+ g6 5. Nxg6 hxg6 6. Qxh8» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5/3._Nxe5>
- «they dare not take it yet because of 3...fxe4?? 4. Qh5+! and White wins an exchange or more. 3...Qf6 is the main move» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...f5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 15,9 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 1,3 dalla sua scelta; la mossa giusta ne perde 0.

## Clemenz Opening

**In una frase.** Apri con 1. h3: è una mossa d’attesa, che non porta fuori nessun pezzo e non controlla il centro. In pratica rinunci al vantaggio di muovere per primo.

- «This is an uncommon, passive opening move which achieves nothing in terms of development or control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h3>
- «At best 1. h3 is a waiting move that forgoes White's first turn advantage, but otherwise is not a serious error.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h3>

**Il Bianco.** Il Bianco aspetta e poi gioca un’apertura normale, come se avesse il Nero. Per esempio dopo 1… e5 può spingere 2. e4: il pedone in h3 controlla la casa g4 e la toglie all’alfiere nero.

- «after 1...e5 2. e4 it is as if White is playing the Black side of the open game, where the addition of h3 controls g4 and prevents ...Bg4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h3>

**Il Nero.** Il Nero risponde di solito 1… d5 oppure 1… e5 e si prende lo spazio al centro che il Bianco non ha chiesto.

- «Black has a number of playable responses, the most common being 1...d5 and 1...e5, which stake out a claim for central space.» — <https://en.wikipedia.org/wiki/Clemenz_Opening>
- «1.h3 is a time-wasting move, as it makes no claim on the central squares, nor does it aid development.» — <https://en.wikipedia.org/wiki/Clemenz_Opening>

## Rapport-Jobava System, with e6

**In una frase.** Unisci l’alfiere in f4 al cavallo in c3, invece che in d2 come nel Sistema di Londra abituale: così nascono minacce contro la casa c7 del Nero.

- «It combines Bf4 with Nc3 (this knight would usually be developed to d2 in the standard London System), creating potential threats against Black's c7.» — <https://en.wikipedia.org/wiki/London_System>

**Il Bianco.** Il Bianco spesso porta il cavallo in b5, alla quarta o alla quinta mossa, per minacciare una forchetta in c7 (il cavallo attaccherebbe due pezzi insieme). È una buona arma a sorpresa.

- «This opening serves as a good surprise weapon against unprepared opponents, and in the worst case, equalizes. White often plans to threaten a knight fork on the c7 square after Nb5, usually played on the fourth or fifth move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bf4>

**Il Nero.** Con il pedone in e6 il Nero sceglie una mossa naturale, per portare fuori i pezzi. Le altre risposte frequenti: attaccare subito il centro con il pedone c, oppure il pedone in a6, che toglie al cavallo la casa b5.

- «Black typically challenges the center immediately with 3...c5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bf4>
- «Alternatively, Black often plays the 3...a6 Anti-Jobava to control the b5 square or the natural 3...e6 development move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3/2...Nf6/3._Bf4>
- «Black can also reasonably play 2...e6 (which likely leads to the aforementioned lines)» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nc3>

## Vulture Defense

**In una frase.** Porti subito il cavallo al centro con 3… Ce4, per spostarlo poi in d6 e spingere il pedone f.

- «Black centralises their knight. One of Black plans is control of e4: rerouting their knight to d6 so that they can play ...f5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...Ne4>

**Il Bianco.** Il Bianco di solito risponde con 4. Dc2. Allo scacco della donna nera in a5 para con un cavallo e, con buone mosse, resta con un vantaggio comodo.

- «4. Qc2 is the main continuation, then 4...Qa5+. Either knight move can block the check:» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...Ne4>
- «Usually these lines give White a comfortable advantage.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...Ne4>

**Il Nero.** Il Nero mette il cavallo al centro e vuole il controllo della casa e4. Per questo lo porta in d6 e poi spinge il pedone f di due case. Spesso dà prima scacco con la donna in a5.

- «One of Black plans is control of e4: rerouting their knight to d6 so that they can play ...f5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...Ne4>
- «4. Qc2 is the main continuation, then 4...Qa5+.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...Ne4>

## Englund Gambit

**In una frase.** Rispondi a 1. d4 offrendo un pedone con 1… e5 (è un gambetto): vuoi un gioco aperto e pieno di tranelli, ma l’apertura è considerata debole.

- «Black's idea is to avoid the traditional closed queen's pawn games and create an open game with tactical chances, but at the cost of a pawn. The gambit is considered weak» — <https://en.wikipedia.org/wiki/Englund_Gambit>

**Il Bianco.** Il Bianco prende il pedone con 2. dxe5 e sfida il Nero a dimostrare che ne valeva la pena. Se gioca con attenzione, le insidie del Nero non fanno danni.

- «2. dxe5 to accept the gambit capitalises on Black's dubious move. White challenges Black to find compensation.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>
- «if White plays carefully this is toothless.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>

**Il Nero.** Il Nero attacca il pedone e5 con 2… Cc6 e 3… De7 per riprenderlo. Poi cerca lo scacco di donna in b4 e la presa in b2, sperando in un errore del Bianco.

- «After the continuation 2...Nc6 3.Nf3, Black may round up the e5-pawn with 3...Qe7» — <https://en.wikipedia.org/wiki/Englund_Gambit>
- «Black invites White to blunder with the manoeuvre ...Qb4+ &...Qxb2» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>

**La parola.** Vivace

- «Black wants an open, tactical game with sharp traps and practical chances.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>

**L’errore tipico.** Dopo 5… Dxb2 il Bianco non deve attaccare la donna con 6. Ac3: il Nero risponde 6… Ab4 e vince. Per esempio 7. Dd2, 7… Axc3, 8. Dxc3 e 8… Dc1#, scacco matto. La mossa giusta è 6. Cc3.

- «White must avoid the notorious trap 6.Bc3?? Bb4!, which wins for Black after 7.Bxb4 Nxb4 or 7.Qd2 Bxc3 8.Qxc3 Qc1#.» — <https://en.wikipedia.org/wiki/Englund_Gambit>
- «5...Qxb2 6.Nc3!» — <https://en.wikipedia.org/wiki/Englund_Gambit>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 59,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,2 dalla sua scelta; la mossa giusta ne perde 0.

## Paleface Attack

**In una frase.** Dopo 1… Cf6 spingi il pedone f in f3 per preparare 3. e4. In cambio indebolisci il lato del tuo re e togli al cavallo la sua casa naturale, f3.

- «White's pawn on f3 prepares to play 3. e4. However, this breaks the principle of not pushing one's f-pawn early in the opening. It weakens White's kingside and takes away the natural development square of the king's knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._f3>

**Il Bianco.** Il Bianco prepara la spinta del pedone in e4. Di solito l’idea è entrare in un gambetto (regali un pedone per portare fuori i pezzi più in fretta) che nasce anche da un altro ordine di mosse.

- «This is usually played with the idea of transposing into the Blackmar-Diemer gambit.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._f3>
- «White transposes into the Blackmar-Diemer gambit, a line otherwise seen after 1. d4 d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._f3>

**Il Nero.** Il Nero di solito risponde 2… d5, per controllare meglio la casa e4.

- «This move usually compels Black to play 2...d5 in order to increase Black's control of e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._f3>

## Danish Gambit Declined

**In una frase.** Il Bianco ti offre dei pedoni per portare fuori i pezzi in fretta: tu non li prendi, colpisci al centro con 3… d5 e gli lasci riprendere il suo.

- «White hopes to use the tempi to get their pieces developed, while Black busy capturing pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>
- «Therefore it is more common for Black to decline the gambit at this stage, with 3...d5, the Sörensen defence. In lieu of giving White piece activity, Black allows White to recover the pawn, 4. exd5 Qxd5 5. cxd4,» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>

**Il Bianco.** Il Bianco prende quasi sempre, 4. exd5, e dopo la ripresa della donna recupera il pedone con 5. cxd4. I pedoni tornano pari, ma i suoi pezzi non hanno il gioco vivace che cercava.

- «From this position, White almost always plays 4. exd5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3/3...d5>
- «In lieu of giving White piece activity, Black allows White to recover the pawn, 4. exd5 Qxd5 5. cxd4,» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>

**Il Nero.** Il Nero evita le linee in cui mangia i pedoni e subisce i pezzi bianchi, pericolose da affrontare. Dopo 4. exd5 riprende tranquillo con 4… Dxd5: lì la donna non può essere attaccata subito.

- «the lines are nevertheless dangerous to face because of White's piece activity» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>
- «Black can safely respond with ...Qxd5, as White cannot immediately attack the Queen.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3/3...d5>

## Portuguese Opening

**In una frase.** Porti l’alfiere in b5 già alla seconda mossa, con 2. Ab5, senza giocare prima il cavallo in f3: così il pedone f resta libero di avanzare.

- «In contrast to the Ruy Lopez (1.e4 e5 2.Nf3 Nc6 3.Bb5), by delaying Nf3, White leaves the f-pawn free to move and retains the possibility of playing f2–f4.» — <https://en.wikipedia.org/wiki/Portuguese_Opening>

**Il Bianco.** Il Bianco tiene libero il pedone f per poterlo spingere in f4. In cambio non preme sul pedone e5, e in b5 l’alfiere fa poco finché in c6 non c’è un cavallo nero.

- «by delaying Nf3, White leaves the f-pawn free to move and retains the possibility of playing f2–f4. The trade-off is that White's lack of pressure on e5 leaves Black with a freer hand.» — <https://en.wikipedia.org/wiki/Portuguese_Opening>
- «The bishop is ineffective on the b5 square when there is no black knight on c6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bb5>

**Il Nero.** Il Nero ha le mani più libere. Può attaccare subito l’alfiere con 2… c6, la risposta più popolare, oppure portare fuori il cavallo con 2… Cf6 e proseguire normalmente.

- «The trade-off is that White's lack of pressure on e5 leaves Black with a freer hand.» — <https://en.wikipedia.org/wiki/Portuguese_Opening>
- «a more popular try is to kick White's bishop with 2...c6» — <https://en.wikipedia.org/wiki/Portuguese_Opening>
- «It can be easily attacked by Black's c-pawn with 2...c6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bb5>
- «On move 2, Black can also play Nf6, develop normally, and exploit the bishop on b5 later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bb5>

## Danish Gambit Accepted

**In una frase.** Prendi i pedoni che il Bianco regala: hai materiale in più, mentre il Bianco porta fuori i pezzi in fretta e attacca. Con attenzione si possono prendere senza pericolo.

- «White will sacrifice one or two pawns for the sake of rapid development and the attack. However, with care, Black can accept one or both pawns safely, or simply decline the gambit altogether with good chances.» — <https://en.wikipedia.org/wiki/Danish_Gambit>

**Il Bianco.** Il Bianco può riprendere subito con 4. Cxc3, oppure offrire un secondo pedone con 4. Ac4. Dopo 4… cxb2 e 5. Axb2 ha due pedoni in meno, ma i suoi due alfieri puntano sul lato di re del Nero.

- «White can instead offer a second pawn with 4.Bc4.» — <https://en.wikipedia.org/wiki/Danish_Gambit>
- «Accepting the pawn allows White's two bishops to rake the Black kingside after 4...cxb2 5.Bxb2.» — <https://en.wikipedia.org/wiki/Danish_Gambit>
- «After 4. Nxc3, Black is up a pawn, but in exchange White has a piece developed and is the only one with a pawn in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>

**Il Nero.** Il Nero ha una difesa affidabile: restituire uno dei due pedoni con 5… d5, per guadagnare il tempo di portare fuori i suoi pezzi.

- «Carl Schlechter recommended one of the most reliable defenses for Black: by returning one of the pawns with 5...d5, Black gains time to complete development.» — <https://en.wikipedia.org/wiki/Danish_Gambit>

**La parola.** Vivace

- «This is an aggressive gambit which, if accepted, leads to a tactical game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._d4/2...exd4/3._c3>

**L’errore tipico.** Dopo 5… d5 e 6. Axd5, se il Bianco gioca 7. Cc3 e i cavalli si cambiano in d5, non scacciare il cavallo con 8… c6: arriva 9. Cf6+. Il cavallo dà scacco e, spostandosi, apre la strada alla donna bianca verso quella nera: la donna è persa. Gioca 8… Cd7.

- «this line gives insufficient compensation after 7...Nxd5 8.Nxd5 Nbd7 (8...c6?? 9.Nf6+) 9.Nf3 c6» — <https://en.wikipedia.org/wiki/Danish_Gambit>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 19,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta; la mossa giusta ne perde 0.

## Kádas Opening

**In una frase.** Apri con 1. h4, una mossa rara sul bordo che non porta fuori pezzi e non lotta per il centro: serve soprattutto a spiazzare l’avversario.

- «It does little for development, does not fight for control of the center, and weakens White's kingside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h4>
- «However, it could be used to throw off the opponent.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h4>

**Il Bianco.** Il Bianco libera la torre, che però di solito non esce da h3. Paga un prezzo: il lato del re è più debole e l’arrocco corto (il re al sicuro da quella parte) diventa meno invitante.

- «It frees the rook, but the rook normally does not go to h3. It could be said that White has made their position worse, as castling kingside is now less attractive.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h4>
- «In addition, 1.h4 weakens White's kingside.» — <https://en.wikipedia.org/wiki/Desprez_Opening>

**Il Nero.** Il Nero di solito si prende il centro con 1… d5 oppure con 1… e5. Meglio evitare 1… g6: il Bianco spinge 2. h5 e attacca i pedoni neri sul lato del re.

- «Black usually responds by grabbing the center with 1...d5 or 1...e5.» — <https://en.wikipedia.org/wiki/Desprez_Opening>
- «The response 1...g6, intending to fianchetto Black's bishop on g7, is rare, because White can undermine Black's pawn structure with 2.h5» — <https://en.wikipedia.org/wiki/Desprez_Opening>
- «White can play 2. h5 to attack Black's kingside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h4>

**L’errore tipico.** Dopo 1… d5 non portare fuori la torre con 2. Th3: il pedone nero, avanzando, ha aperto la strada all’alfiere in c8, che prende la torre con 2… Axh3. È lo sbaglio tipico di chi comincia.

- «1...d5, staking a claim to the centre and simultaneously making 2. Rh3?? impossible.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h4>
- «Beginner's Mistake – 1.h4 d5 2.Rh3» — <https://en.wikipedia.org/wiki/Desprez_Opening>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 24 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,5 dalla sua scelta.

## Australian Defense

**In una frase.** Rispondi a 1. d4 con il cavallo sul bordo, in a6: tieni libera la casa c6 per il pedone, e più tardi il cavallo passa da a6 a c7.

- «it keeps the c6 square available so that 2. e4 can be met with 2...c6, transposing into the De Bruycker sideline of the Caro-Kann. In this variation the knight routes from a6 to c7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Na6>

**Il Bianco.** Il Bianco può giocare 2. c4: così il Nero, anche se spinge il pedone in c6, non arriva più alla Difesa Caro-Kann che cercava.

- «Although, after 2. c4 c6, Black can't exactly play a Caro-Kann» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Na6>

**Il Nero.** Il Nero sa che un cavallo sul bordo lavora poco: non è un buon modo di portare fuori un pezzo. Dopo 2. e4 risponde 2… c6 ed entra in una variante secondaria della Caro-Kann.

- «This is not a good developing move, as knights are not so effective on the rim of the board» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Na6>
- «2. e4 can be met with 2...c6, transposing into the De Bruycker sideline of the Caro-Kann.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Na6>

## Borg Defense

**In una frase.** Rispondi a 1. e4 con 1… g5. È una mossa rara e considerata inferiore, perché indebolisce molto il lato del tuo re.

- «A rare defence that Michael Basman employed in the 1980 British Championship. Although this move is generally considered inferior and weakens the kingside severely, according to Modern Chess Openings, Black is only somewhat worse.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g5>

**Il Bianco.** Il Bianco può usare il pedone g5 come bersaglio: più avanti lo attacca spingendo il proprio pedone h in h4.

- «The g5-pawn can serve as a hook for White (h4) later on.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Il Nero.** Il Nero si ritrova con un lato di re molto più debole. Eppure la sua posizione è considerata soltanto un po’ peggiore di quella del Bianco.

- «Although this move is generally considered inferior and weakens the kingside severely, according to Modern Chess Openings, Black is only somewhat worse.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g5>

## Colle System

**In una frase.** Costruisci sempre lo stesso schema: pedoni in d4, e3 e c3, cavallo in f3 e alfiere in d3. Poi, al momento giusto, spingi il pedone in e4.

- «White's center pawns are developed to d4 and e3, the king's knight is developed to f3, the king's bishop is developed to d3, and the queen bishop's pawn (c-pawn) is developed to c3.» — <https://en.wikipedia.org/wiki/Colle_System>
- «A major theme of the Colle System is the ambition to play a well-timed e4, where the square is defended by the bishop on d3, the knight on d2 (following Nbd2), and possibly the rook on e1 (following 0-0 and Re1).» — <https://en.wikipedia.org/wiki/Colle_System>

**Il Bianco.** Il Bianco porta fuori i pezzi con calma, mette l’altro cavallo in d2 e arrocca (porta il re al sicuro) dal lato corto. Così la spinta in e4 è sostenuta dall’alfiere, dal cavallo e magari dalla torre.

- «Common continuations include development of the queen's knight to d2 (Nbd2) and kingside castling (0-0).» — <https://en.wikipedia.org/wiki/Colle_System>
- «A major theme of the Colle System is the ambition to play a well-timed e4, where the square is defended by the bishop on d3, the knight on d2 (following Nbd2), and possibly the rook on e1 (following 0-0 and Re1).» — <https://en.wikipedia.org/wiki/Colle_System>

**Il Nero.** Le prossime mosse del Bianco si indovinano, quindi il Nero sceglie il suo schema in libertà. Una risposta è portare subito l’alfiere in f5: il Nero lo cambierà con quello bianco in d3.

- «Since White's next few moves are fairly predictable, Black can choose their own set-up quite freely.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nf3/2...Nf6/3._e3>
- «3...Bf5 is the anti-Colle. White can't continue with their system since Black will simply trade light-squared bishops.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Nf3/2...Nf6/3._e3>

**La parola.** Solida

- «While acknowledging the system's "innocuous" reputation and its "slow and solid" plan of development» — <https://en.wikipedia.org/wiki/Colle_System>
- «said it offered "solid development", combinations, and a decent endgame» — <https://en.wikipedia.org/wiki/Colle_System>

## Amar Opening

**In una frase.** Apri con 1. Ch3: porti il cavallo sul bordo della scacchiera, dove non controlla le case del centro. Non è una mossa sbagliata, ma non migliora la tua posizione.

- «Like the Durkin Opening, White develops a knight to the edge of the board, where it does not control central squares.» — <https://en.wikipedia.org/wiki/Amar_Opening>
- «Jokes aside, this move isn’t actually bad, it just does not improve White's position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nh3>

**Il Bianco.** Il Bianco, dopo 1… d5, gioca di solito 2. g3: così evita che una presa in h3 gli rovini i pedoni davanti al re.

- «Black's most common reply is 1...d5 which threatens 2...Bxh3, ruining White's kingside pawn structure through doubled pawns. White usually plays 2.g3 to prevent this, when Black can continue to occupy the center with 2...e5.» — <https://en.wikipedia.org/wiki/Amar_Opening>

**Il Nero.** Il Nero risponde di solito 1… d5: minaccia di prendere il cavallo con l’alfiere e di lasciare al Bianco due pedoni sulla stessa colonna (pedoni doppiati). Poi occupa il centro con 2… e5.

- «Black's most common reply is 1...d5 which threatens 2...Bxh3, ruining White's kingside pawn structure through doubled pawns. White usually plays 2.g3 to prevent this, when Black can continue to occupy the center with 2...e5.» — <https://en.wikipedia.org/wiki/Amar_Opening>

## Ware Opening

**In una frase.** Apri con 1. a4, una mossa insolita: non aiuta a portare fuori i pezzi e non prende posto al centro. È quasi come saltare il primo turno.

- «1. a4?! is an unorthodox opening. It does not help White to develop their pieces or stake a claim to the centre. It is almost like White has passed their first turn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a4>

**Il Bianco.** L’idea è far entrare in gioco la torre a1. Ma portarla fuori così presto è troppo lento e lascia al Nero il tempo di far uscire i suoi pezzi: le torri si fanno valere più tardi, quando le colonne si aprono.

- «The Ware Opening attacks the b5-square and prepares to bring the a1-rook into the game.» — <https://en.wikipedia.org/wiki/Ware_Opening>
- «rook lifting (a4, Ra3, Rd3 etc) is too slow and gives Black plenty of time to develop all their minor pieces. Rooks come alive later in the game, when files begin to open.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a4>

**Il Nero.** Il Nero può scegliere quale pedone mettere al centro. Di solito gioca 1… e5: prende spazio e apre la diagonale al suo alfiere, che così tiene d’occhio la casa a3.

- «After 1. a4, Black gets to decide which pawn to put in the centre. 1...e5 is the main line (as much as there is a "main line"), taking space and opening the a3-f8 diagonal for Black's bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a4>
- «if Black plays 1...e5, the f8-bishop prevents the development of the white rook for the moment» — <https://en.wikipedia.org/wiki/Ware_Opening>

**L’errore tipico.** Dopo 1… e5 non far uscire subito la torre: 2. Ta3 la regala, perché l’alfiere nero la prende con 2… Axa3. Meglio una mossa normale come 2. e4, che non lascia il Bianco troppo indietro.

- «As long as White responds with something like 2. e4 then they do not fall too far behind and the game is even. A classic beginner blunder (called sometimes the meadow hay trap) marries the plan of an early rook lift with a lack of board vision: 2. Ra3?? Bxa3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a4>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 25,5 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 1,5 dalla sua scelta; la mossa giusta ne perde 0,6.

## Lasker Simul Special

**In una frase.** Rispondi a 1. g3 spingendo subito il pedone h di due case: vuoi portarlo fino in h4 e aprire la colonna h.

- «Black wants to advance the pawn to h4 to open the h-file.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3/1...h5>

**Il Bianco.** Con 1. g3 il Bianco prepara il fianchetto (l’alfiere in g2, sulla diagonale lunga), da dove l’alfiere preme sul centro. Contro questa risposta bizzarra ottiene solo un piccolo vantaggio.

- «This move doesn't immediately influence the center, but White prepares to fianchetto the Bishop to g2, which does.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «even responses such as the bizarre 1… h5?! (known as the Lasker Simul Special) have been tried before, surprisingly only giving White a slight edge.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>

**Il Nero.** Il Nero vuole avanzare il pedone fino a h4 per aprire la colonna h. È una mossa strana, ma è già stata provata.

- «This is an interesting move. Black wants to advance the pawn to h4 to open the h-file.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3/1...h5>
- «have been tried before» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>

## Carr Defense

**In una frase.** Rispondi a 1. e4 con 1… h6. È considerata una risposta molto debole: non apre la strada a nessun pezzo e ti fa perdere un tempo (una mossa).

- «this defence is considered a very weak response to the King's Pawn Opening, as not only does it not open any lines for development and allows White quick and easy development, it additionally weakens Black's king position slightly and is a time wasting move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h6>

**Il Bianco.** Il Bianco può sviluppare (portare fuori) i pezzi in fretta e senza fatica. Dopo 2. d4 la partita passa di solito in un’altra difesa rara, perché il Nero spinge il pedone g in g5.

- «allows White quick and easy development» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h6>
- «the Carr defence, is another time-wasting move, but it usually transposes into the Borg defence anyway after 2. d4 g5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Il Nero.** Il Nero spesso continua con il pedone in g5, l’alfiere in g7 e il pedone in d6. Di solito arrocca lungo (mette il re al sicuro sul lato di donna).

- «Black often follows up with g5, Bg7, d6, and Bg4 or Bf5. Generally, Black castles queenside in the Carr Defence.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h6>

## Blackmar-Diemer Gambit Declined

**In una frase.** Il Bianco regala un pedone per attaccare in fretta. Tu hai già preso in e4, ma non prendi subito anche in f3: così eviti le complicazioni che ne nascono.

- «White aims to achieve rapid development and active posting of their pieces in order to rapidly build up an attack at the cost of the gambit pawn» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «The push with 4...e3 is often used by strong players to avoid the complications arising from 4...exf3 5.Nxf3» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>

**Il Bianco.** Il Bianco dà un pedone per sviluppare (portare fuori i pezzi) in fretta e costruire un attacco. Se il Nero lo restituisce con 4… e3 lui non rallenta, e cerca di mettere un cavallo in f4.

- «White aims to achieve rapid development and active posting of their pieces in order to rapidly build up an attack at the cost of the gambit pawn» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «returning the pawn in this way does not significantly slow down White's initiative, and thus Black struggles to fully equalize in this line. In most lines White must seek to place a knight on f4 (taking the sting out of ...Nd5) in order to secure an advantage.» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>

**Il Nero.** Il Nero può restituire il pedone con 4… e3, ma è una delle sue scelte più deboli: fatica a pareggiare. Oppure porta fuori l’alfiere con 4… Af5, o gioca 4… c6, la via che molti consigliano.

- «it is one of Black's weaker options against the Blackmar–Diemer as returning the pawn in this way does not significantly slow down White's initiative, and thus Black struggles to fully equalize in this line» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «Vienna Defence: 4...Bf5» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «Many sources recommend the O'Kelly Defence as a means of transposing to the Ziegler Defence while cutting out White's 6.Bd3 possibility» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>
- «Most modern authors recommend this as Black's antidote to the BDG, sometimes via O'Kelly's move order 4...c6.» — <https://en.wikipedia.org/wiki/Blackmar%E2%80%93Diemer_Gambit>

## Montevideo Defense

**In una frase.** Esci con il cavallo in c6 e, quando il pedone bianco lo attacca, lo riporti a casa: vuoi invogliare il Bianco a spingersi troppo avanti al centro.

- «Part of the idea is, like a reflection of the Alekhine defence, 1. e4 Nf6, to encourage White to overextend in the centre before counter-attacking.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>
- «Montevideo Defense – 1.d4 Nc6 2.d5 Nb8» — <https://en.wikipedia.org/wiki/List_of_chess_openings_named_after_places>

**Il Bianco.** Con 2. d5 il Bianco attacca il cavallo e lo scaccia. Se invece non spinge il pedone, la partita passa di solito a posizioni note da altre aperture.

- «White attacks the knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6/2._d5>
- «Original positions can arise if White plays d5, kicking the knight, either immediately, 2. d5, or after a sequence like 2. c4 e5 3. d5. Otherwise the often game transposes into positions more commonly reached by other move orders.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>

**Il Nero.** Con 2… Cb8 il Nero riporta il cavallo alla casa di partenza: i suoi pezzi sono di nuovo tutti al loro posto, mentre il pedone bianco è avanzato. La ritirata più giocata, però, è quella in e5.

- «While 2...Ne5 is the most common reply, 2...Nb8 is slightly preferred by Stockfish on depth 55, even though it puts Black back into starting position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6/2._d5>

## Sodium Attack

**In una frase.** Apri con 1. Ca3: il cavallo va sul bordo della scacchiera, dove conta poco e non controlla il centro. In pratica passi la mano al Nero.

- «White develops their knight to the edge of the board, where it has little influence on the board. This is a poor move that does little to develop White's position, at best passing the turn for Black to decide how to play.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Na3>

**Il Bianco.** Il Bianco dovrà muovere di nuovo quel cavallo, verso c2 o c4, perché lavori al centro. Spesso prosegue spingendo il pedone in c4; dopo 1… e5 può giocare 2. Cc4 e premere sul pedone e5.

- «On a3, the knight does not control central squares, and White would have to move this knight again (e.g., to c2 or c4) for it to follow common opening principles, such as controlling the center.» — <https://en.wikipedia.org/wiki/Durkin_Opening>
- «White may follow up by playing c4» — <https://en.wikipedia.org/wiki/Durkin_Opening>
- «After 1...e5, White may choose 2. Nc4 to put pressure on the e5-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Na3>

**Il Nero.** Il Nero non ha bisogno di tante cortesie: può prendersi il centro con 1… e5 oppure con 1… d5.

- «Black doesn't have to be as polite as White in eschewing the centre and can play 1...e5 or 1...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Na3>

## Global Opening

**In una frase.** Cominci con due piccole mosse sui bordi, 1. h3 e 2. a3: aspetti, lasci il centro al Nero e pensi di spingere presto il pedone c di due case.

- «At best 1. h3 is a waiting move that forgoes White's first turn advantage» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h3>
- «It may also be reached with the Clemenz Opening after 1. h3 e5 2. a3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3/1...e5/2._h3>
- «or 2.a3 followed by a quick c2–c4, a line that has been dubbed the "Creepy Crawly". The Creepy Crawly is also known as the Global Opening.» — <https://en.wikipedia.org/wiki/Clemenz_Opening>

**Il Bianco.** Il Bianco perde tempo apposta: le due mosse di pedone non portano fuori pezzi e non prendono il centro. Solo dopo arriva la spinta rapida del pedone c.

- «1.h3 is a time-wasting move, as it makes no claim on the central squares, nor does it aid development» — <https://en.wikipedia.org/wiki/Clemenz_Opening>
- «or 2.a3 followed by a quick c2–c4» — <https://en.wikipedia.org/wiki/Clemenz_Opening>

**Il Nero.** Il Nero occupa il centro con 1… e5 e ne ottiene una parte più grande del solito. Gli basta portare fuori i pezzi con mosse naturali per stare un po’ meglio.

- «They can obtain a slight advantage by playing obvious developing moves, as White has merely wasted time and has allowed Black to get a larger portion of the centre than they would normally obtain.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h3/1...e5>

## Lemming Defense

**In una frase.** Rispondi a 1. e4 con il cavallo in a6, una casa da cui non controlla il centro: è una risposta rara e debole, un’occasione sprecata.

- «A rare and weak response to 1. e4. The knight develops to a square that doesn't control the centre and as such, it's a wasted opportunity.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Na6>

**Il Bianco.** Il Bianco può prendersi tutto il centro con 2. d4.

- «This allows White to take the full centre with 2. d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Na6>

**Il Nero.** Il Nero di solito continua con 2… c6 ed entra in una variante secondaria della Difesa Caro-Kann. Oppure prova 2… c5, con il pedone difeso dal cavallo sul bordo.

- «The most serious line is 2...c6, which transposes to the De Bruycker line of the Caro-Kann defence. 2...c5!? (defended by the knight on the rim) 3. Nf3 cxd4 leads to an unusual sort of Sicilian.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Na6>

## Amazon Attack

**In una frase.** Dopo 1… d5 porti fuori subito la donna in d3. È una scelta rara, e il Nero ha più di una risposta che gli dà almeno la parità.

- «A rarely played move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Qd3>
- «Against white's most common replies 2...Nc6 leads to an even position, with 2...Nf6 and 2...e6 giving black a very slight edge» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Qd3>

**Il Bianco.** Il Bianco fa uscire la donna già alla seconda mossa, con 2. Dd3: è una mossa che si gioca di rado.

- «A rarely played move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Qd3>

**Il Nero.** Il Nero ha diverse buone risposte: 2… Cc6 porta a una posizione pari, mentre 2… Cf6 e 2… e6 gli danno un vantaggio molto piccolo.

- «Against white's most common replies 2...Nc6 leads to an even position, with 2...Nf6 and 2...e6 giving black a very slight edge» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._Qd3>

## Döry Defense

**In una frase.** Porti il cavallo in e4 già alla seconda mossa, con 2… Ce4: è una scelta rara.

- «The Döry Defence (2.Nf3 Ne4 or 2.c4 e6 3.Nf3 Ne4) is uncommon» — <https://en.wikipedia.org/wiki/Indian_Defence>
- «2...Ne4!? is called the Döry defence.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>

**Il Bianco.** Con 2. Cf3 il Bianco tiene aperte le sue possibilità: prima guarda come si dispone il Nero, poi decide come rispondere.

- «This move keeps White's options open: they can first see how Black intends to play before deciding on a response.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>

**Il Nero.** Il Nero a volte rientra così in una variante della Difesa Ovest-Indiana, ma ci sono anche linee che appartengono solo a questa difesa.

- «It will sometimes transpose into a variation of the Queen's Indian Defence but there are also independent lines.» — <https://en.wikipedia.org/wiki/Indian_Defence>

## Barnes Opening

**In una frase.** Apri con 1. f3, forse la peggiore prima mossa: toglie al cavallo di re la casa f3 e scopre il re. Di solito si gioca per provocare l’avversario.

- «In fact, it is arguably White's worst possible first move. It deprives the white king's knight of the f3 square. It opens the e1–h4 diagonal, exposing the white king.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f3>
- «This move is usually a way for White to taunt Black» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f3>

**Il Bianco.** Il Bianco controlla la casa e4, ma non porta fuori nessun pezzo e non apre linee. Avrebbe ottenuto lo stesso controllo giocando subito il pedone in e4.

- «The move 1.f3 does not develop a piece, opens no lines for pieces» — <https://en.wikipedia.org/wiki/Barnes_Opening>
- «While it controls e4, White could have done that by playing 1. e4 right away.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f3>

**Il Nero.** Il Nero ottiene un vantaggio comodo con mezzi normali: pedoni al centro e pezzi fuori in fretta. La risposta migliore è 1… e5, che controlla il centro e guarda già alla diagonale aperta verso il re bianco.

- «Black can secure a comfortable advantage by the normal means – advancing central pawns and rapidly developing pieces to assert control over the centre.» — <https://en.wikipedia.org/wiki/Barnes_Opening>
- «Black's best response to 1. f3? is 1... e5, controlling the center and preparing to take advantage of the weaknesses along the e1–h4 diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._f3>

**L’errore tipico.** Dopo 1… e5 c’è una sola mossa che permette il matto in una mossa: 2. g4. La diagonale verso il re bianco resta spalancata e la donna nera dà scacco matto con 2… Dh4#.

- «The Barnes Opening can lead to the fool's mate: 1.f3 e5 2.g4 Qh4#. Of all of White's legal moves after 1.f3 e5, only one allows mate in one» — <https://en.wikipedia.org/wiki/Barnes_Opening>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 41,7 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Creepy Crawly Formation

**In una frase.** Muovi i due pedoni dei bordi, in h3 e in a3, e lasci al Nero tutto il centro: un’apertura passiva e scherzosa, che prende il nome dalla forma di quei pedoni.

- «2. h3 is a passive move that offers Black complete control of the center after the Creepy Crawly Formation: Classical Defence. This setup is also known as the Creepy Crawly Formation, a humorous opening named for the wing pawns' formation.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3/1...e5/2._h3>

**Il Bianco.** Il Bianco aspetta: con queste due mosse non porta fuori pezzi e non lotta per il centro. Chi gioca così di solito fa seguire presto la spinta del pedone c di due case.

- «This is an uncommon, passive opening move which achieves nothing in terms of development or control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._h3>
- «or 2.a3 followed by a quick c2–c4, a line that has been dubbed the "Creepy Crawly"» — <https://en.wikipedia.org/wiki/Clemenz_Opening>

**Il Nero.** Il Nero mette due pedoni al centro, con 1… d5 e 2… e5: il Bianco glielo lascia controllare tutto.

- «Black has a number of playable responses, the most common being 1...d5 and 1...e5, which stake out a claim for central space.» — <https://en.wikipedia.org/wiki/Clemenz_Opening>
- «offers Black complete control of the center» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3/1...e5/2._h3>

## London System, with Bd3

**In una frase.** Giochi il Sistema di Londra contro un Nero che mette l’alfiere in g7 (fianchetto), e porti il tuo alfiere di re in d3, la sua casa abituale in questo schema.

- «White supports the d pawn and bishop with a pawn on e3, the other bishop is developed to d3» — <https://en.wikipedia.org/wiki/London_System>
- «King's Indian-type defence: Nf6, g6, Bg7, d6, 0-0.» — <https://en.wikipedia.org/wiki/London_System>

**Il Bianco.** Il Bianco schiera i pezzi come sempre: pedoni in d4 ed e3, alfieri in f4 e d3, cavallo in f3. Qui però l’alfiere in d3 ha poco raggio contro il fianchetto del Nero, e spesso si preferisce metterlo in e2.

- «The London System consists of a set-up for White employing the following moves (which can be played in a variety of move orders): d4, Nf3, Bf4, e3, Bd3, Nbd2, c3.» — <https://en.wikipedia.org/wiki/London_System>
- «White may prefer to post the king's bishop on e2 rather than d3 in this line, as Black's fianchetto structure means that a bishop on d3 would have limited scope.» — <https://en.wikipedia.org/wiki/London_System>

**Il Nero.** Il Nero mette l’alfiere in g7 e il pedone in d6, poi arrocca (mette il re al sicuro). Il suo piano è la spinta del pedone in e5, dopo averla preparata, oppure in c5.

- «King's Indian-type defence: Nf6, g6, Bg7, d6, 0-0. Black will typically aim for either ...e5 (after suitable preparation with Nbd7 and Re8) or ...c5» — <https://en.wikipedia.org/wiki/London_System>

**La parola.** Solida

- «the London System has become popular amongst club-level players due to its solid nature, clear plans and lack of aggressive responses by Black.» — <https://en.wikipedia.org/wiki/London_System>

## Goldsmith Defense

**In una frase.** Rispondi a 1. e4 con 1… h5. È una risposta rara e debole: non controlla il centro e indebolisce il lato del tuo re.

- «The Goldsmith defence is a rare and weak response to 1. e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h5>
- «does nothing to control the centre and weakens Black’s kingside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h5>

**Il Bianco.** Il Bianco risponde senza fatica con 2. d4: apre la strada all’alfiere, che controlla la casa h6. Ha già in mano il centro e pezzi più attivi.

- «Perhaps Black is preparing to bring the h8-rook into the game, but White can easily parry this with 2. d4, opening up the bishop to control the h6 square. White is already in control of the centre and has a better activity on pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h5>

**Il Nero.** Forse il Nero vuole far entrare in gioco la torre in h8. Intanto però ha perso un tempo (una mossa) e ha indebolito la propria posizione.

- «Perhaps Black is preparing to bring the h8-rook into the game» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...h5>
- «the Goldsmith defence simply wastes a tempo and weakens Black's position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

## Hippopotamus Defense

**In una frase.** Rispondi a 1. e4 portando il cavallo sul bordo, con 1… Ch6: è una risposta rarissima e considerata debole, perché lì il cavallo sta peggio.

- «The Adams Defense is considered a weak response to the King's Pawn Opening, as it develops the Knight to an inferior square, allows White quick and easy development, and opens no lines for developing Black's pieces. Therefore, the Adams Defense is very uncommon.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nh6>

**Il Bianco.** Il Bianco ne approfitta per portare fuori i suoi pezzi in fretta e senza fatica.

- «allows White quick and easy development» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nh6>

**Il Nero.** Il Nero mette il cavallo in una casa peggiore del solito e non apre nessuna strada agli altri suoi pezzi: per questo quasi nessuno gioca così.

- «it develops the Knight to an inferior square, allows White quick and easy development, and opens no lines for developing Black's pieces. Therefore, the Adams Defense is very uncommon.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nh6>

## Valencia Opening

**In una frase.** Dopo 1. d3 e la risposta 1… e5 giochi 2. Cd2: porti il cavallo verso il centro, anche se per un po’ chiude la strada al tuo alfiere di donna.

- «2. Nd2, the Valencia Opening, is a less orthodox response to 1...e5 as it blocks in the queenside bishop and cramps White's development a bit. However, it is fully playable as it develops the knight towards the center and the c1 bishop still has options of fianchettoing to b2 after the b-pawn moves to b3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d3/1...e5>
- «1.d3 e5 is the Reversed Rat; 2.Nd2 becomes the Valencia Variation.» — <https://en.wikipedia.org/wiki/Mieses_Opening>

**Il Bianco.** Il Bianco comincia con prudenza e non si impegna ancora. L’alfiere chiuso dal cavallo può uscire più tardi da un’altra parte: in b2, dopo la spinta del pedone in b3.

- «The Mieses Opening is usually flexible for White as they haven't made a big commitment yet.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d3/1...e5>
- «the c1 bishop still has options of fianchettoing to b2 after the b-pawn moves to b3» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d3/1...e5>

**Il Nero.** Il Nero con 1… e5 si prende il centro, che il Bianco non ha occupato con la sua timida prima mossa.

- «With 1...e5, named the Reversed Rat, Black takes the center as White didn't so it themselves with their timid starting move.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d3/1...e5>

## Barnes Defense

**In una frase.** Rispondi a 1. e4 con 1… f6: una mossa debole, che non apre linee ai pezzi, toglie al cavallo la casa f6 e indebolisce il re. Può servire solo a spiazzare l’avversario.

- «1...f6? is considered a poor reply. Black has squandered their chance to prevent 2. d4, hampered their own development and weakened their king» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «It takes away the f6 square from the g8 knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «The sole redeeming feature of 1...f6? is exclusively psychological: an attempt to rattle White by playing something so incongruous so early.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>

**Il Bianco.** Il Bianco risponde tranquillo 2. d4 e ottiene il centro con due pedoni. Poi porta fuori i pezzi prima del Nero.

- «After 1...f6?, White can happily respond 2. d4 and achieve their two-pawn centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «while White can get a lead in development» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>

**Il Nero.** Il Nero deve risolvere il problema di come far uscire i pezzi: con il pedone in g6 e l’alfiere in g7, oppure con il pedone in e6 e il cavallo in e7. Intanto il suo re resta a lungo al centro.

- «Black then has to solve the problem of their development.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «Playing e6 to put the knight on the e7 square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «the king will be stuck in the centre for some time yet before Black can castle him to safety» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>

## Duras Gambit

**In una frase.** Rispondi a 1. e4 con 1… f5 e offri un pedone per portare fuori i pezzi più in fretta: un gambetto che non regge, perché il tuo re resta scoperto su una diagonale.

- «the unsound Duras gambit, offers a pawn to White in exchange for some development. This is a very disadvantageous move for Black: moving the f-pawn so early in the opening leaves Black's king exposed on a vulnerable diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f5>

**Il Bianco.** Il Bianco prende con 2. exf5 e resta con un pedone in più: il Nero non ha un modo semplice per riprenderlo. Poi minaccia lo scacco di donna in h5, sulla diagonale rimasta scoperta.

- «2. exf5, accepting the gambit, picks up a pawn. Black has no straight-forward way to recover the material yet.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f5>
- «Otherwise, Black has no protection from Qh5+!» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f5>

**Il Nero.** Il Nero deve giocare subito 2… Cf6, per togliere alla donna bianca lo scacco in h5. Guadagna un po’ di tempo per i pezzi, ma per il pedone non ottiene molto altro.

- «The very first thing they must do is 2...Nf6, and they have no compensation for the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f5>
- «This is a pawn sacrifice which gives Black a lead in development after 2.exf5 Nf6, but without much additional compensation for the sacrificed pawn.» — <https://en.wikipedia.org/wiki/King's_Pawn_Game>

**L’errore tipico.** Dopo 2. exf5 devi giocare 2… Cf6. Se invece prepari la ripresa del pedone con 2… d5, arriva 3. Dh5+: dopo 3… g6 4. fxg6 il tuo lato di re è aperto e in poche mosse un pedone bianco arriva in fondo, prende il cavallo e diventa donna.

- «Otherwise, Black has no protection from Qh5+!: e.g. 2...d5? (intending ...Bxf5) 3. Qh5+! g6 4. fxg6 Bg7 5. gxh7+ Kf8 6. hxg8=Q+» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 13,1 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,8 dalla sua scelta; la mossa giusta ne perde 2.

## Ware Defense

**In una frase.** Rispondi a 1. e4 spingendo il pedone a: è una mossa che non aiuta a portare fuori i pezzi, e in generale è considerata scarsa.

- «does nothing to aid in Black's development» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a5>
- «in general it is regarded as poor.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a5>

**Il Bianco.** Il Bianco ha mano libera al centro. Il suo alfiere di re controlla già la casa a6.

- «allows White a free hand in the centre» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a5>
- «Note White's bishop already controls a6» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a5>

**Il Nero.** Il Nero non sviluppa (non porta fuori) nessun pezzo e rende più deboli le case b5 e b6. Nemmeno la torre può uscire passando da a6, perché quella casa è sorvegliata dall’alfiere bianco.

- «The Ware defence, also known as the corn stalk defence, does nothing to aid in Black's development, allows White a free hand in the centre, and weakens the b5 and b6 squares.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a5>
- «Note White's bishop already controls a6 and so prevents Black from lifting the rook.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...a5>

## Englund Gambit Declined

**In una frase.** Il Nero ti offre un pedone con 1… e5 e tu non lo prendi: per esempio spingi 2. d5, tieni chiusa la posizione ed eviti le complicazioni.

- «Black offers their e-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>
- «or push the pawn 2. d5!? to keep the position closed.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>
- «if White does not know the refutation they may choose this line to avoid complications.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5/2._d5>

**Il Bianco.** Il Bianco rinuncia a punire il gambetto (il pedone offerto dal Nero), che pure è una mossa dubbia: sceglie questa strada chi non sa come dimostrarlo e vuole stare tranquillo. Così la partita resta pari.

- «White avoids ...exd4 by pushing their pawn to d5. This is a mistake only in that it does not punish Black for their mistake. The Englund gambit is bad for Black, but if White does not know the refutation they may choose this line to avoid complications.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5/2._d5>
- «Declining the gambit gives an even game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>

**Il Nero.** Il Nero cercava una partita aperta e piena di trappole. Se il Bianco non prende, ottiene comunque una partita pari: dopo 2. d5 sta bene portando fuori l’alfiere con 2… Ac5.

- «it is not uncommon in amateur games where Black wants an open, tactical game with sharp traps and practical chances.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>
- «Declining the gambit gives an even game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e5>
- «2.d5 is sometimes seen, but leaves Black with a good game after 2...Bc5» — <https://en.wikipedia.org/wiki/Englund_Gambit>

## King's Pawn Opening

**In una frase.** Alla seconda mossa scegli una strada rara, 2. b3: prepari l’alfiere in b2 e porti l’avversario lontano dalle linee più studiate, magari sorprendendolo.

- «It is mainly used to avoid highly theoretical lines such as the Ruy Lopez or the Scotch Game: Schmidt Variation, or to surprise the opponent. White intends to play Bb2 soon.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._b3>

**Il Bianco.** Con 2. b3 il Bianco vuole mettere presto l’alfiere in b2. Ma intanto rimanda l’uscita degli altri pezzi e l’arrocco (il re al sicuro), e così spreca il vantaggio di muovere per primo.

- «White intends to play Bb2 soon.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._b3>
- «First, it delays the development of a minor piece, disallowing an early castle for White to bring their king to safety. The other problem is that it removes the advantage White has going first.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._b3>

**Il Nero.** Il Nero ha più tempo per portare fuori i pezzi e pareggia abbastanza facilmente, per esempio con 2… Cf6, 2… Cc6 o 2… Ac5. Deve solo badare al pedone e5, se alfiere e cavallo bianchi lo attaccano insieme.

- «instead planning to develop their dark-squared bishop to b2, which gives black more time to develop» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._b3>
- «It is relatively easy for Black to equalise in this opening, for example, 2...Nf6, 2...Nc6, and 2...Bc5 all equalise, although Black should be careful to avoid a quick Bb2 and Nf3, putting intense pressure on the pawn on e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._b3>

## Irish Gambit

**In una frase.** Con 3. Cxe5 dai un cavallo per un pedone che era difeso: più che un gambetto (un regalo voluto, per fare più in fretta) è una svista.

- «A blunder: White trades their knight for a pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nxe5>
- «I did not see that the Pawn was protected.» — <https://en.wikipedia.org/wiki/Irish_Gambit>

**Il Bianco.** Il Bianco, perso il cavallo, può occupare il centro con 4. d4 e scacciare il cavallo nero. Ma un pezzo è un prezzo troppo alto per avere il centro.

- «White can continue 4. d4 Ng6, but a piece is too high a price to pay for taking the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nxe5>

**Il Nero.** Il Nero riprende con 3… Cxe5 e resta con un pezzo in più. Se il Bianco attacca il cavallo con il pedone d, lo ritira con 4… Cg6.

- «Black can recapture with 3...Nxe5. White can continue 4. d4 Ng6» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nxe5>

**L’errore tipico.** Prendere con 3. Cxe5 è l’errore: il pedone e5 è difeso dal cavallo nero in c6. Il Nero riprende con 3… Cxe5 e tu hai dato un cavallo per un solo pedone.

- «A blunder: White trades their knight for a pawn. Black can recapture with 3...Nxe5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nxe5>
- «admitting "I did not see the pawn was protected."» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nxe5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 28,5 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0 dalla sua scelta.

## Amsterdam Attack

**In una frase.** Apri con 1. e3 e poi spingi i pedoni in c4 e in b3: una partenza prudente, in cui l’alfiere in c1 può uscire dal lato, in b2.

- «1.e3 e5 2.c4 d6 3.Nc3 Nc6 4.b3 Nf6 (Amsterdam Attack)» — <https://en.wikipedia.org/wiki/Van_'t_Kruijs_Opening>
- «An irregular opening, considered somewhat passive, as although White opens lines for their bishop and queen to enter the game, Black is given the opportunity to take over the centre with ...e5 and ...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>
- «A consideration is that the pawn on e3 prevents development of White's queenside bishop: White must concede a tempo with e4, passively develop it to d2, or fianchetto it to b2.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>

**Il Bianco.** Il Bianco apre la strada ad alfiere e donna e chiede solo una piccola parte del centro. Il pedone e3 però chiude l’alfiere in c1: con 4. b3 gli prepara l’uscita in b2.

- «It releases the king's bishop, and makes a modest claim in the center (supporting a future d4), but the move is somewhat passive compared to the much more common King's Pawn Game (1.e4).» — <https://en.wikipedia.org/wiki/Van_'t_Kruijs_Opening>
- «A consideration is that the pawn on e3 prevents development of White's queenside bishop: White must concede a tempo with e4, passively develop it to d2, or fianchetto it to b2.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>

**Il Nero.** Il Nero approfitta della partenza prudente del Bianco per prendersi il centro, qui con 1… e5.

- «Black is given the opportunity to take over the centre with ...e5 and ...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e3>

## Bongcloud Attack

**In una frase.** Alla seconda mossa muovi il re, 2. Re2: è un’apertura per scherzo, che va contro tutte le regole di un buon inizio di partita.

- «It is considered a joke opening because it violates all normal principles of good opening play, and is associated with internet chess humor.» — <https://en.wikipedia.org/wiki/Bongcloud_Attack>

**Il Bianco.** Con 2. Re2 il Bianco rinuncia all’arrocco (non potrà più mettere il re al sicuro), chiude la strada alla donna e all’alfiere, lascia il re esposto e non porta fuori nessun pezzo.

- «The Bongcloud Attack violates several principles of opening theory by giving up castling rights, impeding the movement of both the queen and the light-squared bishop, leaving the king exposed, not controlling the centre or developing pieces, and doing nothing to improve White's position.» — <https://en.wikipedia.org/wiki/Bongcloud_Attack>
- «White gives up the right to castle unprovoked, misses the opportunity to develop a piece, blocks the lines 1. e4 opened for the queen and bishop, and ignores the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Ke2>

**Il Nero.** Il Nero si trova davanti una mossa che non controlla il centro, non sviluppa (non porta fuori) nessun pezzo e non ha alcun pregio che la riscatti.

- «not controlling the centre or developing pieces, and doing nothing to improve White's position» — <https://en.wikipedia.org/wiki/Bongcloud_Attack>
- «The lack of any redeeming feature, unlike some other dubious openings, puts the Bongcloud well outside of conventional practice.» — <https://en.wikipedia.org/wiki/Bongcloud_Attack>

## Dresden Opening

**In una frase.** Al posto delle solite mosse che portano fuori un pezzo giochi 3. c4, una mossa laterale e molto rara.

- «White usually decides to develop the bishop next.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6>
- «A few very offbeat choices make up less than one percent of games combined.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6>

**Il Bianco.** Il Bianco vuole controllare la casa d5 e poi portare il cavallo di donna in c3, alle spalle del pedone.

- «A flank move, 3. c4, the Dresden opening, to control d5 and allow the b1 knight to develop behind the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6>

**Il Nero.** Il Nero ha difeso il pedone e5 con il cavallo in c6, che controlla anche la casa d4, e non ha ancora impegnato altri pedoni.

- «2...Nc6 is the natural and most common move, combining defence of the pawn with control of the d4 square. Black avoids committing another pawn for now.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6>

## Formation

**In una frase.** Avanzi i pedoni di una sola casa, uno dopo l’altro: è uno schieramento passivo, e chi lo sceglie in pratica rinuncia a giocare per vincere.

- «Additionally, White may choose to relinquish future hope for winning the game with the Hippopotamus Attack, a stampede of one-square pawn moves.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3/1...e5>

**Il Bianco.** Il Bianco comincia con il pedone in a3, una mossa d’attesa che fa poco per portare fuori i pezzi e per il centro, e continua con tante piccole spinte di pedone.

- «This opening move does little for development or control of the center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3>
- «this is a prophylactic waiting move» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3>
- «a stampede of one-square pawn moves» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3/1...e5>

**Il Nero.** Il Nero risponde con 1… e5, una mossa sana: prende il controllo del centro, che il Bianco con il suo gioco passivo gli lascia.

- «1...e5 is a common, sound response, establishing control over the center after White's passive opening.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._a3/1...e5>

## Fried Fox Defense

**In una frase.** Giochi 1… f6 e poi porti il re in f7 con 2… Rf7: è un’apertura per scherzo, che lascia il tuo re allo scoperto.

- «2...Kf7?! is a joke continuation named the Fried Fox Defence where Black's king is exposed.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6/2._d4>

**Il Bianco.** Il Bianco si prende il centro con 2. d4 e poi dà scacco con 3. Ac4+: sta nettamente meglio, perché il Nero non può più arroccare (mettere il re al sicuro) ed è indietro nel portare fuori i pezzi.

- «With this move, White punishes Black's weak move by taking the centre and tactically preventing e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6/2._d4>
- «After 3. Bc4+, White is clearly better as Black is unable to castle and behind in development.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6/2._d4>

**Il Nero.** Il Nero può sperare solo di confondere l’avversario con mosse così strane: 1… f6 non apre la strada a nessun pezzo, toglie la casa f6 al cavallo e indebolisce il re.

- «The sole redeeming feature of 1...f6? is exclusively psychological: an attempt to rattle White by playing something so incongruous so early.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «1...f6? opens no lines for Black to develop his pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «It takes away the f6 square from the g8 knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>
- «It weakens Black's king by exposing the e8-to-h5 diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...f6>

## Zaire Defense

**In una frase.** Esci con un cavallo alla volta e lo riporti a casa appena un pedone lo attacca: inviti il Bianco a spingersi troppo avanti al centro, per contrattaccare dopo.

- «Zaire Defense of the Queen's Knight Defense – 1.d4 Nc6 2.d5 Nb8 3.e4 Nf6 4.e5 Ng8» — <https://en.wikipedia.org/wiki/List_of_chess_openings_named_after_places>
- «Part of the idea is, like a reflection of the Alekhine defence, 1. e4 Nf6, to encourage White to overextend in the centre before counter-attacking.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>

**Il Bianco.** Il Bianco attacca i cavalli con i pedoni: prima con 2. d5, poi con 4. e5. Così i suoi due pedoni centrali arrivano molto avanti.

- «White attacks the knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6/2._d5>
- «Zaire Defense of the Queen's Knight Defense – 1.d4 Nc6 2.d5 Nb8 3.e4 Nf6 4.e5 Ng8» — <https://en.wikipedia.org/wiki/List_of_chess_openings_named_after_places>

**Il Nero.** Dopo 2… Cb8 e 4… Cg8 i pezzi del Nero sono di nuovo tutti alla casa di partenza. L’idea è la stessa della mossa del cavallo in c6: far avanzare troppo il centro bianco.

- «2...Nb8 is slightly preferred by Stockfish on depth 55, even though it puts Black back into starting position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6/2._d5>
- «to encourage White to overextend in the centre before counter-attacking» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nc6>

## Open Game

**In una frase.** Rispondi a 1. e4 con 1… e5: prendi la tua parte di centro, apri la strada ai tuoi pezzi e rendi più difficile al Bianco la spinta in d4 che vorrebbe.

- «By mirroring White's move, Black grabs an equal share of the centre and scope to develop some pieces. 1...e5 is also one of the few moves that directly interferes with White's ideal plan of playing d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>

**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). prendi la tua parte di centro e apri la strada ai pezzi.

**Il Bianco.** Il Bianco attacca il pedone e5, che nessuno difende: con 2. Cf3 sviluppa (porta fuori) un pezzo, prepara la spinta in d4 e l’arrocco (il re al sicuro). Così il Nero deve prima pensare a difendersi.

- «Black's pawn on e5 is undefended, so it is easy for White to develop in a way that restricts Black's possible responses by threatening to capture it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>
- «This attacks the pawn while also developing a piece. Additionally, it controls the d4 square, ready to support a future d4 pawn push, and starts to make room for White to castle.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>
- «By attacking, White keeps the initiative: Black is forced to react to White's plans or they could lose the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>

**Il Nero.** Il Nero vuole la sua parte di centro e pezzi fuori in fretta. Su 2. Cf3 difende il pedone con 2… Cc6, che intanto sviluppa un cavallo; va bene anche il contrattacco 2… Cf6. Non regge invece 2… f6.

- «By far Black's most common response is 2...Nc6, to defend the pawn while developing a piece.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>
- «Black typically defends the pawn with 2...Nc6. The counterattack 2...Nf6 is also common and sound. Defending with 2...d6 is also seen, but 2...f6 is unsound.» — <https://en.wikipedia.org/wiki/Open_Game>

**La parola.** Classica

- «It is Black's classical response to 1. e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>
- «The Open Games include many of the oldest and most deeply analyzed openings in chess.» — <https://en.wikipedia.org/wiki/Open_Game>

**L’errore tipico.** Dopo 2. Dh5 la donna bianca guarda il pedone e5. Se la scacci con 2… g6, lei prende con 3. Dxe5+: è scacco e la donna guarda anche la torre in h8. Dopo 3… Ce7 arriva 4. Dxh8: hai perso un pedone e una torre. Prima difendi il pedone con il cavallo in c6.

- «White hopes Black will blunder in the face of unbridled aggression and allow them to "Scholar's Mate" them or drop material, and if it is Black's first day playing chess, they will succeed (e.g. 1. e4 e5 2. Qh5 g6?? 3. Qxe5+ Ne7 4. Qxh8).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>
- «2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5>

- Stockfish (stockfish-19-lite-single, 1.500.000 nodi per posizione): la mossa sbagliata perde 43,4 punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro 0,8 dalla sua scelta; la mossa giusta ne perde 0,1.

## Errori tipici tolti

Le fonti li descrivono, ma Stockfish non li conferma con la misura dell’app (la mossa sbagliata deve perdere almeno 10 punti di probabilità di vittoria su 100,
ogni mossa della punizione deve restare entro 5 dalla migliore): nell’app non ci sono, e a quelle aperture manca il passo «L’errore da punire».

- **Barnes Defense** (e4 f6 d4 · e5 · dxe5 fxe5 Qh5+ g6 Qxe5+): non confermato (e5 perde 2,2 punti, non 10).
- **Benko Gambit** (d4 Nf6 c4 c5 d5 b5 e4 Nxe4 Qf3 · Nf6 · d6 Nc6 cxb5 Bb7 bxc6): non confermato (nella punizione d6 restituisce 6,3 punti).
- **Benko Gambit Declined** (d4 Nf6 c4 c5 d5 b5 b3 bxc4 bxc4 g6 Bb2 Bg7 · Nc3 · Na6 a3 Rb8 Rb1 Rxb2 Rxb2 Nxd5): non confermato (Nc3 perde 7,4 punti, non 10).
- **Benoni Defense** (d4 Nf6 c4 c5 · dxc5 · e6): non confermato (dxc5 perde 5,9 punti, non 10).
- **Bogo-Indian Defense** (d4 Nf6 c4 e6 Nf3 Bb4+ Bd2 Bxd2+ Qxd2 b6 g3 Bb7 Bg2 O-O Nc3 Ne4 Qc2 · Nxc3 · Ng5 Ne4 Bxe4 Bxe4 Qxe4 Qxg5 Qxa8): non confermato (Nxc3 perde 2,9 punti, non 10).
- **Center Game** (e4 e5 d4 · d6 · dxe5 dxe5 Qxd8+): non confermato (d6 perde 6,8 punti, non 10).
- **Elephant Gambit** (e4 e5 Nf3 d5 exd5 · Qxd5 · Nc3): non confermato (Qxd5 perde 0 punti, non 10).
- **Four Knights Game** (e4 e5 Nf3 Nc6 Nc3 Nf6 · Bc4 · Nxe4 Nxe4 d5): non confermato (Bc4 perde 1,1 punti, non 10).
- **Indian Defense** (d4 Nf6 · e4 · Nxe4): non confermato (e4 perde 8,6 punti, non 10).
- **Lion Defense** (e4 d6 d4 Nf6 Nc3 Nbd7 f4 e5 Nf3 · Be7 · fxe5 dxe5 dxe5): non confermato (Be7 perde 6,8 punti, non 10).
- **Paleface Attack** (d4 Nf6 f3 d5 e4 dxe4 · fxe4 · Nxe4): non confermato (fxe4 perde 0,7 punti, non 10).
- **Queen's Gambit Accepted** (d4 d5 c4 dxc4 e3 · b5 · a4 c6 axb5 cxb5 Qf3 Nc6 Qxc6+): non confermato (b5 perde 7,9 punti, non 10).
- **Queen's Indian Defense** (d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ · Nbd2 · Bc3 Rb1 Bb7): non confermato (Nbd2 perde 7,2 punti, non 10).
- **Ruy Lopez** (e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 · Nxe5 · Qd4 Nf3 Qxe4+): non confermato (Nxe5 perde 4,2 punti, non 10).
- **Réti Opening** (Nf3 d5 c4 dxc4 e3 · b5 · a4): non confermato (b5 perde 3,2 punti, non 10).
- **Scandinavian Defense** (e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2 · Qg6 · Nf3 Qxg2 Rg1 Qh3 d4): non confermato (Qg6 perde 5 punti, non 10).
- **Slav Defense** (d4 d5 c4 c6 Nf3 · Bf5 · cxd5 cxd5 Qb3): non confermato (Bf5 perde 5,9 punti, non 10).
- **Three Knights Opening** (e4 e5 Nf3 Nc6 Nc3 · Bc5 · Nxe5 Nxe5 d4): non confermato (Bc5 perde 4,9 punti, non 10).
- **Vienna Game** (e4 e5 Nc3 Nf6 f4 · exf4 · e5): non confermato (exf4 perde 8 punti, non 10).

## Famiglie senza testo

Per queste 4 famiglie del catalogo nessuna delle fonti dice a che cosa serve la mossa che le definisce: non hanno testo, e il loro percorso ha solo i passi che si ricavano dalle mosse.

- Basque Opening
- Canard Opening
- Queen's Pawn, Mengarini Attack
- Zukertort Defense
