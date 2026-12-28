# Le idee delle aperture: da dove vengono

I testi di `ideas.json` (che cosa vuole il Bianco, che cosa vuole il Nero, l’errore tipico) sono scritti a mano, in italiano,
a partire dalle pagine elencate qui sotto, lette nel dicembre 2026. Sotto ogni frase c’è il passo che la sostiene, nella lingua della fonte.
Una frase senza fonte non c’è: dove le fonti non descrivono un errore tipico, la voce «Errore» manca.
Le mosse citate sono verificate da `src/openings/ideas.test.ts`, che le rigioca una per una.

Fonti: Wikibooks, *Chess Opening Theory* (CC BY-SA 4.0) e Wikipedia in inglese (CC BY-SA 4.0).

## King's Pawn Game

**Il Bianco.** Con 1. e4 il Bianco apre le linee alla donna e all’alfiere di re e comincia a lottare per il centro.

- «1. e4 opens lines to develop the queen and the king's bishop. It also fights for control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Il Nero.** Il Nero cerca di impedire al Bianco di formare o di tenere un centro di due pedoni, in e4 e in d4.

- «The main idea is to find a way to prevent White from achieving or maintaining a two-pawn centre with both e4 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Errore.** Dopo 2. Dh5 e 3. Ac4 il Bianco minaccia il matto in f7: 3…Cf6 lo lascia entrare con 4. Dxf7#, mentre 3…g6 lo para.

- «White's usual plan is to follow with Bc4 and deal a swift, knock-out blow with Qxf7#, e.g. 2...Nc6 3. Bc4 Nf6?? 4. Qxf7#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Qh5>
- «After 3.Bc4, Black can stop the mate with 3...g6; White can threaten mate again with 4.Qf3, but this can be stopped with 4...Nf6.» — <https://en.wikipedia.org/wiki/Scholar's_mate>

## Queen's Pawn Game

**Il Bianco.** Con 1. d4 il Bianco prende il controllo del centro e apre la diagonale all’alfiere di donna; se il Nero lo permette, porta anche il pedone in e4.

- «With 1. d4 White looks to take over control of the centre. The pawn directly controls the c5 and e5 squares, and White's queen now 'sees' the d4 square. 1. d4 is also a developing move in that it opens a diagonal for the queen's bishop to venture into the game later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «If allowed, White could play 2. e4 next and achieve a big, two-pawn centre, and develop comfortably in all the space that affords them. Therefore a priority for Black is to prevent this.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>

**Il Nero.** Il Nero deve anzitutto impedire che il Bianco spinga anche in e4: controlla quella casa con 1…d5 oppure con 1…Cf6.

- «The chief approach to preventing 2. e4 is to control the e4-square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «1...Nf6, the Indian defence, controls e4 while developing a knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>
- «1...d5, the Closed game, is the classical approach. It controls the c4 and e4 squares, and so if White does play 2. e4, they at least cannot keep the pawn there.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4>

**Errore.** Nell’attacco Levitsky 2. Ag5, dopo 5…e5 il Bianco non deve prendere: a 6. dxe5 segue 6…Db4+, che attacca insieme il re e l’alfiere in h4.

- «3. Bh4 c6 4. e3 Qb6 5. Qc1 (to defend b2) e5!» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5>
- «White may not take 6. dxe5?? because of the tactic ...Qb4+! forking the bishop, now stranded on h4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5>

## Indian Defense

**Il Bianco.** Il Bianco vuole due pedoni al centro: con 2. c4 prende spazio e controlla la casa d5, poi sviluppa il cavallo dietro i pedoni e può spingere in e4.

- «White would like two pawns in the centre if possible.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>
- «2. c4 is the main line: White takes more space and controls the important d5 square. After 2. c4, White can develop their knight behind their pawn line and perhaps play e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>

**Il Nero.** Il Nero sviluppa il cavallo e controlla e4 senza impegnare ancora i pedoni: può lasciare al Bianco il centro e attaccarlo più tardi con spinte di pedone.

- «Black controls e4 while developing a knight. This is the most flexible response to 1. d4. Black doesn't commit a pawn to the centre yet.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>
- «controlling it from afar with pieces, allowing White to construct their pawn centre but undermining it later with timely pawn advances.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>

**Errore.** Il Bianco non può spingere subito il pedone di re: 2. e4 lo perde dopo 2…Cxe4. La spinta in e4 va prima preparata.

- «White can't play e4 and keep the pawn there (2. e4?! is called the Omega gambit and loses a pawn to 2...Nxe4).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6>

## Sicilian Defense

**Il Bianco.** Il Bianco gioca di solito 2. Cf3 per spingere poi il pedone in d4: vuole aprire la posizione e far valere il suo sviluppo più rapido.

- «The main approach for White is the Open Sicilian: 2. Nf3 intending to bust open the position with 3. d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>
- «Therefore White will be able to develop faster, and the most principled way to press this advantage is to open the position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>

**Il Nero.** Il Nero controlla d4 con un pedone laterale: vuole cambiarlo con il pedone d bianco, restare con due pedoni centrali contro uno e usare la colonna c.

- «Black controls the d4 square with a flank pawn, asserting that trading their flank c-pawn for White's d-pawn will surely be to their advantage, as it will leave them with two central pawns to White's one.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>
- «Black would love to one day achieve d5, and exploit the c-file should it open.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>

**Errore.** Dopo 2. Ac4 l’alfiere non preme su f7 come nelle partite aperte: il Nero chiude la diagonale con 2…e6 e poi spinge in d5, guadagnando un tempo sull’alfiere.

- «The c4 square is less optimal for the bishop in this position than after 1. e4 e5 as Black is able to play 2...e6 to end its pressure on f7. ...d5 will soon follow and Black is thought to have the edge.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5>
- «1.e4 c5 2.Bc4? e6, intending ...d5, gaining time by attacking the c4-bishop and attaining easy equality» — <https://en.wikipedia.org/wiki/Scholar's_mate>

## King's Knight Opening

**Il Bianco.** Con 2. Cf3 il Bianco sviluppa un pezzo, controlla la casa d4 e attacca il pedone e5.

- «White develops a piece to a more active square, asserts control in the centre and over the d4 square, and attacks Black's e5-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>

**Il Nero.** Il Nero sceglie se difendere il pedone, di solito con 2…Cc6 che controlla anche d4, oppure contrattaccare il pedone e4 con 2…Cf6.

- «Black now chooses: defend the pawn, or counter-attack?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>
- «A key advantage of 2...Nc6 over alternative moves is that 2...Nc6 controls both e5 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>
- «2...Nf6 develops a piece while counter-attacking White's e4 pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3>

**Errore.** Difendere il pedone con 2…f6 è un errore: dopo 3. Cxe5, riprendere con 3…fxe5 espone il re a un attacco pericoloso che comincia con 4. Dh5+.

- «Black's 2...f6? is a weak move that exposes Black's king, weakens their kingside and prevents Black from developing their knight to f6.» — <https://en.wikipedia.org/wiki/Damiano_Defence>
- «Taking the knight with 3...fxe5? exposes Black to a deadly attack after 4.Qh5+ Ke7» — <https://en.wikipedia.org/wiki/Damiano_Defence>

## Zukertort Opening

**Il Bianco.** Con 1. Cf3 il Bianco sviluppa un pezzo senza impegnare i pedoni: impedisce la spinta in e5 e sceglie dopo in quale apertura entrare.

- «White reckons that Nf3 will almost certainly be a useful move sooner or later, whereas every pawn move is an irrevocable commitment, so 1. Nf3 keeps White's options open.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>
- «By playing 1.Nf3, White prevents Black from playing 1...e5, and keeps future move options open.» — <https://en.wikipedia.org/wiki/Zukertort_Opening>

