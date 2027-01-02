# Costruisci "Scacchi", il mio client personale per Lichess in 21:9

Sei il lead designer e lead developer di questo progetto. Lavori nella repository `scacchi`. Il risultato è una web app seria e rifinita, pubblicata su GitHub Pages, che uso solo io, sul mio PC con monitor ultrawide 21:9.

Rispondimi e scrivi l'interfaccia **in italiano**. Codice, nomi di file e commit in inglese.

## 1. Prima di scrivere codice

Leggi, in quest'ordine:

1. `CLAUDE.md`: le regole permanenti.
2. `riferimento/nuovo-stile/`: il prototipo dell'interfaccia, **riferimento per l'estetica**. Aprilo in un browser a 2560×1080 e **usalo**: passa tra le sezioni, avvia una partita, lancia Geniale. Le schermate già catturate sono in `schermate/`. Non è codice da copiare.
   `riferimento/mockup/` è il prototipo precedente: resta il riferimento per il **comportamento** delle sezioni che `nuovo-stile` non mostra (allenamento, aperture, osserva) e per gli effetti della scacchiera, non più per l'aspetto. Usa un avversario finto, dati di esempio, risorse caricate da altri siti e qualche animazione poco efficiente.
3. Le skill in `.claude/skills/`. Caricale quando tocchi l'argomento:

| Skill | Quando |
|---|---|
| `lichess-api` | login, partite, puzzle, aperture, studi, finali |
| `fair-play` | qualsiasi aiuto al giocatore, prima di scriverlo |
| `animazioni` | tutto ciò che si muove |
| `layout-21-9` | ogni schermata |
| `analisi` | l'analisi di Lichess o di Stockfish nel browser, giudizi, frasi, Rivedi |
| `allenatore` | esercizi dai miei errori, puzzle, finali, tempo, le tue aperture e come impararle, tre vie |
| `controllo-qualita` | alla fine di ogni fase |

Se sono installati, usa anche `frontend-design` per l'interfaccia, `chrome-devtools-mcp` per vedere l'app e misurare le prestazioni, `typescript-lsp` e `code-review`. Se mancano, dimmelo in una riga e vai avanti.

Poi scrivimi un piano breve per la fase 0 e parti. Fammi domande solo se una risposta diversa cambierebbe davvero quello che costruisci.

## 2. Cosa costruiamo

Lichess è gratuito e ottimo, ma è pensato per schermi normali e tratta ogni partita da sola. Questo client ha due vantaggi, e ogni scelta deve servirne almeno uno:

- **Usa davvero il 21:9.** Lo spazio ai lati mostra cose che servono insieme alla scacchiera, senza cambiare pagina.
- **È un allenatore costruito sulle mie partite.** Non mi mostra solo cosa ho sbagliato: me lo fa riprovare finché non lo sbaglio più.

L'uso principale è **imparare**. Giocare serve a produrre il materiale da cui imparare. Il cerchio di ogni giorno è **gioco → rivedo → mi alleno → rigioco**, e ogni schermata porta alla successiva con un solo gesto.

### Da dove vengono gli scacchi

**I dati vengono da Lichess; l'analisi di una partita si fa dentro l'app.** Partite, puzzle, aperture (nomi, linee, conteggi), finali e tornei li dà Lichess. Ciò che tengo io delle aperture (preferite, stato, gruppi, calendario) sta nel browser. Una partita che Lichess non ha analizzato la analizza **Stockfish nel browser** (versione piccola, un thread, più worker), **solo a partita finita**. Se Lichess l'ha già analizzata, valgono le sue valutazioni. Probabilità di vittoria e precisione usano le formule di Lichess; il giudizio di una mossa usa le soglie dell'app sui punti di probabilità persi, e si ricalcola quando si legge la partita.

Niente intelligenza inventata: nessuna classificazione nostra oltre alle regole scritte nelle skill, nessun riconoscimento di forchette o inchiodature, nessun testo generato da un'AI, nessuna causa o intenzione. `chessops` serve per le regole. Durante una partita il motore non esiste (skill `fair-play`).

