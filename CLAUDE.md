# Scacchi

Client personale per Lichess, ottimizzato per monitor 21:9, pubblicato su GitHub Pages. Un solo utente, nessuno scopo commerciale. Il documento completo è `PROMPT.md`.

## Regole che valgono sempre

1. **Fair play.** Durante una partita dal vivo non esiste alcun aiuto: niente analisi, aperture, finali, suggerimenti o case minacciate, e nessuna richiesta che li riguardi. Vedi la skill `fair-play`.
2. **Nessun segreto nella repo.** È pubblica. Il token di Lichess sta solo nel browser dell'utente.
3. **Una richiesta alla volta** verso Lichess. Dopo un 429 si aspetta almeno un minuto.
4. **Solo `transform` e `opacity`** nelle animazioni. Ogni animazione è interrompibile.
5. **Tutto funziona in modalità demo** (`?demo`), senza login.
6. **Interfaccia in italiano**, notazione C A T D R. Codice e commit in inglese.
7. **Niente** personaggi, pixel art, scenografie, fumetto, legno realistico, pezzi 3D, emoji.
8. **Niente Spotify** dentro l'app: solo un link che si apre fuori.
9. **Non dichiarare verificato** ciò che non hai visto funzionare.
10. **Gli scacchi li pensa Lichess.** Nell'app non c'è nessun motore e nessuna intelligenza scacchistica nostra: niente valutazioni, giudizi, classificazioni o spiegazioni calcolate da noi. Chiediamo a Lichess, mostriamo, ricordiamo cosa allenare. `chessops` serve solo per le regole. Ogni frase mostrata deve essere dimostrabile con un dato di Lichess o con le regole. Vedi le skill `analisi` e `allenatore`.

## Dove guardare

- `riferimento/nuovo-stile/`: prototipo dell'interfaccia, riferimento per l'estetica, con le schermate in `schermate/`. Non modificarlo.
- `riferimento/mockup/`: prototipo precedente. Vale ancora per il comportamento delle sezioni che `nuovo-stile` non mostra, non per l'aspetto. Non modificarlo.
- `riferimento/pezzi/`: SVG dei pezzi e crediti.
- `.claude/skills/`: conoscenza specifica del progetto.

## Comandi