**Il Nero.** Il Nero di solito toglie al Bianco la spinta in e4, con 1…Cf6 oppure con 1…d5, che prende anche spazio al centro.

- «Black's main way to play is to deny White 2. e4 with either 1...Nf6 or 1...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>
- «1...d5 takes space in the centre and prevents White from playing 2. e4?.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>

**Errore.** Rispondere 1…e5 perde subito un pedone: la casa e5 è controllata dal cavallo, che prende con 2. Cxe5.

- «Because 1. Nf3 controls the e5 square, 1...e5? would be quite bad.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>
- «1...e5? has a name, the Ross gambit, but just loses a pawn immediately. If played anyway, it's sometimes with the idea of 2. Nxe5 Nc6?! 3. Nxc6 dxc6, called (for whatever reason) the Walrus.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3>

## Queen's Gambit

**Il Bianco.** Con 2. c4 il Bianco offre un pedone laterale per guadagnare il controllo del centro: se il Nero lo prende, perde la presa sulla casa e4.

- «White offers a pawn in order to gain control of the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>
- «By accepting the gambit Black loses control of e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

**Il Nero.** Il Nero di solito rifiuta e vuole tenere un pedone in d5: lo sostiene con 2…e6 o con 2…c6, così da riprendere di pedone se il Bianco cambia.

- «If Black allows White to play 3. cxd5, they would like, ideally, to retake with a pawn so as to keep a pawn on d5, controlling e4. Therefore the most common ways of declining are 2...e6, the Queen's gambit declined, or 2...c6, the Slav defence.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

**Errore.** Difendere d5 con 2…Cf6 fa perdere tempo: dopo 3. cxd5 il cavallo riprende, ma 4. e4 lo costringe a muovere di nuovo.

- «2...Nf6, the Marshall defence, prepares to retake on d5 with the knight, however Black loses time after 3. cxd5 Nxd5 4. e4! Nf6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4>

## English Opening

**Il Bianco.** Con 1. c4 il Bianco controlla la casa d5 dal lato e resta flessibile: spesso rientra in un’apertura di pedone di donna, evitando alcune difese del Nero.

- «White begins the fight for the centre by staking a claim to the d5-square from the wing, in hypermodern style.» — <https://en.wikipedia.org/wiki/English_Opening>
- «While this opening is not as sharp as 1. e4 or 1. d4, it is still effective in controlling the d5 square and is highly flexible, allowing for easy transpositions into other openings, and is often used when White desires to avoid certain responses to 1. d4 by Black.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._c4>

**Il Nero.** Il Nero ha tre strade principali: 1…e5, una Siciliana a colori invertiti; 1…c5, la variante simmetrica; 1…Cf6, per arrivare a una difesa indiana.

- «The two most common independent lines that usually start with 1.c4 are the Symmetrical Variation (1.c4 c5) and the Reversed Sicilian (1.c4 e5).» — <https://en.wikipedia.org/wiki/English_Opening>
- «1...Nf6 (the Anglo-Indian Defense) is the most common response to 1.c4, with Black typically desiring to transpose to an Indian Defence.» — <https://en.wikipedia.org/wiki/English_Opening>

## Ruy Lopez

**Il Bianco.** Con 3. Ab5 il Bianco preme sul cavallo c6, che difende e5, è già pronto ad arroccare e punta a un centro con i pedoni in c3 e d4.

- «White threatens to trade off Black's c6 knight, the defender of e5, so indirectly threatens to win the pawn» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>
- «White is playing for quick development (they are ready to castle already) and control of the centre. They'd like to eventually play c3 and d4 to build a pawn majority in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

**Il Nero.** Il Nero vuole sviluppare il cavallo in f6 per attaccare il pedone e4, subito oppure dopo aver scacciato l’alfiere con 3…a6.

- «Usually, Black wishes to play ...Nf6, which develops a piece while threatening to take White's undefended e4 pawn, so the most common lines are to develop the knight straight away (3...Nf6) or after first kicking the bishop (3...a6 usually followed by 4...Nf6).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

**Errore.** Dopo 3…a6 e il cambio 4. Axc6 il pedone e5 non si guadagna: su 5. Cxe5 il Nero se lo riprende con 5…Dd4.

- «This doesn't win the e5 pawn, however (4...dxc6 5. Nxe5? Qd4! and Black can win the pawn back).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bb5>

## French Defense

**Il Bianco.** Il Bianco gioca quasi sempre 2. d4 e forma un centro di due pedoni; dopo 2…d5 può cambiare in d5, avanzare in e5 o difendere il pedone e4 con un cavallo.

- «White can now play 2. d4 and build a two pawn centre―which they almost invariably do―and Black can continue 2...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e6>
- «After 2. d4 d5, Black keeps a share of the centre, and White's continuations include opening the position with exd5 exd5, closing the position with e5, or defending the e-pawn with a knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

**Il Nero.** Con 1…e6 il Nero prepara la spinta in d5, per riprendere di pedone e tenere un posto al centro; in cambio l’alfiere di donna resta chiuso dietro il pedone e6.

- «so first Black supports ...d5 with another pawn move. This way, they can recapture and keep a pawn on the d5 square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e6>
- «The trade-off in supporting ...d5 with ...e6 is that it obstructs Black's queen-side bishop and makes it harder to develop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e6>

**Errore.** Nell’Avanzata, dopo 6. Ad3 e il cambio dei pedoni in d4, prendere con 7…Cxd4 perde la donna: dopo 8. Cxd4 e 8…Dxd4 arriva 9. Ab5+.