**Nessuna azione principale porta fuori dall'app**, tranne l'accesso.

| Mi serve | Lo dà Lichess |
|---|---|
| Valutazioni, errori, mossa consigliata, linea | campo `analysis` delle partite già analizzate; per le altre, Stockfish nel browser |
| Precisione, anche per fase | `accuracy=true` nell'esportazione |
| Fasi della partita | `division` |
| Tempi per mossa | `clocks`, in centesimi di secondo |
| Valutazione di una posizione comune | `/api/cloud-eval`, poche alla volta |
| Esercizi e temi | `/api/puzzle/batch/{tema}` |
| Punti deboli | `/api/puzzle/dashboard/{giorni}` |
| Statistiche di apertura | `explorer.lichess.org`: `player`, `lichess`, `masters` |
| Finali perfetti | `tablebase.lichess.org`, fino a 7 pezzi |
| Catalogo delle aperture | `lichess-org/chess-openings` (CC0) e i conteggi dell'esploratore |
| Tornei | trasmissioni di Lichess |

Quando un dato manca, l'app lo dice. **Ogni frase che leggo deve essere vera e dimostrabile** con un dato dell'analisi o con le regole del gioco, e si vede sempre chi giudica («Analisi di Lichess», «Analisi di Stockfish»). Una conseguenza si dice solo se si ricava dalle regole e dalla linea del motore («Così perdi la torre»); piani e intenzioni mai.

## 3. Le sezioni

Menu verticale a sinistra: **Gioca, Rivedi, Allenati, Aperture, Osserva, Aspetto**.

### Gioca
- Partite vere su Lichess: avversario casuale (Rapid, Classical, corrispondenza), sfida a un amico e computer di Lichess (anche Blitz).
- Accanto ai pezzi presi di chi è avanti c'è il vantaggio di materiale (+1, +3…), contato sui pezzi che stanno sulla scacchiera: non è un aiuto, è ciò che si vede.
- Tempi: Blitz `3+0`, `3+2`, `5+0`, `5+3`; Rapid `10+0` (predefinito), `10+5`, `15+10` e, più veloci, `8+0`, `7+2`, `5+5`; Classical `30+0`, `30+20`; più «Scegli tu minuti e secondi» (da 0 a 180 e da 0 a 180). La categoria è quella di Lichess: secondi iniziali + 40 × incremento (Bullet sotto 180, Blitz fino a 479, Rapid fino a 1499, poi Classical). Avversario casuale solo Rapid e Classical; amico e computer da Blitz in su; Bullet mai. Fino a quattro tempi preferiti, per account, in alto e grandi. Classificata o Amichevole. La corrispondenza arriva con la sua scrivania.
- Una ricerca classificata, con variante normale, colore casuale e uno di questi tempi, viene offerta anche al gruppo dell'accoppiamento rapido di Lichess: per questo non si mandano `color` né `ratingRange`. Un'amichevole aspetta che qualcuno la scelga dalla lista e può volerci molto di più.
- **Pareti del tempo** (21:9): ai lati della scacchiera due pareti alte quanto lo schermo si svuotano con il tempo. Sotto il 10% diventano ambra. Le percepisco con la coda dell'occhio.
- Patta, abbandono, ripresa della mossa, premove, chat nascosta di default, riconnessione automatica.
- **Scrivania per corrispondenza** (21:9): tutte le partite in corso in fila, la più urgente per prima. Una si ingrandisce, accanto ha le aperture, che in corrispondenza sono ammesse. Valutazioni, tablebase e consigli no.
- A partita finita, l'azione principale è «Rivedi» e accanto resta «Un'altra 10+0». A fine revisione: «Allena questi errori», con il numero. A fine sessione: «Gioca».

