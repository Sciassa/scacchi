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
| `analisi` | motore, giudizi sulle mosse, spiegazioni |
| `allenatore` | palestra degli errori, tempo, puzzle mirati, repertorio |
| `controllo-qualita` | alla fine di ogni fase |

Se sono installati, usa anche `frontend-design` per l'interfaccia, `chrome-devtools-mcp` per vedere l'app e misurare le prestazioni, `typescript-lsp` e `code-review`. Se mancano, dimmelo in una riga e vai avanti.

Poi scrivimi un piano breve per la fase 0 e parti. Fammi domande solo se una risposta diversa cambierebbe davvero quello che costruisci.

## 2. Cosa costruiamo

Lichess è gratuito e ottimo, ma è pensato per schermi normali e tratta ogni partita da sola. Questo client ha due vantaggi, e ogni scelta deve servirne almeno uno:

- **Usa davvero il 21:9.** Lo spazio ai lati mostra cose che servono insieme alla scacchiera, senza cambiare pagina.
- **È un allenatore costruito sulle mie partite.** Non mi mostra solo cosa ho sbagliato: me lo fa riprovare finché non lo sbaglio più.

L'uso principale è **imparare**. Giocare serve a produrre il materiale da cui imparare.

## 3. Le sezioni

Menu verticale a sinistra: **Gioca, Rivedi, Allenati, Aperture, Osserva, Aspetto**.

### Gioca
- Partite vere su Lichess: avversario casuale (Rapid, Classical, corrispondenza), sfida a un amico, computer di Lichess (anche Blitz).
- Tempi offerti oggi: `10+0` (predefinito), `10+5`, `15+10`, `30+0`, `30+20`, con la scelta tra Classificata e Amichevole. La corrispondenza arriva con la sua scrivania.
- Una ricerca classificata, con variante normale, colore casuale e uno di questi tempi, viene offerta anche al gruppo dell'accoppiamento rapido di Lichess: per questo non si mandano `color` né `ratingRange`. Un'amichevole aspetta che qualcuno la scelga dalla lista e può volerci molto di più.
- **Pareti del tempo** (21:9): ai lati della scacchiera due pareti alte quanto lo schermo si svuotano con il tempo. Sotto il 10% diventano ambra. Le percepisco con la coda dell'occhio.
- Patta, abbandono, ripresa della mossa, premove, chat nascosta di default, riconnessione automatica.
- **Scrivania per corrispondenza** (21:9): tutte le partite in corso in fila, la più urgente per prima. Una si ingrandisce, accanto ha le aperture, che in corrispondenza sono ammesse. Il motore no.
- A partita finita, un solo gesto porta a Rivedi.

### Rivedi
- Le mie partite, scaricate da Lichess e salvate in locale.
- **Due scacchiere** (21:9): al centro la mossa giocata, a destra la linea migliore che si muove da sola. Dopo un errore mostra cosa andava giocato.
- **Partita intera su una riga** (21:9): mosse, vantaggio e momenti chiave su tutta la larghezza.
- Giudizi con le animazioni del mockup: Geniale, Grande mossa, La migliore, Imprecisione, Errore, Errore grave, Scacco matto.
- Spiegazione in italiano di ogni momento chiave.
- **Trova la mossa**: torno a prima dell'errore e la cerco, con la linea nascosta.

### Allenati
Il cuore del progetto. Tre fonti, una sola coda di esercizi:
- **Palestra dei miei errori:** gli errori delle mie partite diventano esercizi che ritornano a distanza di giorni finché non li so.
- **Punti deboli:** puzzle di Lichess sui temi dove sbaglio di più. I risultati contano sul mio punteggio.
- **Finali perfetti:** posizioni da finale in cui ogni mossa possibile si colora: vince, pareggia, perde.
- **La coda scorre** (21:9): esercizio al centro, prossimi a destra, risolti a sinistra. Quando ne risolvo uno, tutta la fila avanza.
- **Dove perdo tempo:** unisce secondi pensati ed errori e conclude con frasi concrete, per esempio "nelle mosse 10-20 usi metà del tempo, ma gli errori arrivano dopo la 30".