- «The main line of the Advance Variation continues 3...c5 4.c3 Nc6 5.Nf3. There are then several common fifth moves for Black; 5...Qb6 is the most common, followed by 5...Bd7.» — <https://en.wikipedia.org/wiki/French_Defence>
- «The main line continues 6...cxd4 7.cxd4 Bd7 (7...Nxd4?? 8.Nxd4 Qxd4 9.Bb5+, winning Black's queen)» — <https://en.wikipedia.org/wiki/French_Defence>

## King's Indian Defense

**Il Bianco.** Con 3. Cc3 il Bianco prepara la spinta in e4 e occupa il centro; di solito arrocca corto e poi attacca sull’ala di donna, dove ha più spazio.

- «3. Nc3 is the main move. This prepares to play e4. Usually, White employs a set-up with Be2, Nf3 and O-O and will attack on the queen's side.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6>
- «White will often launch their own attack on the queenside where they have the space advantage.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7>

**Il Nero.** Il Nero cede per ora il centro, lo preme da lontano con l’alfiere in g7 e prepara una rottura in c5 o in e5; spesso attacca sull’ala di re con la spinta in f5.

- «concede the centre for now, pressure it from afar with the bishop on g7, and plan a pawn break with either ...c5 or ...e5. One of the common plans for Black is to launch a kingside attack with f5» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7>

**Errore.** Dopo 4. e4 è tardi per 4…d5: i pedoni c4 ed e4 controllano la casa d5 e il Nero perde un pedone. La Grünfeld andava scelta una mossa prima.

- «4...d5? now loses a pawn, as White's c and e pawns clamp down on d5. If Black had been planning to play a Grünfeld, then they have missed their chance.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...Bg7/4._e4>

## Caro-Kann Defense

**Il Bianco.** Il Bianco occupa il centro con 2. d4; dopo 2…d5 può cambiare i pedoni, avanzare in e5 oppure difendere il pedone e4.

- «By not making a threat or controlling d4, Black allowed White to put two pawns in the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>
- «Options include trading pawns, advancing the e-pawn to e5, or defending the e4 pawn with a piece or pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>

**Il Nero.** Il Nero prepara 2…d5 con il pedone c pronto a riprendere: rispetto alla Francese non chiude il proprio alfiere, ma toglie al cavallo la casa c6.

- «Black prepares to play 2...d5, with the c pawn ready to take back should White take it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>
- «Compared to the French defence, which prepares 2...d5 with 1...e6 instead, this avoids blocking in Black's own bishop, but at the cost of preventing Black from playing Nc6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c6>

**Errore.** Nella linea con 4…Cd7, dopo 5. De2 sviluppare il cavallo con 5…Cgf6 permette il matto affogato 6. Cd6#.

- «begins 2.d4 d5 3.Nc3 (or 3.Nd2) dxe4 4.Nxe4 Nd7.» — <https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence>
- «Black must also beware of the quick mating trap for White, 5.Qe2 Ngf6?? 6.Nd6# (smothered mate), but after 5...Ndf6, Black enjoys a solid position.» — <https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence>

## Slav Defense

**Il Bianco.** Il Bianco tiene la pressione sul pedone d5 e, se l’alfiere c8 esce presto, attacca il pedone b7 portando la donna in b3.

- «After 3.Nc3, the pressure on Black's center prevents 3...Bf5? since after 4.cxd5 cxd5 5.Qb3 White wins a pawn.» — <https://en.wikipedia.org/wiki/Slav_Defense>
- «White will try to take advantage of the absence of Black's queen bishop on the queenside, but this isn't enough to gain an advantage if Black plays accurately.» — <https://en.wikipedia.org/wiki/Slav_Defense>

**Il Nero.** Con 2…c6 il Nero sostiene d5 senza chiudere l’alfiere c8; se poi prende in c4, il pedone c6 appoggia la spinta in b5 per tenere il pedone.

- «The idea behind this defence is straightforward: instead of locking in the light squared bishop on c8, why not support the center with the c-pawn instead?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6>
- «Also, if Black later takes the gambit pawn with ...dxc4, the support provided by the pawn on c6 (and possibly ...a6) allows ...b5 which may threaten to keep the pawn, or drive away a white piece that has captured it, gaining Black a tempo for queenside expansion.» — <https://en.wikipedia.org/wiki/Slav_Defense>

**Errore.** Dopo 3. Cf3 è un errore sviluppare subito l’alfiere con 3…Af5: il Bianco cambia in d5 e con 5. Db3 attacca b7, e l’alfiere deve tornare in c8.

- «After 3.Nf3, 3...Bf5? is a mistake due to 4.cxd5 cxd5 5.Qb3, where Black must play 5...Bc8 to avoid losing the b-pawn.» — <https://en.wikipedia.org/wiki/Slav_Defense>

## Nimzo-Indian Defense

**Il Bianco.** Il Bianco vuole costruire un centro di pedoni e arrivare alla spinta in e4; se riceve la coppia degli alfieri cerca di aprire la posizione per farli valere.

- «White will attempt to create a pawn centre and develop their pieces to prepare for an assault on the Black position.» — <https://en.wikipedia.org/wiki/Nimzo-Indian_Defence>
- «The resulting position would be unbalanced, with White trying to open the position to utilize the power of his two bishops, and Black working to keep the position closed and exploit White's pawn weaknesses.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4>
- «White would like to play e4 at some point, but Black's knight on f6 dominates the square for now, since the c3 knight cannot recapture when pinned.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4>

**Il Nero.** Con 3…Ab4 il Nero inchioda il cavallo c3: impedisce la spinta in e4 e minaccia di cambiare l’alfiere per il cavallo, doppiando i pedoni del Bianco.

- «By pinning White's knight, Black prevents the threatened 4.e4 and seeks to inflict doubled pawns on White.» — <https://en.wikipedia.org/wiki/Nimzo-Indian_Defence>
- «A second implication of the pin is that Black is threatening to exchange bishop for knight and double White's pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4>

**Errore.** Dopo 4. a3 mantenere l’inchiodatura con 4…Aa5 è un errore: l’alfiere si perde dopo 5. b4, 5…Ab6 e 6. c5.

- «4...Ba5?? Maintaining the pin is an error as it just loses the bishop after 5. b4 Bb6 6. c5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nc3/3...Bb4/4._a3>

## Queen's Gambit Declined

**Il Bianco.** Il Bianco sviluppa i cavalli in c3 e f3, preme sul pedone d5 e cerca di sfruttare la passività dell’alfiere c8, chiuso dal pedone e6.

- «In this situation, White will try to exploit the passivity of Black's light-squared bishop, and Black will try to release it, trade it, or prove that, while passive, the bishop has a useful defensive role.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined>
- «White's two main continuations involve developing one of the knights, either to c3 or to f3.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>
- «3. Nc3 is the most popular of the two, putting pressure on Black's d-pawn and taking control of the e4-square.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>

**Il Nero.** Il Nero tiene un centro solido con i pedoni d5 ed e6, poi cerca spazio con la spinta in c5 e una via d’uscita per l’alfiere c8, spesso con b6.

- «By declining White's temporary pawn sacrifice, Black erects a solid position; the pawns on d5 and e6 give Black a foothold in the center.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined>
- «Black will try to get the pawn break ...c7-c5 in, hammering at White’s center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>
- «The most common way to free up the c8 bishop is with a queenside fianchetto, where it will be a monster once the center opens up. ...b6 is the simplest and most common, but after ...dxc4, ...a6 and ...b5 may be possible.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...e6>

**Errore.** Dopo 4…Cbd7 il pedone d5 non si vince: a 6. Cxd5 segue 6…Cxd5 e, dopo 7. Axd8, lo scacco 7…Ab4+ riprende la donna con un pezzo in più.

- «4...Nbd7 sets up the Elephant Trap, but if White avoids it, the common continuation 5.e3 c6 6.Nf3 allows Black to play 6...Qa5 (ECO D52), the Cambridge Spring Defense.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined>
- «5. cxd5 exd5 6. Nxd5?? (first diagram)» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>
- «White thinks that, because the black knight on f6 is pinned to the queen, it cannot be moved.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>
- «6... Nxd5! 7. Bxd8 Bb4+ (second diagram)» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>
- «Black regains the queen as White has only one legal move to get out of check.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>
- «Black comes out a minor piece ahead.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Declined,_Elephant_Trap>

## Queen's Indian Defense

**Il Bianco.** Il Bianco, che con 3. Cf3 ha evitato la Nimzo-Indiana, contende la grande diagonale con il fianchetto dopo 4. g3, oppure prepara un grande centro con la spinta in e4.

- «By playing 3.Nf3, White sidesteps the Nimzo-Indian Defense that arises after 3.Nc3 Bb4.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «4.g3 (ECO E15–E19) has long been White's most popular line against the Queen's Indian. It contests the long diagonal by preparing to fianchetto the light-squared bishop.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «White intends to follow up with Nc3 and e4, building a large pawn center.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>

**Il Nero.** Con 3…b6 il Nero prepara il fianchetto dell’alfiere di donna e controlla le case chiare e4 e d5 con i pezzi, invece di occuparle con i pedoni.

- «3...b6 increases Black's control over the central light squares e4 and d5 by preparing to fianchetto the queen's bishop, with the opening deriving its name from this maneuver.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «As in the other Indian defenses, Black attempts to control the center with pieces in hypermodern style, instead of occupying it with pawns in classical style.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>

**Errore.** Dopo 4. g3, 4…Aa6 e 5. b3, lo scacco 5…Ab4+ va coperto con 6. Ad2: coprire con 6. Cbd2 perde materiale dopo 6…Ac3.

- «therefore 5.b3 is White's most common response.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «Now 6.Nbd2? loses material after 6...Bc3 7.Rb1 Bb7 threatening 8...Be4, an opening trap which has ensnared players such as Kamran Shirazi.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>
- «White's best move is therefore 6.Bd2.» — <https://en.wikipedia.org/wiki/Queen%27s_Indian_Defence>

## East Indian Defense

**Il Bianco.** Con 2. Cf3 il Bianco non si impegna ancora sul pedone c: può rientrare nell’Est-Indiana con 3. c4 oppure scegliere un altro schieramento, per esempio il fianchetto.

- «This move keeps White's options open: they can first see how Black intends to play before deciding on a response.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «White can transpose into a King's Indian with 3. c4, but other plans include 3. g3, the Przepiorka variation, 3. Bg5, the Torre attack, or 3. Bf4, the London system.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «White plays g3, planning to fianchetto their bishop on g2.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...g6/3._g3>

**Il Nero.** Con 2…g6 il Nero prepara il fianchetto dell’alfiere di re e gioca nello stile dell’Est-Indiana o della Grünfeld, senza decidere ancora tra d6 e d5 per il pedone d.

- «2...g6 is the most common move. Black prepares to fianchetto their kingside bishop and play in a King's Indian or Grünfeld style.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «A transposition position as White has yet to commit to playing c4, and Black has not committed the d-pawn to either d5 or d6.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...g6>

## Italian Game

**Il Bianco.** Con 3. Ac4 l’alfiere controlla d5 e preme sul pedone f7; il Bianco è pronto ad arroccare e punta a un centro con i pedoni in c3 e d4.

- «From c4 the Bishop controls d5 and pressures Black's f7-pawn, the most vulnerable pawn in Blacks position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>
- «White's plans include a swift attack on f7 and building a big centre with c3 and d4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

**Il Nero.** Il Nero non ha minacce da parare e sviluppa un pezzo: 3…Cf6, che preme su e4, oppure 3…Ac5, che lascia la casa g5 sotto il controllo della donna.

- «There is no immediate threat to Black's position so they have some flexibility in how to respond.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>
- «This develops a piece and puts pressure on e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>
- «By developing the kingside bishop before the kingside knight, Black's queen keeps control of the g5 square» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4>

**Errore.** Dopo 3…Cd4 prendere il pedone con 4. Cxe5 è un errore: il Nero risponde 4…Dg5 e guadagna materiale. Meglio cambiare i cavalli con 4. Cxd4.

- «After the natural 4.Nxe5?, Black wins material with 4...Qg5!» — <https://en.wikipedia.org/wiki/Blackburne_Shilling_Gambit>
- «Steinitz recommended 4.0-0 or 4.Nxd4 in response.» — <https://en.wikipedia.org/wiki/Blackburne_Shilling_Gambit>

## Pirc Defense

**Il Bianco.** Il Bianco gioca quasi sempre 2. d4 e spesso allarga il centro portando anche un pedone in f4.

- «White often builds a huge centre with f4 as well: the main line is 2. d4 Nf6 3. Nc3 g6 4. f4, the Austrian attack.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6>

**Il Nero.** Il Nero non riempie il centro di pedoni: 1…d6 controlla e5 e prepara il cavallo in f6, poi l’alfiere in g7 preme sul centro da lontano.

- «rather than fill the centre with pawns, they look to exert pressure on the centre from afar with their pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6>
- «1...d6 controls e5 and so prepares for Black to play ...Nf6 safely. Black also intends ...g6 and ...Bg7 to project pressure over the centre from the long diagonal.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d6>

**Errore.** Dopo 2. d4 e 2…Cf6 la spinta 3. e5 non funziona: cambiati i pedoni e le donne, 5…Cg4 attacca insieme i pedoni e5 e f2.

- «after 1...d6 2. d4 Nf6, the move 3. e5 doesn't work because of 3...dxe5 4. dxe5 Qxd1+ 5. Kxd1 Ng4! forking the pawns on e5 and f2» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4>

## Grünfeld Defense

**Il Bianco.** Il Bianco di solito cambia in d5 e spinge in e4: ottiene un grande centro di pedoni, che usa per guadagnare spazio e lanciare un attacco contro il re nero.

- «Black offers White the possibility of 4.cxd5, which may be followed by 4...Nxd5 and 5.e4, giving White an imposing central pawn duo.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>
- «White often uses the big centre to launch an attack against Black's king.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>

**Il Nero.** Con 3…d5 il Nero contesta subito il centro; poi lo attacca con l’alfiere in g7 sulla grande diagonale e con la spinta in c5, puntando al pedone d4.

- «here Black immediately plays 3...d5 to stop e4 (at least temporarily) and challenge White's occupation of the center.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>
- «White's pawn center gains space, but Black has excellent play along the long, dark diagonal from a1 to h8, and can eventually target d4 with moves like ...Bg7, ...Rd8, ...c5, ...Nc6, and occasionally ...Qa5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...g6/3._Nc3/3...d5>

**Errore.** Nella variante con 5. Ag5, dopo 5…Ce4 il pedone d5 non si prende: 6. Cxd5 perde un pezzo per 6…Cxg5 seguita, dopo la ripresa, da 7…e6.

- «Taimanov Variation 4.Nf3 Bg7 5.Bg5» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>
- «6.Nxd5? grabbing the pawn loses a piece after 6...Nxg5 7.Nxg5 e6.» — <https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence>

## Horwitz Defense

**Il Bianco.** Il Bianco decide dove portare la partita: con 2. e4 accetta l’invito alla Difesa Francese, con 2. c4 resta nelle aperture di pedone di donna.

- «Uniquely, this is an invitation for White to transpose into a French defence with 2. e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>
- «2. c4 is the most common reply, where White keeps the game in Queen's pawn territory.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>

**Il Nero.** Con 1…e6 il Nero non scopre le carte: aspetta la mossa del Bianco e poi può passare all’Olandese, a una difesa indiana o al Gambetto di Donna Rifiutato.

- «Black plays something less committal without showing their hand, and waits to see how White wants to approach the game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>
- «Black can then transpose into a Dutch defence with 2...f5, an Indian defence with 2...Nf6, or a Queen's gambit declined with 2...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...e6>

## Benoni Defense

**Il Bianco.** Il Bianco avanza con 3. d5: conserva il pedone centrale, guadagna spazio e lascia al Nero una posizione stretta.

- «3. d5 is the best way to hold onto the pawn. White cramps Black's position, and they must choose how to attack White's pawn chain.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5>
- «White keeps their central pawn and takes more space in the centre. White's pawn dug in on d5 cramps Black's position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>

**Il Nero.** Con 2…c5 il Nero attacca dal fianco il pedone d4; quando il Bianco avanza, cerca di minare la sua catena di pedoni e di giocare sull’ala di donna.

- «Black attacks White's central d-pawn from the flank.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5>
- «After 3. d5 Black tries to attack the pawn chain and play on the queenside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4>

**Errore.** Prendere con 3. dxc5 non guadagna un pedone: dopo 3…e6 il Nero lo riprende con l’alfiere e ha eliminato un pedone centrale del Bianco.

- «The c-pawn is not free: if 3. dxc5?, Black can recover the material easily with 3...e6, allowing ...Bxc5, and Black has achieved their objective of eliminating one of White's valuable central pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5>

## Modern Defense

**Il Bianco.** Il Bianco di solito occupa il centro con 2. d4 e lascia che il Nero completi il fianchetto.

- «White usually takes the centre with 2. d4 and Black completes the fianchetto with 2...Bg7.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>

**Il Nero.** Il Nero porta l’alfiere in g7 e lascia al Bianco spazio e centro di pedoni, per attaccarlo più tardi; intanto non decide ancora dove mettere il cavallo g8.

- «Black prepares to fianchetto their bishop to g7. It is a hypermodern opening: Black allows White space and a classical centre, hoping to undermine it later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>
- «In the Modern, Black delays a decision on the g8 knight and so doesn't need to commit to d6 just yet.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...g6>

## King's Indian Attack

**Il Bianco.** Il Bianco usa lo schema dell’Est-Indiana a colori invertiti: alfiere in g2, arrocco corto, pedoni in d3 ed e4; poi spinge in e5 e attacca sul lato di re.

- «the central pawns are developed to e4 and d3, the knights are developed to d2 and f3, the king's bishop is fianchettoed at g2 following the g-pawn's move to g3, and White castles kingside.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «White's most common plan involves the central pawn push e4–e5, leading to a central bind, kingside space, and practical attacking chances against a kingside-castled black king.» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «The idea is very similar to that of the King's Indian Defence as played by Black.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...d5/2._g3>

**Il Nero.** Il Nero può sviluppare l’alfiere c8 fuori dalla catena di pedoni, in g4 o in f5, oppure occupare il centro con i pedoni in c5 ed e5.

- «Alternatively, Black can look to develop the c8-bishop outside the pawn chain, either to g4 (the Keres System, e.g. 1.Nf3 d5 2.g3 Nf6 3.Bg2 c6 4.0-0 Bg4) or to f5 (giving a reversed London System).» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>
- «Black can also develop along the lines typically adopted by White in the King's Indian Defence: e.g. 1.Nf3 d5 2.g3 c5 3.Bg2 Nc6 4.0-0 e5 5.d3 Nf6 (the Reversed King's Indian).» — <https://en.wikipedia.org/wiki/King's_Indian_Attack>