### Rivedi
- Le mie Rapid e Classical, scaricate da Lichess e salvate in locale: prima le ultime 50, poi fino a 300 in sottofondo, poi solo le nuove.
- L'analisi è quella di Lichess, se c'è. Se manca parte da sola, lì: Stockfish nel browser, appena la partita finisce o la apro. La linea del vantaggio si disegna da sinistra a destra mentre il motore avanza, e intanto la partita si scorre. Nessuna finestra, nessun clic altrove.
- **Riepilogo:** si parte da risultato, precisione mia e sua e una frase che riassume; a destra «Com'è andata, fase per fase» (Apertura, Mediogioco, Finale): cosa ho fatto bene, cosa ho sbagliato, un solo esercizio per fase. I momenti più importanti, al massimo tre, sono tra i punti sbagliati e «Primo momento» li percorre.
- **Due scacchiere** (21:9): al centro la mossa giocata, a destra la linea dell'analisi che si muove da sola, una mossa alla volta.
- **Partita intera su una riga** (21:9): vantaggio, momenti e tempo pensato per ogni mossa, su tutta la larghezza.
- Giudizi: dai **punti di probabilità di vittoria persi** (fino a 2 Ottima, 5 Buona, 10 Imprecisione, 20 Errore, oltre Errore grave), sulle valutazioni di Lichess se ha analizzato la partita, altrimenti di Stockfish. In più Scacco matto, Da manuale (finché la posizione ha un nome tra le aperture) e «Era l'unica mossa possibile». Nessuna mossa resta senza spiegazione; «Come si decide?» spiega la tabella.
- **Etichette positive**, che Lichess non ha e che dà Stockfish, anche nelle partite analizzate da Lichess: La migliore (detta accanto alla mossa, senza interrompere), Grande mossa, e **Geniale, raro**, con la sua animazione completa. Le regole, contate e con test, stanno nella skill `analisi`.
- Rivedi si apre sull'ultima posizione e la partita torna indietro da sola fino al primo momento: «Qui.». Dopo un errore ogni posto risponde a una domanda: a sinistra cos'è successo, al centro la scacchiera recita cosa mi costa, a destra cosa dovevo giocare (**«Meglio 27. Af5»**, con la sua scacchiera). **«Prova qui»**: da ogni posizione sposto i pezzi e la valutazione di Stockfish si aggiorna; un gesto solo per tornare alla partita.
- Una frase per ogni mossa, tutta ricavata dai dati e sempre dal mio lato: «Eri in netto vantaggio (+3,5). Ora è in vantaggio l'avversario (−2,2). Meglio Af5.»
- **Trova la mossa**: torno a prima dell'errore e la cerco, con la linea nascosta. Una mossa diversa la guarda il motore: entro 2 punti dalla migliore «Va bene anche questa», altrimenti «C'è di meglio» con la risposta avversaria.