### Aperture
- **Tre vie** (21:9): sulla stessa posizione, tre colonne affiancate: io, i giocatori del mio livello, i maestri. Evidenzia dove mi stacco dagli altri e quanto mi costa.
- **Una colonna per mossa**, come nel mockup: ogni mossa ha la sua piccola scacchiera e le alternative sotto.
- **Repertorio:** salvo le linee in uno Studio privato di Lichess e il client mi interroga. Il repertorio resta sul mio account.

### Osserva
- **Parete delle partite** (21:9): un turno di un torneo trasmesso da Lichess, una partita grande e le altre attorno. Un clic le scambia.

### Aspetto
- Come nel mockup: colori della scacchiera (predefiniti e liberi), set di pezzi, intensità delle animazioni, coordinate, suoni.
- **Suoni di concentrazione** generati nel browser: pioggia, rumore marrone, volume separato. Niente file esterni.

**Niente Spotify.** Le sue regole per sviluppatori vietano i giochi e la sovrapposizione con altri suoni. Non integrarlo, nemmeno con il lettore incorporato. Al suo posto: un comando "Apri la mia musica", che apre in un'altra finestra il link di una playlist salvato da me in Aspetto, e un'app che resta perfetta quando le affianco quella finestra. Vedi "Finestra affiancata" nella skill `layout-21-9`.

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

**Ho già scartato queste strade, non riproporle:** personaggi, pixel art, scenografie attorno alla scacchiera, stile fumetto, legno realistico, pezzi 3D, aspetto da giocattolo.

L'app deve sembrare fatta da un team che la usa ogni giorno. Prima di consegnare una schermata chiediti: potrebbe appartenere a un'app qualunque? Se sì, non è finita.

## 5. Interazione

- Ogni sezione risponde a una sola domanda: *cosa faccio adesso?* C'è un'azione principale evidente, le altre sono secondarie.
- Tutto si fa anche da tastiera. Frecce per le mosse, spazio per riprodurre, `F` per lo schermo intero, `Ctrl+K` per cercare comandi, partite e aperture, `?` per l'elenco delle scorciatoie.
- Progetta sempre anche gli stati scomodi: primo avvio, vuoto, caricamento, errore, senza rete, limite di richieste raggiunto. Ogni messaggio dice cosa è successo e cosa posso fare.
- Risposta immediata al gesto: il pezzo si muove subito, la conferma del server arriva dopo. Se il server rifiuta, il pezzo torna indietro e mi dici perché.
- Accessibilità: contrasto AA, focus visibile, bersagli da almeno 44 px, `prefers-reduced-motion` rispettato, mosse annunciate ai lettori di schermo.

## 6. Tecnica

- **Vite, TypeScript in modalità strict, Svelte 5.** Verifica che le versioni siano compatibili tra loro prima di fissarle.
- **chessops** per regole, FEN, PGN e SAN.
- **Scacchiera nostra**, riscritta partendo dalle idee di `motore.js`: ci serve il controllo totale sulle animazioni.
- **Stockfish** dal pacchetto npm `stockfish`, versione *lite single-thread*, in un Web Worker. Non richiede intestazioni speciali, che GitHub Pages non permette di impostare.
- **IndexedDB** per partite, analisi ed esercizi. Preferenze in `localStorage`.
- **PWA** installabile, che si apre senza la barra del browser: in 21:9 l'altezza è preziosa.
- Nessun server, nessun tracciamento, nessuna risorsa caricata da altri domini, tranne le API di Lichess.

Struttura suggerita:

```
src/
  board/      scacchiera, effetti, input
  lichess/    login, coda delle richieste, stream, tipi
  engine/     worker di Stockfish, classificazione, spiegazioni
  trainer/    esercizi, ripetizione nel tempo, statistiche
  store/      IndexedDB, preferenze
  views/      una cartella per sezione
  ui/         componenti e token di design
```

### Modalità demo, obbligatoria
Tu non puoi entrare nel mio account. Perciò tutto l'accesso a Lichess passa da un'interfaccia con due implementazioni: quella vera e una **demo** con dati registrati, attivabile con `?demo` e dal primo avvio. Ogni funzione deve essere completa e verificabile in demo, compresa una partita intera con mosse dell'avversario, rete che cade ed errore 429. È così che controlli il tuo lavoro ed è così che provo le novità senza login.