## Petrov's Defense

**Il Bianco.** Il Bianco di solito prende con 3. Cxe5 il pedone rimasto indifeso; spesso ne segue un cambio dei pedoni centrali.

- «White's typical plan is to attack the centre, usually leading to a trade of pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>
- «As Black didn't defend their pawn, White takes it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>

**Il Nero.** Invece di difendere e5 il Nero contrattacca il pedone e4; dopo 3. Cxe5 se lo riprende, ma solo dopo aver scacciato il cavallo con 3…d6.

- «Rather than defend e5, Black counterattacks e4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>
- «The best line is 3...d6, chasing White's knight away, after which 4...Nxe4 is safe because if 5. Qe2 Qe7 defends the knight.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>

**Errore.** Dopo 3. Cxe5 riprendere subito con 3…Cxe4 è pericoloso: su 4. De2 la ritirata 4…Cf6 perde la donna per 5. Cc6+, sulla colonna e aperta.

- «Black can recover it, but not immediately on account of dangerous tactics resulting from 3...Nxe4!? 4. Qe2!, exploiting the open e-file (including the famous trap, 4...Nf6?? 5. Nc6+ winning the queen).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nf6>

## Semi-Slav Defense

**Il Bianco.** Il Bianco deve rispondere alla minaccia sul pedone c4: sceglie tra 5. Ag5, un sacrificio di pedone dal gioco tagliente, e la più tranquilla 5. e3.