### Allenati
Il cuore del progetto. Si apre su **la sessione di oggi**: circa dieci minuti, al massimo 15 posizioni.
- **I miei errori:** gli Errori e gli Errori gravi delle mie partite diventano esercizi che ritornano dopo 1, 3, 7, 16 e 35 giorni finché non li so.
- **Puzzle di Lichess** sui temi dove rendo meno. Contano sul mio punteggio puzzle solo se accendo l'interruttore.
- **Le etichette si guadagnano anche qui:** Geniale (puzzle con sacrificio risolto al primo colpo), Grande mossa (puzzle 200 punti sopra di me), La migliore (trovo la mossa dell'analisi in un mio errore), Scacco matto. In un mio errore una mossa diversa la guarda il motore: «Va bene anche questa» vale come giusta.
- **Si riempie da sola:** quando l'app è ferma il motore analizza le ultime 20 partite rimaste senza analisi, una alla volta e con un solo worker (interruttore in Aspetto, spento sul telefono).
- **Finali perfetti:** posizioni celebri e finali delle mie partite; ogni casa d'arrivo si segna con l'esito della tablebase.
- **La coda scorre** (21:9): esercizio al centro, prossimi a destra, risolti a sinistra. Quando ne risolvo uno, tutta la fila avanza.
- **Dove perdo tempo:** tre domande, ognuna con un grafico semplice e una frase. Solo da 20 partite analizzate in su.

### Aperture
- **Tre vie** (21:9): sulla stessa posizione, tre colonne affiancate: io, i giocatori del mio livello, i maestri. Le stesse mosse stanno sulla stessa riga. «Ti stacchi qui» salta alla prima mossa che io gioco spesso e i maestri quasi mai.
- **Le tue aperture:** tre posti (col Bianco, col Nero contro 1. e4, col Nero contro 1. d4) e una sola azione principale, il prossimo passo. Un'apertura si impara in cinque passi brevi (l'idea, le prime mosse, se lui risponde diversamente, l'errore tipico, una partita di prova contro Stockfish nel browser); un passo senza contenuto vero non c'è.
- **Esplora:** le 3.865 aperture con nome di Lichess in 149 famiglie, una scacchiera per famiglia, da cercare per nome, codice ECO, mosse o posizione; preferite, stato e gruppi miei sotto «Le mie»; la scheda con le mie partite e le varianti. I testi sono fissi, scritti a mano con la fonte, per chi gioca da un mese. Gli Studi di Lichess non si usano più.

### Osserva
- **Parete delle partite** (21:9): un turno di un torneo trasmesso da Lichess, una partita grande e le altre in una griglia che riempie la larghezza. Un clic le scambia, con un solo movimento.
- Prima della parete, l'elenco: i turni in diretta, i prossimi con l'orario locale, quelli finiti da poco.
- Le scacchiere piccole fanno solo il movimento del pezzo, senza effetti. Una valutazione compare solo se arriva con i dati di Lichess. Da una partita finita si aprono le tre vie sulla sua apertura.

### Aspetto
- Come nel mockup: colori della scacchiera (predefiniti e liberi), set di pezzi, intensità delle animazioni, coordinate, suoni.
- **Colori dei pezzi:** sei coppie (Classico, Noce, Bordeaux, Notte, Ghiaccio, Ametista) e «Colori tuoi». Sempre una coppia chiara e scura; ogni disegno si ricolora per luminosità, mai riempito di una tinta; Classico è identico ai file.
- **Scorrimento delle mosse** (lenta, normale, veloce) si sceglie qui e solo qui.
- **Pezzi:** Merida (predefiniti), Novecento (`riferimento/pezzi/novecento/`, da non ridisegnare), Cburnett, Kosal, Chessnut.
- **Il pezzo in mano:** la casa di partenza si accende, il pezzo si alza appena premo e resta alzato finché è scelto, disegnato alla sua misura vera e con un'ombra che non costa nulla per fotogramma. Regole nella skill `animazioni`.
- **Quando lasci un pezzo:** Appoggio, Oscillazione (predefinita) o Rimbalzo. La mossa parte al rilascio, mai a fine animazione; una mossa con un effetto suo tiene il suo effetto. Tempi nella skill `animazioni`.
- **Suoni di concentrazione** generati nel browser: pioggia, rumore marrone, volume separato. Niente file esterni.
- **I miei dati:** esercizi e progressi stanno solo nel browser, e l'app lo dice. Si esportano in un file, si importano da un file dello stesso account, si cancellano con due pressioni. Nulla di tutto questo tocca Lichess.

**Niente musica nell'app.** Né Spotify (le sue regole per sviluppatori vietano i giochi e la sovrapposizione con altri suoni), né un lettore incorporato, né un link o un comando che la apra. La musica sta in un'altra finestra, che apro io: l'app deve restare perfetta quando gliela affianco. Vedi "Finestra affiancata" nella skill `layout-21-9`.

## 4. Estetica

Il riferimento è `riferimento/nuovo-stile/`. Dove contraddice il vecchio mockup, vale `nuovo-stile`. L'app deve sembrare il prodotto di un grande studio di design. In sintesi:

- **Scacchiera** verde `#739552` e crema `#ebecd0`. **Pezzi** Merida di `riferimento/pezzi/merida`, già con i toni giusti. La scacchiera e i suoi effetti non si toccano.
- **La scacchiera illumina la stanza.** Ai suoi lati esce una luce che dice sempre qualcosa: in Gioca è il tempo (una colonna per lato, alta quanto il tempo rimasto, più forte dal lato di chi muove, ambra sotto il 10%); in Rivedi ha il colore del giudizio, e con Geniale la stanza si spegne mentre il pezzo è sospeso e si accende all'impatto; altrove è una luce tenue del colore delle case. **Durante una partita dal vivo la luce mostra solo il tempo, mai la qualità di una mossa.**
- **Una sola scacchiera che viaggia.** Non sparisce mai quando cambia la sezione: si sposta e cambia misura in circa 600 ms, mentre i contenuti attorno si danno il cambio.
- **Un carattere, tre larghezze.** Mona Sans variabile, ospitato nella repo: largo (125%) per orologi, tempi di gioco e nome del giudizio, enorme, il protagonista; normale (100-112%) per testi e pulsanti; stretto (80-88%) per la notazione. Niente zeri barrati: negli orologi ogni cifra sta in una cella di larghezza fissa.
- Fondo `#0c0d0c`, testo `#f5f5ec`, secondario `#a3a79c`. L'azione principale ha il colore delle case chiare, con testo scuro: se cambio scacchiera, cambia tutta l'app.
- **Niente schede e riquadri.** I contenuti poggiano sul fondo e si organizzano con dimensione, spazio e qualche linea sottile. Hanno uno sfondo proprio solo i controlli.
- **Gerarchia forte:** in ogni schermata una cosa è grandissima e le altre sono tranquille. Le scelte si fanno con il testo grande, non con file di pulsanti uguali.
- Raggi diversi: circa 7 px la scacchiera, 14 px i controlli, 18 px l'azione principale.
- Icone Phosphor: contorno di base, piena quando attiva, sempre con l'etichetta.
- Barra a sinistra stretta, icona sopra e nome sotto; l'evidenziazione scorre da una voce all'altra. Le sezioni non ancora pronte restano nella barra, spente.
- Testi brevi e diretti: "Quanto tempo hai?", "Contro chi?". Niente titoli che ripetono il nome della sezione, niente etichette in maiuscolo.
- Movimento solo in risposta a un gesto: risposta entro 100 ms, controlli in 150-340 ms, curva `cubic-bezier(.2,.85,.2,1)`.
- Le sfumature sono ammesse dove sono luce. Non si animano: la luce è fatta di livelli già disegnati di cui cambia solo l'opacità. Niente emoji.
- Notazione italiana: C, A, T, D, R.

**Ho già scartato queste strade, non riproporle:** personaggi, pixel art, scenografie attorno alla scacchiera, stile fumetto, legno realistico, modelli 3D dei pezzi, aspetto da giocattolo. (Lo spessore in volo è un'altra cosa ed è ammesso: la sagoma piatta di sempre, a strati, solo mentre il pezzo è staccato dalla scacchiera.)

L'app deve sembrare fatta da un team che la usa ogni giorno. Prima di consegnare una schermata chiediti: potrebbe appartenere a un'app qualunque? Se sì, non è finita.

## 5. Interazione

- Ogni sezione risponde a una sola domanda: *cosa faccio adesso?* C'è un'azione principale evidente, le altre sono secondarie.
- Tutto si fa anche da tastiera. Frecce per le mosse (← → una mossa, ↑ ↓ prima e ultima posizione, uguali in partita, Rivedi, Aperture e Osserva; con Maiusc la seconda scacchiera di Rivedi), spazio per riprodurre o fermare, alla velocità scelta in Aspetto (lenta, normale, veloce), `F` per lo schermo intero, `Ctrl+K` per cercare comandi, sezioni, partite, avversari e aperture, `?` per l'elenco delle scorciatoie.
- Col tasto destro si disegna su ogni scacchiera grande: trascinando una freccia (a L per il cavallo), con un clic un cerchio, con Maiusc nel secondo colore; lo stesso gesto li toglie, un clic sinistro o una mossa li cancellano. Sono solo miei: non vanno a Lichess e l'app non ne disegna mai.
- Progetta sempre anche gli stati scomodi: primo avvio, vuoto, caricamento, errore, senza rete, limite di richieste raggiunto. Ogni messaggio dice cosa è successo e cosa posso fare.
- Risposta immediata al gesto: il pezzo si muove subito, la conferma del server arriva dopo. Se il server rifiuta, il pezzo torna indietro e mi dici perché.
- Accessibilità: contrasto AA, focus visibile, bersagli da almeno 44 px, `prefers-reduced-motion` rispettato, mosse annunciate ai lettori di schermo.

## 6. Tecnica

- **Vite, TypeScript in modalità strict, Svelte 5.** Verifica che le versioni siano compatibili tra loro prima di fissarle.
- **chessops** per regole, FEN, PGN e SAN.
- **Scacchiera nostra**, riscritta partendo dalle idee di `motore.js`: ci serve il controllo totale sulle animazioni.
- **Un solo motore:** Stockfish 19 a un thread (pacchetto `stockfish`, GPL v3), in due edizioni: la completa (99 MB) sul PC, la leggera (1,9 MB) sul telefono e finché la completa non è arrivata. Servito dal nostro sito e scaricato solo quando serve, mai durante una partita o una ricerca; in più worker, a nodi e mai a tempo. `npm run verify` controlla che nella build ci siano solo i suoi quattro file, che nessuno stia nella repo e che resti fuori dal codice dell'app (`tools/engine-check.mjs`).
- **IndexedDB** per partite, analisi, esercizi e risposte delle aperture, con versione dello schema e migrazioni. Se manca lo spazio l'app funziona lo stesso. Preferenze in `localStorage`.
- La lettura di PGN, ndjson e statistiche pesanti sta in un **worker**.
- **PWA** installabile, che si apre senza la barra del browser: in 21:9 l'altezza è preziosa.
- Nessun server, nessun tracciamento, nessuna risorsa caricata da altri domini, tranne le API di Lichess: `lichess.org`, `explorer.lichess.org` e `tablebase.lichess.org`. Il token va ai primi due, mai alla tablebase.

Struttura suggerita:

```
src/
  board/      scacchiera, effetti, input
  lichess/    login, coda delle richieste, stream, tipi
  review/     lettura dell'analisi, momenti, frasi
  engine/     Stockfish nel browser: worker, due passate, probabilità di Lichess e scala dei giudizi dell'app
  train/      esercizi, ripetizione nel tempo, puzzle, finali, statistiche
  openings/   catalogo, percorsi, scaffale, studio di una linea, partita di prova, tre vie
  watch/      trasmissioni
  demo/       il Lichess di esempio, con dati registrati dal vero
  store/      IndexedDB, preferenze
  views/      una cartella per sezione
  ui/         componenti e token di design
```

### Modalità demo, obbligatoria
Tu non puoi entrare nel mio account. Perciò tutto l'accesso a Lichess passa da un'interfaccia con due implementazioni: quella vera e una **demo** con dati registrati, attivabile con `?demo` e dal primo avvio. I dati della demo sono risposte vere di Lichess (partite analizzate, puzzle, aperture dei maestri, tablebase, una trasmissione), registrate con `tools/record-sample.mjs` e con i nomi dei giocatori sostituiti: anche in demo nessuna valutazione nasce da noi. Ogni funzione deve essere completa e verificabile in demo, compresa una partita intera con mosse dell'avversario, rete che cade ed errore 429. È così che controlli il tuo lavoro ed è così che provo le novità senza login.

Il codice vero si prova contro un **finto Lichess** (`e2e/fake-lichess.mjs`): la build di produzione, con la sua Content-Security-Policy, gira in Chromium con `lichess.org` mappato sull'indirizzo locale. Ogni funzione che parla con Lichess ha lì le sue prove, comprese rete che cade, 429 e ricarica a metà partita.

### GitHub Pages
- L'app vive in `https://<utente>.github.io/scacchi/`: percorso base corretto e navigazione con hash.
- Pubblicazione con GitHub Actions a ogni push su `main`, solo se passano controllo dei tipi, test e build.
- La repo è pubblica: **nessun token, mai**, nel codice, nei test o nei dati demo.
- Licenza GPL-3.0-or-later, il file `LICENSE` c'è già: la impongono chessops e i pezzi. Crea una pagina Crediti con autori e licenze, partendo da `riferimento/pezzi/CREDITI.md`.

## 7. Fluidità fino a 240 Hz

Il mio monitor è veloce e si deve vedere. A 240 Hz un fotogramma dura 4,17 ms.

- Le animazioni usano solo `transform` e `opacity`, con Web Animations API o CSS, così le esegue il compositor alla frequenza del monitor.
- Niente durate contate in fotogrammi, niente `setInterval` per muovere le cose, niente limiti a 60.
- Durante un'animazione il thread principale resta libero: lettura di PGN e ndjson e calcoli pesanti stanno in un worker.
- Il pezzo trascinato segue il cursore senza ritardo visibile.
- Ogni animazione si può interrompere: una mossa nuova non aspetta mai la fine dell'effetto precedente.

I dettagli e i tempi esatti degli effetti sono nella skill `animazioni`.

## 8. Fasi

Lavora una fase alla volta, su un branch, con commit piccoli. Alla fine di ogni fase: esegui `controllo-qualita`, apri una pull request, poi **fermati** e scrivimi in poche righe cosa c'è di nuovo, tre cose da provare sul mio monitor e cosa non sei riuscito a verificare. Riparti dopo il mio ok.

| Fase | Contenuto | È finita quando |
|---|---|---|
| **0. Base** | Progetto, pubblicazione, token di design, menu, scacchiera con tutti gli effetti, Aspetto, dati demo | Il sito è online e la scacchiera regge il confronto con il riferimento |
| **1. Gioca** | Login, partite, sfide, computer, pareti del tempo, riconnessione | In demo gioco una partita completa, anche con la rete che cade a metà; contro il finto Lichess passano tutte le prove di `e2e/partita.mjs` |
| **2. Rivedi** | Import partite, analisi di Lichess, percorso guidato, due scacchiere, linea del tempo, Trova la mossa | I giudizi sono identici, mossa per mossa, a quelli nei dati di Lichess, e ogni frase è dimostrabile |
| **3. Allenati** | Sessione di oggi, errori miei, puzzle, finali perfetti, dove perdo tempo | Da una partita importata nascono esercizi, li risolvo e tornano nel giorno giusto |
| **4. Aperture** | Le tue aperture, percorso, Esplora, studio delle linee, tre vie | Trovo un'apertura, la studio fino in fondo e vedo a che mossa mi stacco dai maestri |
| **5. Osserva e corrispondenza** | Parete delle partite, scrivania per corrispondenza (rimandata: dopo la prova della partita dal vivo con un account vero) | Trenta partite si muovono insieme senza scatti |
| **6. Unione** | Il cerchio gioco, rivedo, mi alleno, rigioco; ricerca; i miei dati | Si percorre senza mai cercare un pulsante |
| **7. Motore** | Stockfish nel browser a partita finita: giudizi dai punti di probabilità persi, etichette positive, «Va bene anche questa», la scena di un errore, «Prova qui», partite vecchie in sottofondo | Finisco una partita, premo «Rivedi» e l'analisi è lì; durante una partita il motore non esiste |

Dalla fase 2 in poi si lavora senza fermarsi: una pull request per passo, unita a `main` con la CI verde. Una sezione si accende nella barra solo quando è finita.

Nella fase 1 verifica presto, con richieste reali senza login dove si può, che aperture, finali e stream rispondano al browser dal nostro dominio. Se qualcosa non è possibile, dimmelo subito invece di costruirci sopra.

## 9. Come decidi

- Se un prototipo di `riferimento/` e questo testo non concordano, vale questo testo. Se entrambi tacciono, scegli tu la strada più semplice e dimmelo a fine fase.
- Non inventare endpoint, parametri o dati. Se non sei sicuro, leggi la specifica ufficiale indicata in `lichess-api`.
- Non dire che una cosa funziona se non l'hai vista funzionare. "Non l'ho potuto verificare" è una risposta accettabile, un'ipotesi presentata come certezza no.
- Meglio una sezione finita che tre a metà. Niente pulsanti che non fanno nulla.