Il codice vero si prova contro un **finto Lichess** (`e2e/fake-lichess.mjs`): la build di produzione, con la sua Content-Security-Policy, gira in Chromium con `lichess.org` mappato sull'indirizzo locale. Ogni funzione che parla con Lichess ha lì le sue prove, comprese rete che cade, 429 e ricarica a metà partita.

### GitHub Pages
- L'app vive in `https://<utente>.github.io/scacchi/`: percorso base corretto e navigazione con hash.
- Pubblicazione con GitHub Actions a ogni push su `main`, solo se passano controllo dei tipi, test e build.
- La repo è pubblica: **nessun token, mai**, nel codice, nei test o nei dati demo.
- Licenza GPL-3.0-or-later, il file `LICENSE` c'è già: la impongono Stockfish, chessops e i pezzi. Crea una pagina Crediti con autori e licenze, partendo da `riferimento/pezzi/CREDITI.md`.

## 7. Fluidità fino a 240 Hz

Il mio monitor è veloce e si deve vedere. A 240 Hz un fotogramma dura 4,17 ms.

- Le animazioni usano solo `transform` e `opacity`, con Web Animations API o CSS, così le esegue il compositor alla frequenza del monitor.
- Niente durate contate in fotogrammi, niente `setInterval` per muovere le cose, niente limiti a 60.
- Durante un'animazione il thread principale resta libero: motore, lettura degli stream e calcoli pesanti stanno nei worker.
- Il pezzo trascinato segue il cursore senza ritardo visibile.
- Ogni animazione si può interrompere: una mossa nuova non aspetta mai la fine dell'effetto precedente.

I dettagli e i tempi esatti degli effetti sono nella skill `animazioni`.

## 8. Fasi

Lavora una fase alla volta, su un branch, con commit piccoli. Alla fine di ogni fase: esegui `controllo-qualita`, apri una pull request, poi **fermati** e scrivimi in poche righe cosa c'è di nuovo, tre cose da provare sul mio monitor e cosa non sei riuscito a verificare. Riparti dopo il mio ok.

| Fase | Contenuto | È finita quando |
|---|---|---|
| **0. Base** | Progetto, pubblicazione, token di design, menu, scacchiera con tutti gli effetti, Aspetto, dati demo | Il sito è online e la scacchiera regge il confronto con il riferimento |
| **1. Gioca** | Login, partite, sfide, computer, pareti del tempo, riconnessione | In demo gioco una partita completa, anche con la rete che cade a metà; contro il finto Lichess passano tutte le prove di `e2e/partita.mjs` |
| **2. Rivedi** | Import partite, motore, giudizi, spiegazioni, due scacchiere, linea del tempo | Una partita di 40 mosse si rivede dall'inizio alla fine e i giudizi sono coerenti con quelli di Lichess |
| **3. Allenati** | Palestra degli errori, punti deboli, dove perdo tempo | Da una partita importata nascono esercizi, li risolvo e tornano nel giorno giusto |
| **4. Aperture** | Tre vie, colonne, repertorio sugli Studi | Vedo a che mossa mi stacco dai maestri e posso allenarmi su quella linea |
| **5. Il resto** | Corrispondenza, finali perfetti, parete delle partite, suoni di concentrazione | Tutte le sezioni funzionano in demo |
| **6. Rifinitura** | Prestazioni, accessibilità, PWA, coerenza, testi | La lista di `controllo-qualita` passa per intero |

Nella fase 1 verifica presto, con richieste reali senza login dove si può, che aperture, finali e stream rispondano al browser dal nostro dominio. Se qualcosa non è possibile, dimmelo subito invece di costruirci sopra.

## 9. Come decidi

- Se un prototipo di `riferimento/` e questo testo non concordano, vale questo testo. Se entrambi tacciono, scegli tu la strada più semplice e dimmelo a fine fase.
- Non inventare endpoint, parametri o dati. Se non sei sicuro, leggi la specifica ufficiale indicata in `lichess-api`.
- Non dire che una cosa funziona se non l'hai vista funzionare. "Non l'ho potuto verificare" è una risposta accettabile, un'ipotesi presentata come certezza no.
- Meglio una sezione finita che tre a metà. Niente pulsanti che non fanno nulla.