- `npm run dev`: sviluppo, con ricarica immediata.
- `npm run check`: controllo dei tipi (svelte-check e tsc).
- `npm run lint`: ESLint su TypeScript e Svelte.
- `npm test`: test unitari (Vitest). `npm run test:watch` per tenerli aperti.
- `npm run build`: build di produzione in `dist/`.
- `npm run preview`: serve la build, come su GitHub Pages.
- `npm run e2e`: serve la build sotto `/scacchi/`, come GitHub Pages, e la apre in Chromium. Otto serie: `e2e/run.mjs` (demo, effetti, tastiera, preferenze, misure della skill `layout-21-9`), `e2e/lichess.mjs` (accesso e stream), `e2e/partita.mjs` (ricerca e partita vera contro il finto Lichess), `e2e/rivedi.mjs` (elenco, import, analisi, giudizi), `e2e/allenati.mjs` (sessione, calendario degli errori, puzzle e risultati, etichette, finali, tempi) `e2e/aperture.mjs` (tre vie, distacco, repertorio negli Studi, allenamento del repertorio), `e2e/osserva.mjs` (elenco delle trasmissioni, parete di trenta partite per un'ora simulata, scambio, permessi) e `e2e/cerchio.mjs` (gioco, rivedo, mi alleno, rigioco; import da solo; ricerca; segno nella barra; i miei dati). Richiede `npm run build`. Le schermate finiscono in `e2e/shots/`.
- `node e2e/partita.mjs "testo"`: esegue solo i gruppi il cui nome contiene quel testo. Vale anche per `e2e/lichess.mjs`, `e2e/rivedi.mjs`, `e2e/allenati.mjs`, `e2e/aperture.mjs`, `e2e/osserva.mjs` e `e2e/cerchio.mjs`.
- `npm run verify`: controllo dei tipi, lint, test, build e `tools/no-engine.mjs` (nessun motore nelle dipendenze o nella build), cioè quello che deve passare prima di pubblicare.
- `node tools/record-sample.mjs`: registra di nuovo dal Lichess vero i dati della demo (`src/demo/sample/`). A mano, di rado, senza account; tiene le risposte in `.sample-cache/`.
- Aggiungere `?fps` all'indirizzo mostra frequenza e fotogrammi saltati: serve a misurare i 240 Hz sul monitor vero.

## Decisioni

Annota qui, in una riga ciascuna, le scelte prese durante il lavoro che un'altra sessione deve conoscere.

- Versioni fissate: Vite 8, Svelte 5 (rune), TypeScript 6. TypeScript 7 no: svelte-check lo supporta solo in via sperimentale.
- Percorso base relativo (`base: './'`) e navigazione con hash nella forma `#/sezione`.
- La build ha una Content-Security-Policy in `vite.config.ts` che vieta ogni altro dominio: `connect-src` ammette solo `'self'`, `https://lichess.org`, `https://explorer.lichess.org` e `https://tablebase.lichess.org`. Niente `wasm-unsafe-eval`: non c'è nessun motore.
- La scacchiera è la classe `Board` in `src/board/Board.ts`, DOM imperativo: la crea una volta sola `src/ui/Stage.svelte` e Svelte non la ridisegna mai. Gli effetti stanno in `effects.ts`.
- `Board.play()` aggiorna subito la posizione e poi anima; `Board.stop()` annulla tutto e lascia la scacchiera coerente. Ogni effetto nuovo deve reggere a `stop()` in qualsiasi momento.
- L'input (`input.ts`) riferisce solo l'intenzione: chi possiede la scacchiera decide se giocare la mossa.
- Nelle mosse di chessops l'arrocco è "il re prende la propria torre": usare `targetsFrom` e `planMove` di `legal.ts`, non rifare i conti.
- I pezzi si leggono direttamente da `riferimento/pezzi/` e la build li incorpora: non duplicarli.
- Il carattere è Mona Sans variabile, in `src/ui/fonts/` con la sua licenza. Tre larghezze: `.wide` (125%) per orologi, tempi e giudizi, normale per testi e pulsanti, `.narrow` (88%) per la notazione.
- I colori dei giudizi sono i token `--k-*` di `src/ui/tokens.css`; i nomi e i simboli stanno in `src/board/kinds.ts`.
- Preferenze in `localStorage` alla chiave `scacchi:aspetto`, sempre ripulite da `sanitizePrefs`.
- Il link della musica accetta solo `https:` e si apre con `window.open` in una finestra separata.
- `e2e/run.mjs` verifica in browser che ogni animazione tocchi solo `transform` e `opacity`: tenerlo aggiornato quando si aggiunge un effetto.
- Le sei sezioni sono tutte accese. Una sezione non ancora costruita resterebbe nella barra, spenta (`ready: false` in `sections.ts`): niente pagine "Arriva con la fase N".
- Tempi ed effetti seguono la skill `animazioni`, griglie e misure la skill `layout-21-9`; il riferimento visivo è `riferimento/nuovo-stile/`.
- Ogni animazione della scacchiera parte da `fx.run` (o `board.animate` da fuori): `stop()` le annulla dal proprio elenco, senza interrogare il documento. Mai `el.animate` diretto sulla scacchiera.
- L'intensità «sobria» passa da `amp()` e `scaleBy()` di `motion.ts`: ampiezze e opacità al 45%, durate invariate.
- Durante il trascinamento `pointermove` salva solo le coordinate; un solo `requestAnimationFrame` scrive il `transform`. Il layout si legge una volta, al `pointerdown`.
- Le viste si adattano con container query (ogni `.zone` è un contenitore): la scacchiera prende l'altezza, le zone laterali si restringono. Testi e pulsanti entro circa 500 px dalla scacchiera, più lontano solo forme grandi.
- Gli spazi vengono dalla scala `--s1`…`--s7` (4 8 12 16 24 32 48 a 16 px, in `rem`: crescono con la finestra). Nessun testo sotto i 13 px.
- Contrasto AA verificato dai test (`color.test.ts`): le etichette dei giudizi usano testo nero, tranne Errore grave che lo usa bianco; le coordinate si calcolano con `readableOn`.
- La scacchiera si usa anche da tastiera (frecce, Invio, Esc) quando `attachInput` è attivo.
- In partita le mosse usano la versione breve: `board.play(…, { brief: true })` accelera lo stesso effetto con `stage.rate` (`board/brief.ts`, con test) fino a stare in 400 ms; il matto resta intero.
- Le crepe di Errore grave sono geometria pura in `src/board/crack.ts`, con test; si disegnano nel livello `.cb-under`, sopra le case e sotto i pezzi.
- Token in `src/ui/tokens.css`: fondo `--floor` `#0c0d0c`, testo `--ink`, secondario `--soft`. Raggi diversi: `--r-board` (circa 7 px), `--r-control` (14 px), `--r-main` (18 px). Niente schede: hanno uno sfondo solo i controlli (`.b`).
- L'azione principale (`.b.primary`, `.b.main`) ha il colore delle case chiare, con il testo scelto da `textOnLight`: cambia con la scacchiera.
- Una sola scacchiera per tutta l'app: la crea `Stage.svelte` e le viste la guidano da `stage.board`. Il suo posto viene da `frameFor` (`ui/frame.ts`, con test) e il viaggio tra le sezioni è un solo `transform` di 620 ms (`travel`). Una vista non crea mai una scacchiera principale sua.
- I contenuti stanno in due `.zone` (`left`, `right`) ai lati della scacchiera e si danno il cambio con `zoneIn`/`zoneOut` (solo opacità).
- La luce (`Light.svelte`) è fatta di livelli già disegnati di cui cambia l'opacità. Le viste la chiedono con `showLight`; `allowedScene` lascia passare solo il tempo quando `light.live` è vero. Le colonne del tempo (`TimeColumn.svelte`) scorrono con un solo `transform` per tutto il tempo rimasto.
- L'intensità della luce è limitata da `glowFor` (`ui/light.ts`) perché il testo sopra resti AA; nella zona di chi muove tutto il testo è primario. Lo verificano `light.test.ts` e `color.test.ts`.
- Nessuna transizione su colori o sfondi, nemmeno al passaggio del mouse: cambiano subito. Ciò che deve sfumare lo fa con l'opacità.
- Le icone sono Phosphor (`@phosphor-icons/core`), incorporate da `ui/icons.ts`: contorno di base, piena quando attiva, sempre con l'etichetta.
- La partita in Gioca vive in `play/session.svelte.ts` e sopravvive al cambio di sezione. `Game` è lo stesso per demo e Lichess: cambia solo il `Driver` (quello demo sta in `session.svelte.ts`, quello vero in `play/live.svelte.ts`). Le viste non sanno quale dei due c'è dietro.
- Durante una partita ogni mossa si gioca con il giudizio neutro (`good`, o `mate`): nessuna etichetta, nessun colore di giudizio.
- Sotto il 10% del tempo le cifre dell'orologio usano `--amber-text`, a ogni misura; la colonna ambra è limitata da `lowGlow` (`ui/light.ts`) perché quelle cifre restino AA.
- La linea in cima alla colonna del tempo vive solo nel margine tra scacchiera e contenuti (`--gutter-left`, `--gutter-right`) e lì sfuma: nessun testo può stare in quel margine. Lo verifica `e2e/run.mjs` a ogni misura.
- La luce di una mossa giudicata viene da `lightCues` e `playLight` (`ui/moveLight.ts`, con test): la usa l'anteprima di Aspetto e la userà Rivedi. Al picco (`flash`) la classe `lit` rende primario anche il testo secondario.
- Controlli condivisi: `Segmented.svelte` (scelta tra poche voci), `Switch.svelte` (acceso/spento), `Strip.svelte` (campioni grandi a scelta singola), `.quiet` (azione di solo testo e icona, per ciò che si usa di rado), `dialog.sheet` (Cerca e Scorciatoie).
- Aspetto sta tutta nello schermo a 21:9 senza scorrere, anche in finestra affiancata; scorre solo su portatile e telefono. Lo verifica `e2e/run.mjs`.
- In `e2e/run.mjs` ogni controllo che segue un tasto o un clic aspetta lo stato con `settles` (o `says`, `openSearch`): mai leggere indirizzo, DOM o `localStorage` subito dopo un gesto.
- Il tempo che passa si prova in browser con l'orologio finto di Playwright (`page.clock`): le animazioni WAAPI però restano in tempo reale.
- «Torna ai valori iniziali» non tocca il link della musica: non fa parte dell'aspetto.
- Con Lichess parla solo `src/lichess/`: `http.svelte.ts` è la coda (una richiesta alla volta su tutti e tre gli host, priorità mossa, azioni di partita, resto, sottofondo; dopo un 429 tutto aspetta 60 secondi), `stream.ts` apre gli stream ndjson fuori dalla coda (silenzio di 15 s, poi riapre dopo 1, 2, 4, 8 e 10 s), `events.svelte.ts` tiene l'unico stream degli eventi dietro il Web Lock `scacchi:lichess-events`.
- Accesso OAuth con PKCE in `lichess/pkce.ts` e `auth.svelte.ts`, `client_id` in `config.ts`. Il token sta in `localStorage` alla chiave `scacchi:lichess`, il passaggio di andata e ritorno in `sessionStorage` (`scacchi:oauth`), le scelte di Gioca in `scacchi:gioca`. Il token non compare mai in indirizzi, log, errori o test.
- Con `?demo` non parte nessuna richiesta verso Lichess, nemmeno se in quel browser c'è un account.
- La verità di una partita è l'elenco `moves` del server: a ogni stato `live.svelte.ts` lo confronta con la propria linea (`relate` in `play/moves.ts`) e tocca la scacchiera solo se differiscono.
- Una mossa non si rimanda mai alla cieca e un rifiuto non si crede subito: Chromium rimanda da solo un POST se la connessione riusata cade, e la seconda copia torna «Not your turn». Dopo un errore o un rifiuto si riapre lo stream e decide il `gameFull` nuovo.
- La ricerca di un avversario è un POST che resta aperto (`longPost`, in `http.svelte.ts`): occupa la coda solo finché parte (al massimo 1,5 s), poi vive accanto, perché Lichess non risponde nulla per dieci secondi; `cancel()` lo interrompe in ogni momento e chiuderlo annulla la ricerca. La partita arriva come `gameStart` sullo stream degli eventi; se arriva mentre si annulla, vince la partita.
- La premove è una sola, vive in `Game.premove`, si evidenzia con `.cb-sq.pre` e parte da `firePremove` solo se è legale nella posizione nuova. Le case possibili vengono da `board/premove.ts`.
- Svelte riusa un blocco `{#if}` la cui uscita è ancora in corso: `Table.svelte` può ricevere una partita nuova senza essere ricreata. Tutto ciò che dipende dalla partita segue `Game.serial`, letto con `$derived`.
- Cosa è permesso lo decide `play/assistance.svelte.ts` (`allowed`): con una partita dal vivo in corso, anche iniziata sul sito, o con lo stato sconosciuto, tutto è spento (analisi, aperture, tablebase, valutazioni, puzzle, trasmissioni, effetti di prova). Con sola corrispondenza restano chiuse tablebase, valutazioni ed effetti, per ogni posizione. La demo non conta come partita dal vivo.
- Il blocco sta dentro la coda: ogni richiesta che non serve a giocare dichiara `purpose` e la coda chiede a `assistance` prima di metterla in attesa e prima di spedirla (`forbidden`). A partita iniziata `dropForbidden` ferma anche ciò che è in volo. Una richiesta nuova senza `purpose` giusto è un errore di fair play.
- Il token va a `lichess.org` e a `explorer.lichess.org`, mai a `tablebase.lichess.org` (`TAKES_TOKEN`). Un 401 dell'esploratore non fa uscire l'utente.
- Le letture lunghe (import delle partite) usano `requestLines` con priorità `background`: tengono la coda finché durano, ma una mossa o un'azione di partita le interrompe (`interrupted`) e chi le ha chieste riprende da dove era.
- Permessi: un accesso nuovo chiede `ALL_SCOPES`; un token salvato senza `scopes` è di prima e vale solo per giocare. Le sezioni chiedono con `can(...)` e offrono di accedere di nuovo; il token vecchio si revoca solo quando arriva quello nuovo.
- Archivio in IndexedDB (`store/db.ts`): un database per account (`scacchi-{id}`) e uno per la demo, con `MIGRATIONS` (un passo per versione, mai modificare un passo già pubblicato). Se IndexedDB manca o è piena si continua in memoria (`storage.kind`, `storage.full`). `onDatabaseChange` avvisa quando cambia il proprietario.
- La demo è un Lichess di esempio (`src/demo/lichess/`), non una seconda implementazione delle sezioni: risponde alle stesse richieste con la stessa forma delle API ufficiali, usando dati veri registrati in `src/demo/sample/`. Nel browser si installa come trasporto della coda (`useTransport`, `demo/start.ts`, caricato solo in demo); nelle prove lo stesso codice sta dentro `e2e/fake-lichess.mjs` (`e2e/sample.mjs` lo compila in `e2e/.cache/`). Sezioni, coda, blocco e archivio sono quindi gli stessi per demo e account.
- `who()` e `inDemo()` (`lichess/who.svelte.ts`) dicono di chi sono i dati: l'account o il giocatore di esempio. Senza accesso l'app è in demo anche senza `?demo`; con `?demo` nessuna richiesta lascia il browser, senza `?demo` passano solo `/api/token` e `/api/account`.
- Nella demo due cose non si possono registrare senza account e sono d'esempio, e l'interfaccia lo dice: i numeri di «il mio livello» (`explorer/lichess`) e il riepilogo dei puzzle (`puzzle/dashboard`). Tutto il resto è di Lichess.
- Puzzle di Lichess: `game.pgn` ha `initialPly + 1` mosse, dopo l'ultima tocca a chi risolve e `solution[0]` è la sua prima mossa. Verificato su 98 puzzle veri, con test.
- Titolo e icona della scheda vengono da `play/tab.ts` (con test): «Partita trovata», «Tocca a te», «In partita». La barra ripete lo stesso segno sotto Gioca.
- I testi di fine partita stanno tutti in `play/outcome.ts` (con test), uno per ogni `status` di Lichess.
- `e2e/fake-lichess.mjs` è un finto Lichess in HTTPS, usato solo dalle prove: Chromium parte con `--host-resolver-rules` che porta `lichess.org`, `explorer.lichess.org` e `tablebase.lichess.org` sull'indirizzo locale e nega ogni altro host. Ogni token ha i suoi permessi (`fake.issueToken`, `fake.grant`); `fake.together` conta le richieste contemporanee sui tre host e deve restare 1. Rifiuta ciò che Lichess rifiuterebbe (mosse illegali, turno sbagliato, token assente, due richieste insieme). Non finisce nella build.
- Un nome utente può essere lungo 20 caratteri e largo: nella partita si rimpicciolisce (`.name`) invece di uscire dalla sua zona.
- La patta che le regole concedono (tre volte la stessa posizione, cinquanta mosse) la calcola `replay` in `play/moves.ts` (`drawable`) e si reclama con `claim-draw`: è un fatto della partita che anche Lichess mostra, non un aiuto.
- La schermata di una partita porta l'id in `data-game` (`demo` per la demo): in `e2e/partita.mjs` si aspetta sempre quella partita (`onTable(page, g)`, `paired`), mai una `.zone.mine` qualunque, perché quella della partita precedente resta visibile mentre esce.
- `E2E_CPU=4 node e2e/partita.mjs` rallenta il browser di prova: serve a ritrovare in locale i problemi di tempo che compaiono solo nella CI.
- In partita un pezzo scelto resta scelto quando arriva la mossa dell'avversario (`board.onStop` in `input.ts` lo riseleziona se è ancora lì): vale solo dove c'è `premovable`, non nell'anteprima di Aspetto.
- Rivedi ha due disposizioni (`arrangementOf` in `ui/frame.ts`): l'elenco (`#/rivedi`) con la scacchiera grande a sinistra, e la partita (`#/rivedi/{id}/{mossa}`) con la scacchiera al centro e la linea della partita sotto, a tutta larghezza. L'indirizzo segue la mossa con `remember` (`router.svelte.ts`), senza aggiungere passi alla cronologia.
- In Rivedi la mossa è l'indice da 0 in `sans` (`-1` è il riassunto); nell'indirizzo e nei testi si conta da 1. `analysis[i]` è dopo la mossa `i`; `best` e `variation` riguardano la posizione prima.
- Le partite si leggono in un worker (`src/work/`: `work('games', …)` riceve il corpo della risposta come stream trasferito); senza Worker lo stesso codice gira nella pagina. L'archivio (`review/archive.svelte.ts`) scarica 50 partite, poi fino a 300 in sottofondo, poi solo le nuove con `since`; dopo un'interruzione riprende da solo (5, 15, 60 s; 61 s dopo un 429) e mai mentre manca la rete.
- L'analisi non si può chiedere dalle API: «Analizza su Lichess» apre la partita in una finestra accanto e `review/waiting.svelte.ts` richiede la partita ogni 10 s per 3 minuti, poi lascia «Controlla di nuovo». L'attesa sopravvive al cambio di schermata; un rifiuto del blocco fair play è solo un turno saltato.
- In Rivedi le etichette sono solo quelle di Lichess (Imprecisione, Errore, Errore grave) più Scacco matto. «La migliore» compare solo in «Trova la mossa», quando si gioca la `best` di Lichess (`review/find.ts`); una mossa diversa non è mai «sbagliata».
- I momenti (`moments` in `review/reading.ts`) sono al massimo tre: i miei errori più pesanti per giudizio di Lichess, poi per salto di valutazione. Le frasi (`review/sentence.ts`) usano solo valutazioni, giudizio e mossa di Lichess; `sentence.test.ts` le rilegge contro i dati per tutte le partite d'esempio.
- La linea della partita (`views/rivedi/Timeline.svelte`, dati da `review/timeline.ts`) mostra vantaggio, giudizi e tempo per mossa: i miei giudizi hanno il simbolo, quelli dell'avversario sono solo un punto dello stesso colore.
- Un elenco lungo disegna solo le righe in vista (`Games.svelte`); un testo accorciato apposta con i puntini porta il testo intero in `title`, e solo così `measureLayout` lo accetta.
- Con lo stato della partita sconosciuto le altre sezioni mostrano `ui/Closed.svelte`: basta una riconnessione dello stream perché una schermata venga smontata e rimontata, quindi ciò che conta (mossa, attesa) deve stare nell'indirizzo o in un modulo, non nel componente.
- Nelle prove con l'orologio finto il tempo si fa passare a piccoli passi (`pass` in `e2e/rivedi.mjs`) con `fake.keepAlive` breve: gli stream vivono nel tempo vero e un salto lungo li farebbe sembrare muti.
- Allenati vive in `src/train/`: regole pure con test (`schedule`, `exercises`, `puzzles`, `weak`, `endings`, `time`, `session`) e tre moduli con stato (`store.svelte.ts` gli esercizi, `supply.svelte.ts` i puzzle e i loro risultati, `run.svelte.ts` la corsa in corso). Indirizzi: `#/allenati`, `#/allenati/{sessione|errori|puzzle}`, `#/allenati/finali/{id}`, `#/allenati/tempo`. La corsa sta nel modulo, non nella schermata: se una partita la chiude, dopo riprende da dove era.
- Gli esercizi nascono da soli ogni volta che l'archivio salva partite (`onGamesStored` → `harvest`); i giorni sono giorni di calendario locali (`dayOf`), mai multipli di 24 ore. Una sessione ha al massimo 15 posizioni: errori in scadenza, poi al massimo 5 errori nuovi (`NEW_MAX`), poi puzzle.
- Il tema dei puzzle gira ogni giorno tra i tre temi più deboli del riepilogo di Lichess (`angleFor`), così durante un puzzle non si sa quale tema è. Se nessun tema ha 10 tentativi si chiede `mix` e lo si dice.
- Il risultato di un puzzle si scrive prima nell'archivio (`outbox`, chiave l'id del puzzle) e si cancella solo dopo la risposta di Lichess: una risposta persa lo fa ripartire, e Lichess ignora il doppione. `rated` è quello dell'interruttore al momento della soluzione (`scacchi:allenati`, spento all'inizio).
- Etichette in Allenati: «La migliore» ogni volta che si gioca la `best` di Lichess in un mio errore (anche dopo altri tentativi; il calendario però conta l'errore); Geniale, Grande mossa e Scacco matto solo al primo colpo, da `labelFor` (`train/puzzles.ts`). Al primo colpo la fila avanza da sola; altrimenti aspetta «Avanti». «Mostrami la mossa» mostra una mia mossa alla volta.
- La fila che avanza usa `ui/fly.ts`: scacchiere di passaggio fuori dalla scacchiera principale, animate solo con `transform` e `opacity`, e tolte da chi le ha create. Con movimento ridotto e sul telefono non ci sono.
- I segni della tablebase sulle case d'arrivo vengono da `Board.setVerdicts` (`data-v` su `.cb-sq`: `+`, `=`, `−` con i colori `--tb-*`): segno e colore, mai solo colore. `maybe-win`/`maybe-loss` si leggono come vittoria/sconfitta, `cursed-win`/`blessed-loss` come patta.
- Durante la pausa dopo un 429 chi chiede (puzzle, tablebase) risponde subito con il motivo invece di restare in coda in silenzio (`pauseLeft`); i puzzle riprovano da soli a pausa finita, e al ritorno della rete.
- Una `.zone` è un contenitore: una `@container` non può cambiare la zona stessa, solo ciò che contiene. Per riordinare una zona stretta serve un elemento interno (`.cols` in `Time.svelte`).
- Nelle prove di Allenati i puzzle voluti si impongono come primo lotto (`puzzlePage` in `e2e/allenati.mjs`), con una pagina nuova per scenario: un lotto già in archivio non verrebbe richiesto. Il calendario si prova in demo, con una pagina nuova per ogni giorno (`page.clock.install({ time })`) e il fuso di Roma nella notte del cambio dell'ora.
- `fake.startGame({ speed: 'correspondence' })` simula una partita per corrispondenza iniziata sul sito; il registro del finto Lichess tiene anche il corpo delle richieste (`entry.body`).
- Aperture vive in `src/openings/`: regole pure con test (`explorer` le tre colonne e il distacco, `repertoire` lo Studio letto e scritto, `drill` il calendario delle linee, `route` l'indirizzo) e tre moduli con stato (`ask.svelte.ts` le richieste all'esploratore, `book.svelte.ts` il repertorio, `session.svelte.ts` la corsa di allenamento). Indirizzi: `#/aperture/{bianco|nero}/{e2e4-e7e5-…}` e `#/aperture/repertorio/{bianco|nero}`. Le mosse nell'indirizzo sono UCI come le scrive Lichess (arrocco: il re sulla propria torre, `e1h1`).
- Le tre colonne si chiedono in quest'ordine: il mio livello, i maestri, io (che arriva a pezzi e tiene la coda finché dura). Le righe sono ordinate dal mio livello, poi dai maestri, poi dalle mie: l'ordine non dipende mai da chi arriva prima, e una mia mossa non viene mai tagliata. Cambiare posizione ritira ciò che era stato chiesto per quella prima.
- «Il mio livello» sono il gruppo di punteggio del mio Rapid (o Classical) e i due vicini (`groupsAround`). Percentuali solo da 5 partite (`PERCENT_MIN`), e mai «0%» per una mossa giocata: «<1%».
- Il distacco (`detachment`) è un confronto di conteggi: una mossa che gioco almeno 3 volte e nel 30% delle mie partite da lì, e che i maestri giocano in meno del 2% delle loro (almeno 100). La ricerca segue la mia linea più giocata per 24 semimosse, in sottofondo.
- Risposte dell'esploratore in `cache` (maestri 30 giorni, livello 7, le mie 12 ore e mai dopo un import di partite nuove). Dopo un 429 ogni colonna dice che aspetta; dopo una risposta persa riprova da sola (5, 15, 60 s) o al ritorno della rete.
- Il repertorio è uno Studio privato per colore (`Scacchi: repertorio Bianco/Nero`), creato solo dopo il sì; la copia sta in `meta` (`repertoire:{colore}`) con il calendario delle linee. Entrare nella schermata rilegge lo Studio e prende la sua versione; **prima di ogni scrittura** lo si rilegge e, se è diverso dalla copia, non si scrive: si mostra la differenza e si chiede. Nulla viene mai cancellato su Lichess.
- Una linea nuova è un capitolo nuovo (`import-pgn`); una linea che allunga un capitolo senza varianti lo riscrive (`/moves`); un capitolo con varianti non si riscrive mai. A 64 capitoli lo si dice. Una scrittura senza risposta lascia la linea in `pending`: «Riprova» rilegge prima lo Studio, così ciò che era arrivato non viene scritto due volte.
- Allenamento del repertorio: una linea giusta al primo incontro è nota e non torna da sola; le altre seguono 1, 3, 7, 16, 35 giorni (`afterLine`). Un'altra mossa del mio repertorio non è un errore. Al massimo 10 linee per volta.
- Una disposizione in più in `ui/frame.ts`: `table`, come `left` ma con una zona larga almeno 34 rem; in una finestra stretta è la scacchiera a cedere.
- Le proprietà passate a una schermata devono essere valori semplici (`color`, `path` in `Aperture.svelte`): un oggetto nuovo a ogni passo fa ripartire gli effetti che leggono anche solo il colore.
- Un database chiuso (cambio di proprietario: demo, poi account) risponde come vuoto invece di lanciare un errore (`diskTable` in `store/db.ts`).
- Nel finto Lichess una regola di `fake.once` può guardare anche la query (se contiene `\?`) e ritardare una risposta (`{ wait }`); `fake.whichTogether` dice quali richieste erano in volo insieme. Dopo un `drop` il finto Lichess continua a tagliare la stessa richiesta per 150 ms: una prova aspetta mezzo secondo prima di riprovare.
- L'archivio delle partite si legge una volta per proprietario (`reading` in `review/archive.svelte.ts`): `syncGames` chiamato mentre la lettura è in corso si unisce alla stessa corsa. Due corse insieme chiederebbero due volte le stesse partite e, dopo un taglio di rete, supererebbero il limite: lo si vede solo su una macchina lenta (`E2E_CPU=4`).
- Osserva vive in `src/watch/`: regole pure con test (`broadcasts` l'elenco e gli orari, `round` le partite, gli orologi e `columnsFor`, `pgnStream` il PGN che arriva a pezzi) e un modulo con stato (`wall.svelte.ts`: `lobby` l'elenco, `wall` il turno aperto). Indirizzi: `#/osserva` e `#/osserva/{turno}/{partita}`.
- Un turno e il suo stream chiedono `study:read` (lo dice la specifica): con un token di prima l'elenco si vede, i turni no, e lo si dice. L'elenco (`/api/broadcast/top`) non chiede permessi.
- Un turno in corso si segue con lo stream PGN, fuori dalla coda come gli altri stream; un turno finito si legge una volta sola, dentro la coda. Lo stream si chiude quando tutte le partite sono finite, quando si lascia la sezione e quando comincia una partita (`gate` di `openStream`: `allowed('watch')` prima di ogni connessione).
- `openStream` ha un terzo argomento (`StreamOptions`): `accept`, `read` (chi legge il corpo: ndjson se manca), `silence` (90 s per le trasmissioni, dove tra due mosse può passare molto) e `gate`.
- Il PGN di una trasmissione si legge nel worker (`work('wall', …)`): alla pagina arrivano solo le partite cambiate e `take` riassegna solo quelle, così si ridisegna una scacchiera sola.
- Sulla parete le scacchiere piccole sono `Board` con `mini: true`, esistono solo mentre sono in vista (IntersectionObserver in `Tile.svelte`) e fanno solo il movimento del pezzo. `columnsFor` sceglie il numero di colonne che dà le scacchiere più grandi tenendo tutte le partite in vista; se non ci stanno, la griglia scorre.
- Lo scambio tra la scacchiera grande e una piccola è un volo di `ui/fly.ts` nei due sensi, mentre l'indirizzo cambia con `remember`. Chi apre un turno riceve da `openRound` ciò che lo chiude: la schermata che esce e quella che entra possono convivere, e il turno si chiude solo quando nessuna lo mostra.
- In Osserva gli orologi sono quelli che Lichess ha scritto con l'ultima mossa, fermi: non li facciamo scorrere noi. La valutazione compare solo se arriva nel PGN (`%eval`) e solo se `allowed('eval')`. «Le tre vie su questa apertura» c'è solo a partita finita e porta alle prime 12 semimosse.
- Nella demo l'elenco porta all'unico turno registrato, che resta in diretta e si rigioca; gli orari dell'elenco sono spostati per restare relativi a oggi. Gli altri turni dell'elenco rispondono 404 e la schermata lo dice.
- Con l'orologio finto di Playwright un clic vero aspetta un fotogramma che non arriva: in quelle prove si usa `evaluate((el) => el.click())`.
- Il cerchio: a fine partita l'azione principale è «Rivedi» (un link a `#/rivedi/{id}`, solo se la partita ha almeno due semimosse e non è stata annullata), con «Un'altra 10+0» accanto; a fine revisione «Allena questi N errori» porta a `#/allenati/errori/{partita}` (`errorsOf` in `train/run.svelte.ts`: gli esercizi non ancora imparati di quella partita); a fine sessione «Gioca». Nella demo la partita non è su Lichess: resta «Nuova partita», con «Rivedi una partita d'esempio».
- Le partite arrivano da sole (`review/auto.svelte.ts`): all'avvio, dopo l'accesso e alla fine di ogni partita, mai durante. Una ricerca o una sfida prende la coda con priorità `game` e interrompe solo le letture lunghe (`onBody`); l'import interrotto riprende da solo dopo 5 secondi, senza dire nulla.
- `Ctrl+K` trova anche avversari («Sfida», che prepara la sfida in Gioca senza mandarla), aperture (per il nome che dà Lichess, verso Aperture) e partite (verso Rivedi): solo quando si scrive qualcosa, e niente di tutto questo durante una partita. Le regole stanno in `ui/finder.ts` e `search` di `ui/commands.ts`, con test.
- Il segno sotto Allenati nella barra dice che oggi tornano degli esercizi (`dueOnes`): un punto e una frase per i lettori di schermo, nessuna notifica, e durante una partita non c'è.
- «I miei dati» in Aspetto (`store/backup.ts` puro con test, `store/mine.svelte.ts`): un file `scacchi-dati-{chi}-{giorno}.json` con esercizi e calendario del repertorio. L'import accetta solo un file dello stesso proprietario (la demo si chiama `(demo)`, nome che nessun account può avere) e prende solo ciò che è più avanti (più tentativi); non toglie mai nulla. «Cancella tutto» chiede due pressioni e svuota l'archivio di questo browser per chi lo sta usando; preferenze, accesso e tutto ciò che sta su Lichess restano.
- Il finto Lichess mette in archivio ogni partita finita (`exported`, senza analisi, il computer come `aiLevel` senza `user`): così «Rivedi» dopo una partita si prova davvero. L'esploratore di esempio non conta le partite contro il computer.
- La corrispondenza (passo 5) è rimandata: cambia il modello di Gioca da una partita a molte e tocca il blocco fair play, e va fatta dopo che la partita dal vivo è stata provata con un account vero. «3 giorni» non è tra i tempi.