- «About 80% of games continue 5.Bg5 or 5.e3: the former constitutes a sharp pawn sacrifice, while the latter restricts the dark-squared bishop from its natural development to g5.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «5. e3 leads to calmer, more positional variations.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6>

**Il Nero.** Il Nero minaccia di prendere in c4 e tenere il pedone con b5; lascia l’alfiere c8 dietro i pedoni e conta di liberarlo con la spinta in e5 o in c5.

- «Black is threatening to capture the white pawn on c4 and hold it with ...b7–b5. White can avoid this in a number of ways.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>
- «Black willingly keeps the light-squared bishop behind the pawn-chain, intending to free it later with either the e5 or c5 pawn breaks.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...c6/3._Nc3/3...Nf6/4._Nf3/4...e6>

**Errore.** 5. Af4 è considerata imprecisa: il Nero prende con 5…dxc4 e ottiene una posizione favorevole.

- «5.Bf4 is considered somewhat inaccurate, as 5...dxc4 is favorable for Black.» — <https://en.wikipedia.org/wiki/Semi-Slav_Defense>

## Catalan Opening

**Il Bianco.** Con 3. g3 il Bianco porta l’alfiere in g2 e preme sull’ala di donna lungo la grande diagonale; per aprirla è disposto a lasciare il pedone c4.

- «This places pressure mainly on the queenside while hoping to keep the white king safe in the long-term.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «The c4-pawn is left vulnerable, however. White aims to sacrifice this pawn in exchange for opening up the h1–a8 diagonal, making the g2-bishop a very active piece.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «In the Open Variation, Black takes the pawn on c4. This gives White strong pressure on Black's queenside, thanks to the fianchettoed bishop on g2.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._g3>

**Il Nero.** Il Nero può prendere in c4 e poi tenere il pedone oppure restituirlo per liberare il gioco; se non prende, resta solido ma per un po' ha poco spazio.

- «in the Open Catalan, Black plays ...dxc4 and can either try to hold on to the pawn with ...b5 or give it back for extra time to free their game. In the Closed Catalan, Black does not capture on c4; their game can be somewhat cramped for a while, but is quite solid.» — <https://en.wikipedia.org/wiki/Catalan_Opening>

**Errore.** Nella Catalana aperta con 5…a6 e 6…Cc6, dopo 7. e3 la spinta immediata 7…b5 perde per 8. Ce5, un attacco di scoperta.

- «After 6.0-0, Black's usual move is 6...Nc6 (6...b5 is the main alternative), aiming to consolidate with ...Rb8, ...b5, ...Bd7.» — <https://en.wikipedia.org/wiki/Catalan_Opening>
- «The immediate 7...b5? loses to 8.Ne5 (an example of a discovered attack); Black's two responses are instead 7...Rb8 and 7...Bd7.» — <https://en.wikipedia.org/wiki/Catalan_Opening>

## Dutch Defense

**Il Bianco.** Il Bianco di solito mette l’alfiere in g2, il cavallo in f3, arrocca corto e spinge in c4; la mossa più giocata è 2. g3.

- «White's main approach against the Dutch is a set-up with Bg2, Nf3, short castling, and c4 by one of a number of move orders. 2. g3 is the main move, though 2. c4 or 2. Nf3 are also common and usually transpose.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>

**Il Nero.** Con 1…f5 il Nero controlla la casa e4 con un pedone laterale e prepara un attacco sul lato di re, al prezzo di indebolire la diagonale e8-h5.

- «Black's 1...f5 stakes a claim to the e4-square and envisions an attack in the middlegame on White's kingside; however, it also weakens Black's kingside to some extent, especially on the e8–h5 diagonal.» — <https://en.wikipedia.org/wiki/Dutch_Defence>
- «Black controls the central e4 square with their flank f-pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5>

**Errore.** Contro 2. Ag5 non bisogna inseguire l’alfiere fino a prenderlo: dopo 5. e3 la presa 5…fxg3 permette 6. Dh5 matto.

- «3. Bh4 g5, and though it may appear that Black will trap White's bishop with ...f4, in fact White lays a sly trap of their own: 4. Bg3 f4? 5. e3! fxg3?? 6. Qh5#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...f5/2._Bg5>

## Queen's Gambit Accepted

**Il Bianco.** Il Bianco occupa il centro che il Nero gli ha ceduto e riprende il pedone con calma: 3. Cf3 impedisce la spinta in e5, poi l’alfiere prende in c4.

- «As Black's 2...dxc4 surrenders the centre, White will try to seize space in the centre and use it to launch an attack on Black's position.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Accepted>
- «3.Nf3 prevents Black from striking at the centre with ...e5, a common third move for Black after 3.e4 and 3.e3. White delays measures to regain the pawn for the moment; the recovery of the pawn will usually be done through 4.e3 and 5.Bxc4.» — <https://en.wikipedia.org/wiki/Queen's_Gambit_Accepted>

**Il Nero.** Il Nero non cerca di tenere il pedone: usa il tempo che il Bianco spende per riprenderlo per attivare i pezzi e preparare la spinta in c5 o in e5.

- «Black does better not to hold on to the pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...dxc4>
- «Black's biggest concern is to take advantage of the time it takes White to recover the pawn to get the pieces active and prepare for key pawn breaks in the center (usually ...c5 or ...e5).» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...d5/2._c4/2...dxc4>

**Errore.** Dopo 3. e3 difendere il pedone con 3…b5 è un errore: il Bianco attacca con 4. a4 e, se il Nero riprende in b5 con 5…cxb5, 6. Df3 vince un pezzo.

- «After 3.e3, Black defends the pawn with 3...b5?, after 4.a4 c6 5.axb5 cxb5??, the a8–h1 diagonal is fatally weakened and 6.Qf3 Nc6 (preventing 7.Qxa8) 7.Qxc6 wins a minor piece.» — <https://en.wikipedia.org/wiki/Queen's_Gambit>

## Scandinavian Defense

**Il Bianco.** Il Bianco prende quasi sempre con 2. exd5; se il Nero riprende di donna, 3. Cc3 sviluppa un pezzo e guadagna un tempo attaccandola.

- «2. exd5 is almost always played. It's in White's interest to trade pawns.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>
- «Developing one's queen too early makes it a vulnerability, and White can develop 3. Nc3 while gaining tempo on it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>

**Il Nero.** Il Nero attacca subito il pedone e4 per aprire il gioco e togliere al Bianco il centro di pedoni, anche a costo di perdere qualche tempo.

- «They are determined to disrupt White's centre and immediately open up the board, even if they have to give up their own hopes of big centre and some tempo to do it.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...d5>
- «The goal of the Scandinavian is to prevent White from controlling the center of the board with pawns, effectively forcing an open game.» — <https://en.wikipedia.org/wiki/Scandinavian_Defense>

**Errore.** Dopo 3. Cc3 lo scacco 3…De6+ per poi andare a caccia del pedone g2 costa caro: dopo 5…Dxg2 il Bianco è molto più avanti nello sviluppo.

- «3...Qe6+?! is sometimes played with the idea of 4.Be2 Qg6? (4...g6 is better), attacking White's g2 pawn; however, after 5.Nf3 Qxg2 6.Rg1 Qh3 7.d4, White's massive lead in development far outweighs Black's extra pawn.» — <https://en.wikipedia.org/wiki/Scandinavian_Defense>

## Bogo-Indian Defense

**Il Bianco.** Il Bianco para lo scacco con 4. Ad2, che attacca l’alfiere b4, oppure con 4. Cbd2, per prendersi l’alfiere in cambio del cavallo o costringerlo a ritirarsi.

- «4.Bd2 is the most common line; the bishop on b4 is now threatened and Black must decide how to meet this threat.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>
- «4.Nbd2 is an alternative aiming to acquire the bishop for the knight or forcing Black's bishop to retreat.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>

**Il Nero.** Con 3…Ab4+ il Nero sviluppa l’alfiere con scacco e punta a una posizione solida; dopo 4. Ad2 si arriva spesso a cambi di pezzi e a un gioco pari.

- «If instead White decides to block the check with Bd2, the resulting complications are likely to cause an exchange of pieces. Positions tend to be roughly equal, with trades (and, consequently, draws) being very common.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...e6/3._Nf3/3...Bb4>
- «The Bogo-Indian Defence is a solid alternative to the Queen's Indian, into which it sometimes transposes.» — <https://en.wikipedia.org/wiki/Indian_Defence>

**Errore.** Trappola Monticelli: dopo 9…Cxc3 il Bianco non riprende ma gioca 10. Cg5, che minaccia il matto in h7 e l’alfiere b7; il Nero perde la qualità, con qualche compenso.

- «This opening can sometimes give rise to the Monticelli Trap.» — <https://en.wikipedia.org/wiki/Bogo-Indian_Defence>
- «1.d4 Nf6 2.c4 e6 3.Nf3 Bb4+ 4.Bd2 Bxd2+ 5.Qxd2 b6 6.g3 Bb7 7.Bg2 O-O 8.Nc3 Ne4 9.Qc2 Nxc3 10.Ng5» — <https://en.wikipedia.org/wiki/Monticelli_Trap>
- «White threatens mate with 11.Qxh7# as well as 11.Bxb7 winning a bishop and a rook. After either 10...Ne4 11.Bxe4 or 10...Qxg5 11.Bxb7, Black loses the exchange, but obtains compensation in the form of one or more pawns and possibly a weakened white king.» — <https://en.wikipedia.org/wiki/Monticelli_Trap>

## Trompowsky Attack

**Il Bianco.** Con 2. Ag5 il Bianco si prepara a cambiare l’alfiere per il cavallo f6, doppiando i pedoni neri, ed evita la vasta teoria delle difese indiane.

- «White prepares to exchange the bishop for Black's knight, inflicting doubled pawns upon Black in the process.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>
- «By playing 2.Bg5, White sidesteps immense bodies of opening theory of various Indian Defences like the Queen's Indian, King's Indian, Nimzo-Indian, as well as the Grünfeld Defence.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>

**Il Nero.** La risposta più giocata è 2…Ce4: il cavallo attacca l’alfiere e il Nero cerca di tenerlo in e4, o di ottenere una concessione prima di ritirarlo.

- «2...Ne4 is the most common reply. Black violates an opening principle ("Don't move the same piece twice in the opening"), but attacks White's bishop, forcing it to either move again or be defended.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>
- «In this case, Black will try to maintain the knight on e4, or at least gain a concession before retreating it.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>

**Errore.** Dopo 2…Ce4 difendere l’alfiere con 3. Cf3 è un errore: il Nero cambia in g5 e con 4…e5 attacca il cavallo, e il centro bianco si dissolve.

- «3.Nf3? is rarely seen except among amateurs; after 3...Nxg5 4.Nxg5 e5! Black regains the lost time by the discovered attack on the knight; White's centre is liquidated and White has no compensation for the bishop pair.» — <https://en.wikipedia.org/wiki/Trompowsky_Attack>

## Scotch Game

**Il Bianco.** Con 3. d4 il Bianco apre subito il centro: vuole cambiare il proprio pedone d con il pedone e del Nero e prendere il sopravvento al centro.

- «With this aggressive pawn advance, White looks to open up the centre.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._d4>
- «White aims to dominate the centre by exchanging the d-pawn for Black's e-pawn.» — <https://en.wikipedia.org/wiki/Scotch_Game>

**Il Nero.** Il Nero prende quasi sempre con 3…exd4, perché non ha un buon modo di tenere il pedone in e5; dopo 4. Cxd4 le sue mosse principali sono 4…Ac5 e 4…Cf6.

- «Black usually plays 3...exd4, as there is no good way to maintain the pawn on e5.» — <https://en.wikipedia.org/wiki/Scotch_Game>
- «In the main line after 4.Nxd4, Black has two major options. 4...Bc5 and 4...Nf6 are best regarded, seen as offering Black good chances for an equal game.» — <https://en.wikipedia.org/wiki/Scotch_Game>

**Errore.** Dopo 4…Ac5 e 5. Ae3 la mossa 5…Cf6 perde un pezzo: il Bianco cambia i cavalli con 6. Cxc6 e poi prende l’alfiere in c5.

- «Black must avoid 5...Nf6?? as 6.Nxc6 followed by 7.Bxc5 wins the bishop.» — <https://en.wikipedia.org/wiki/Scotch_Game>
- «5.Be3 reinforces the knight on d4, and threatens to win a piece with Nxc6 (attacking Black's queen and uncorking a discovered attack on Black's bishop).» — <https://en.wikipedia.org/wiki/Scotch_Game>

## Alekhine Defense

**Il Bianco.** Il Bianco risponde di solito 2. e5: scaccia il cavallo e prende spazio, ma deve pesare ogni altra spinta di pedone contro lo sviluppo dei pezzi.

- «White takes more space and kicks Black's knight, usually to d5. White is able to keep taking space in the centre: they must weigh taking more space against developing their minor pieces.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>

**Il Nero.** Il Nero attacca e4 per invitare i pedoni bianchi ad avanzare: conta di attaccare più tardi un centro spinto troppo avanti.

- «The main idea of the Alekhine is to provoke White to advance and push pawns, which Black can pick at later.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>
- «Meanwhile, Black hopes that White's pawn centre will be overextended and so possible to exploit later in the game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...Nf6>

**Errore.** Nella linea con 4. Ac4, dopo il cambio dei pedoni in e5 la ritirata 5…Cb6 perde la donna per 6. Axf7+.

- «Balogh Variation: 3.d4 d6 4.Bc4» — <https://en.wikipedia.org/wiki/Alekhine's_Defence>
- «The line contains some traps that can snare the unwary. For example, 4...dxe5 5.dxe5 Nb6?? loses the queen to 6.Bxf7+!» — <https://en.wikipedia.org/wiki/Alekhine's_Defence>

## Hungarian Opening

**Il Bianco.** Con 1. g3 il Bianco prepara l’alfiere in g2, che preme sul centro e sul lato di donna nero; spesso prosegue con il cavallo in f3 e l’arrocco corto.

- «This move doesn't immediately influence the center, but White prepares to fianchetto the Bishop to g2, which does.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «The move 1. g3 has many long term prospects of applying pressure on the center and Black's queenside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>
- «When playing this opening, White will often adopt the King’s Indian Attack (or Barcza System), with a Bishop on g2, a Knight on f3, and kingside castling.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>

**Il Nero.** Il Nero può mettere subito un pedone al centro, con 1…d5 oppure con 1…e5, e guadagnare spazio.

- «Black has plenty of responses, the most popular of which being moves like 1…d5 or 1…e5, which place a pawn in the center and gain space.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._g3>

## Réti Opening

**Il Bianco.** Con 2. c4 il Bianco attacca il pedone d5 dal lato senza impegnare i pedoni centrali; spesso mette gli alfieri in fianchetto e tiene di riserva la spinta in d4.

- «White attacks Black's pawn from the flank.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>
- «without having committed a centre pawn, White can choose between different setups depending on the scenario. They can play in true hypermodern fashion, fianchettoing both bishops and maximising piece play.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...d5/2._c4>
- «Finally, White still retains the option of d2-d4, transposing back into a 1. d4 opening.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._Nf3/1...d5/2._c4>

**Il Nero.** Il Nero ha tre risposte: difendere d5 con 2…e6 o 2…c6, avanzare con 2…d4, che tiene chiuso il gioco, oppure prendere con 2…dxc4, che lo apre.

- «If Black defends the pawn with 2...c6 or 2...e6, this transposes to the English Opening. Thus, the two main independent lines of the Réti begin with either Black pushing by with 2...d4, keeping the game closed, or capturing with 2...dxc4, opening the game.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>

**Errore.** Dopo 2…dxc4 non conviene difendere il pedone con 3…b5: il Bianco risponde 4. a4 e ottiene una posizione superiore.

- «If Black takes the pawn, then in the same manner as the QGA, 3.e3 or 3.e4 regains the pawn with a slight advantage to White, as Black is left somewhat undeveloped.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>
- «Trying to protect the pawn with 3...b5?! allows 4.a4! leaving White with a superior position.» — <https://en.wikipedia.org/wiki/R%C3%A9ti_Opening>

## Benko Gambit

**Il Bianco.** Il Bianco di solito accetta il pedone con 4. cxb5: rifiutarlo lascia al Nero la spinta in b4, che guadagna spazio sull’ala di donna e toglie case al cavallo.

- «Black offers White the b pawn. Declining comes with disadvantages so White usually accepts it, at least for now.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>
- «Generally, declining at this stage is suboptimal because it allows Black to play ...b4!, expanding on the queenside and controlling a3 and c3, where White's knight would like to develop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5>

**Il Nero.** Con 3…b5 il Nero offre un pedone per aprire le colonne a e b alle sue torri e tenere a lungo sotto pressione l’ala di donna del Bianco.

- «Black sacrifices a pawn for enduring queenside pressure.» — <https://en.wikipedia.org/wiki/Benko_Gambit>
- «Black's idea is long term positional pressure: they offer a pawn in the hope of opening the b and a files for their rooks and a single kingside pawn island.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5>

**Errore.** Dopo 4. cxb5 lo scacco 4…Da5+ non recupera il pedone: 5. Cc3 para lo scacco e difende b5.

- «Note that 4...Qa5+? does not recover the pawn as 5. Nc3 interposes check and defends b5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5/4._cxb5>

## Three Knights Opening

**Il Bianco.** Con 3. Cc3 il Bianco sviluppa prima i cavalli, sulle case dove li vorrebbe comunque, secondo la regola «cavalli prima degli alfieri».

- «White prioritises development of their knights, sticking to the maxim to develop "knights before bishops," with the idea that they will always want to place Nc3 and Nf3, so why not play those moves first?» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>

**Il Nero.** Il Nero di solito sviluppa a sua volta il cavallo con 3…Cf6 ed entra nella Partita dei quattro cavalli: gli altri modi di rompere la simmetria attirano poco.

- «Black usually develops their knight next, too, and the best place for that is 3...Nf6, entering the quiet but respectable Four knights game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>
- «it is surprisingly forcing simply because none of the ways to break symmetry are very appealing.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>

**Errore.** Sviluppare l’alfiere con 3…Ac5 permette 4. Cxe5: se il Nero riprende con 4…Cxe5, la forchetta 5. d4 recupera il pezzo.

- «3...Bc5 allows 4. Nxe5, the centre fork trick. Black's knight was not really defending the e5 pawn because after 4...Nxe5 5. d4! wins back the material with a fork. Black isn't down material, but it's a small positional mistake.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3>

## Four Knights Game

**Il Bianco.** Il Bianco sceglie di solito tra 4. Ab5, che sviluppa l’alfiere e preme sul centro, e 4. d4, che apre il centro come nella Scozzese.

- «by far the main tries are 4. Bb5, developing the bishop and pressuring the centre, and 4. d4, opening the centre and transposing into a variation of the Scotch game.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>

**Il Nero.** Il Nero ha una posizione simmetrica e tranquilla; contro 4. Ab5 le sue risposte principali sono 4…Ab4 e 4…Cd4.

- «The position is now completely symmetrical, leading to a somewhat drawish position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>
- «The Four Knights often leads to quiet positional play and has a drawish reputation, though there are also sharp variations.» — <https://en.wikipedia.org/wiki/Four_Knights_Game>
- «The two main lines are 4...Bb4 and 4...Nd4.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>

**Errore.** Giocare 4. Ac4 permette 4…Cxe4: se il Bianco riprende con 5. Cxe4, la forchetta 5…d5 recupera il pezzo e lascia al Nero il controllo del centro.

- «allows 4...Nxe4! and a centre fork trick. White can navigate it without losing material, 5. Nxe4 d5 6. Bd3 dxe4 7. Bxe4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>
- «but allows Black a free hand and control of the centre behind e5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Nc3/3...Nf6>
- «A further possibility is 4.Bc4, popular in the 1880s, though this line is regarded as inferior according to Pinski, and an outright mistake by International Master Larry D. Evans.» — <https://en.wikipedia.org/wiki/Four_Knights_Game>

## Benko Gambit Accepted

**Il Bianco.** Il Bianco tiene il pedone in più con 5. bxa6 e deve risolvere lo sviluppo dell’alfiere f1; il suo piano è la spinta in e5 con attacco sull’ala di re.

- «5. bxa6 fully accepts the Benko gambit. This consolidates White's material lead.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5/4._cxb5/4...a6>
- «First, White, who is already behind in development, must solve the problem of developing the f1-bishop.» — <https://en.wikipedia.org/wiki/Benko_Gambit>
- «Il piano del Bianco, vista anche la disposizione dei pedoni del Nero, è quello di riuscire a pervenire alla spinta di rottura e4-e5 e di scatenare un attacco sull'ala di re.» — <https://it.wikipedia.org/wiki/Gambetto_Benko>

**Il Nero.** Il Nero, con un pedone in meno, si sviluppa in fretta, controlla la grande diagonale scura e preme sulle colonne a e b; il compenso dura fino al finale.

- «Apart from this, Black also obtains fast development, good control of the a1–h8 diagonal, and can exert pressure down the half-open a- and b-files whereby White's a- and b-pawns can become vulnerable. These benefits can last well into the endgame» — <https://en.wikipedia.org/wiki/Benko_Gambit>

**Errore.** Nella variante con 5. Cc3, dopo 7. Cb5 il pedone e4 non si prende: a 7…Cxe4 segue 8. De2, e se il cavallo torna con 8…Cf6 arriva 9. Cd6 matto.

- «5. Nc3, the Zaitsev system, is a sharp alternative. This allows 5...axb5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5/4._cxb5/4...a6>
- «6...b4 7. Nb5 is the Nescafé frappé attack (yes, really), which sets a cunning trap. Did White just blunder their e-pawn? 17...Nxe4? 8. Qe2! Nf6?? 9. Nd6#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._c4/2...c5/3._d5/3...b5/4._cxb5/4...a6>

## Nimzo-Larsen Attack

**Il Bianco.** Con 1. b3 il Bianco porta l’alfiere in b2: da lì lotta per le case centrali e punta al lato di re nero, lasciando al Nero il centro di pedoni per poi attaccarlo.

- «1. b3 prepares to fianchetto the queen's bishop to b2, where it will fight for the central squares and point towards Black's kingside.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>
- «The main choice has been to proceed in true hypermodern style, allowing Black to form a classical e5/d5 pawn centre that White will then undermine.» — <https://en.wikipedia.org/wiki/Nimzowitsch%E2%80%93Larsen_Attack>

**Il Nero.** Il Nero prende il centro con i pedoni: la risposta più giocata è 1…e5, che limita l’alfiere in b2 e prepara un centro con i pedoni d ed e.

- «This allows Black to seize the centre with a pawn themselves, which they usually choose to do with either 1...e5 or 1...d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>
- «1...e5, the modern variation, is Black's most ambitious and common response to 1. b3, occurring in about 45% of games. Black usually limits the scope of White's bishop and gets a big centre with both d and e pawns after 2. Bb2 Nc6 3. e3 d5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>

**Errore.** Dopo 1…Cf6 e 2…g6 il Bianco può spingere 3. e4: il pedone non si prende, perché 3…Cxe4 apre la diagonale e 4. Axh8 cattura la torre.

- «However, if Black does play g6 after 2. Bb2, White can play 3. e4!, threatening to kick the knight on f6. 3...Nxe4?? loses to 4. Bxh8.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._b3>

## Bishop's Opening

**Il Bianco.** Con 2. Ac4 il Bianco controlla d5 e preme su f7; non avendo ancora sviluppato il cavallo in f3, può ancora spingere il pedone f.

- «White develops their bishop to increase control over d5 and pressure f7, the weakest pawn in Black's position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «by not having played Nf3 yet, White retains the option of f4» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>

**Il Nero.** Il pedone e5 non è attaccato e il Nero ha più scelta: le mosse principali sono 2…Cf6, che attacca il pedone e4, e 2…Ac5.

- «White has not threatened Black's e5 pawn, so Black is afforded flexibility in their reply. The main moves are 2...Nf6 or 2...Bc5.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «and Black attacks White's e pawn.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>

**Errore.** Dopo 2…Ac5 il Bianco può giocare 3. Dh5 e minacciare il matto in f7: il Nero para sia il matto sia la presa in e5 con 3…De7.

- «In amateur games, 3. Qh5 or 3. Qf3 may follow, expecting that Black will allow Qxf7#.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Bc4>
- «In the continuation 2...Bc5 (the Classical Defense) 3.Qh5, Black can defend against both scholar's mate and the threatened 4.Qxe5+ with 3...Qe7, intending to gain a tempo later with 4...Nf6.» — <https://en.wikipedia.org/wiki/Scholar's_mate>

## Vienna Game

**Il Bianco.** Il Bianco sviluppa il cavallo di donna senza chiudere il pedone f: l’idea originaria è spingerlo di due passi per attaccare il pedone e5.

- «White's wish is to advance the f-pawn two squares to remove Black's powerful e5 pawn and strike at the heart of their position.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3>
- «The original idea behind the Vienna Game was to play a delayed King's Gambit with f4, but in modern play White often adopts a more quiet approach, such as by playing 3.Bc4 or 3.g3.» — <https://en.wikipedia.org/wiki/Vienna_Game>

**Il Nero.** Il Nero di solito sviluppa un cavallo: con 2…Cf6 si prepara a rispondere alla spinta del pedone f con la controspinta in d5.

- «The most common reply as it prepares to counter f4 with d5, adding to the equation another variable for White to keep track of.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nc3>
- «Black's most common response is 2...Nf6, which usually continues with 3.f4, 3.Bc4, 3.g3, or 3.Nf3.» — <https://en.wikipedia.org/wiki/Vienna_Game>

**Errore.** Dopo 2…Cf6 e 3. f4 il Nero non deve prendere il pedone: su 3…exf4 il Bianco gioca 4. e5 e il cavallo deve tornare in g8.

- «Black should not capture the pawn as 3...exf4 4.e5 forces Black to retreat with 4...Ng8 (4...Qe7 is even weaker and can be met with 5.Qe2, forcing 5...Ng8).» — <https://en.wikipedia.org/wiki/Vienna_Game>

## Yusupov-Rubinstein System

**Il Bianco.** Con 3. e3 il Bianco si schiera come nel sistema Colle: alfiere in d3 e spinta in e4 preparata con calma; l’alfiere scuro può andare in fianchetto dopo la spinta in b3.

- «3. e3, like the Colle, is called the Yusupov-Rubinstein system.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3>
- «White opts for the Colle System, a system opening where their main idea is to prepare an eventual e4 pawn-break.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «The traditional Colle is characterized by the upcoming moves Bd3, c3 and Nbd2.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «The dark-squared bishop is quite passive in the Colle system, so instead of playing c3, White can play b3, preparing to fianchetto the bishop.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>

**Il Nero.** Il Nero sceglie liberamente lo schieramento, perché le mosse del Bianco sono prevedibili; con quello dell’Ovest-Indiana mina il centro e attacca sull’ala di donna.

- «Since White's next few moves are fairly predictable, Black can choose their own set-up quite freely.» — <https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._d4/1...Nf6/2._Nf3/2...d5/3._e3>
- «One of the most dynamic is to aim for a Queen's Indian Defense setup. White's pawn push to e4 slashes at empty space, while Black's pieces are poised to undermine White's centre and attack the queenside.» — <https://en.wikipedia.org/wiki/Colle_System>
