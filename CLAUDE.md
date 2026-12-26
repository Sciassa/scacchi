# Scacchi

Client personale per Lichess, ottimizzato per monitor 21:9, pubblicato su GitHub Pages. Un solo utente, nessuno scopo commerciale. Il documento completo è `PROMPT.md`.

## Regole che valgono sempre

1. **Fair play.** Durante una partita dal vivo non esiste alcun aiuto: niente motore, aperture, finali, suggerimenti o case minacciate. Vedi la skill `fair-play`.
2. **Nessun segreto nella repo.** È pubblica. Il token di Lichess sta solo nel browser dell'utente.
3. **Una richiesta alla volta** verso Lichess. Dopo un 429 si aspetta almeno un minuto.
4. **Solo `transform` e `opacity`** nelle animazioni. Ogni animazione è interrompibile.
5. **Tutto funziona in modalità demo** (`?demo`), senza login.
6. **Interfaccia in italiano**, notazione C A T D R. Codice e commit in inglese.
7. **Niente** personaggi, pixel art, scenografie, fumetto, legno realistico, pezzi 3D, emoji.
8. **Niente Spotify** dentro l'app: solo un link che si apre fuori.
9. **Non dichiarare verificato** ciò che non hai visto funzionare.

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
- `npm run e2e`: serve la build sotto `/scacchi/`, come GitHub Pages, la apre in Chromium e controlla effetti, mosse, tastiera, preferenze e le misure della skill `layout-21-9`. Richiede `npm run build`. Le schermate finiscono in `e2e/shots/`.
- `npm run verify`: controllo dei tipi, lint, test e build, cioè quello che deve passare prima di pubblicare.
- Aggiungere `?fps` all'indirizzo mostra frequenza e fotogrammi saltati: serve a misurare i 240 Hz sul monitor vero.

## Decisioni

Annota qui, in una riga ciascuna, le scelte prese durante il lavoro che un'altra sessione deve conoscere.

- Versioni fissate: Vite 8, Svelte 5 (rune), TypeScript 6. TypeScript 7 no: svelte-check lo supporta solo in via sperimentale.
- Percorso base relativo (`base: './'`) e navigazione con hash nella forma `#/sezione`.
- La build ha una Content-Security-Policy in `vite.config.ts` che vieta ogni altro dominio: quando arriva il client vero di Lichess i suoi host vanno aggiunti a `connect-src`, e solo lì.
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
- Le sezioni non ancora costruite restano nella barra, spente (`ready: false` in `sections.ts`): niente pagine "Arriva con la fase N". Il loro indirizzo e il loro tasto portano a Gioca.
- Tempi ed effetti seguono la skill `animazioni`, griglie e misure la skill `layout-21-9`; il riferimento visivo è `riferimento/nuovo-stile/`.
- Ogni animazione della scacchiera parte da `fx.run` (o `board.animate` da fuori): `stop()` le annulla dal proprio elenco, senza interrogare il documento. Mai `el.animate` diretto sulla scacchiera.
- L'intensità «sobria» passa da `amp()` e `scaleBy()` di `motion.ts`: ampiezze e opacità al 45%, durate invariate.
- Durante il trascinamento `pointermove` salva solo le coordinate; un solo `requestAnimationFrame` scrive il `transform`. Il layout si legge una volta, al `pointerdown`.
- Le viste si adattano con container query (ogni `.zone` è un contenitore): la scacchiera prende l'altezza, le zone laterali si restringono. Testi e pulsanti entro circa 500 px dalla scacchiera, più lontano solo forme grandi.
- Gli spazi vengono dalla scala `--s1`…`--s7` (4 8 12 16 24 32 48 a 16 px, in `rem`: crescono con la finestra). Nessun testo sotto i 13 px.
- Contrasto AA verificato dai test (`color.test.ts`): le etichette dei giudizi usano testo nero, tranne Errore grave che lo usa bianco; le coordinate si calcolano con `readableOn`.
- La scacchiera si usa anche da tastiera (frecce, Invio, Esc) quando `attachInput` è attivo.
- Versione breve degli effetti per le partite dal vivo (massimo 400 ms, tranne il matto): da fare in fase 1.
- Le crepe di Errore grave sono geometria pura in `src/board/crack.ts`, con test; si disegnano nel livello `.cb-under`, sopra le case e sotto i pezzi.
- Token in `src/ui/tokens.css`: fondo `--floor` `#0c0d0c`, testo `--ink`, secondario `--soft`. Raggi diversi: `--r-board` (circa 7 px), `--r-control` (14 px), `--r-main` (18 px). Niente schede: hanno uno sfondo solo i controlli (`.b`).
- L'azione principale (`.b.primary`, `.b.main`) ha il colore delle case chiare, con il testo scelto da `textOnLight`: cambia con la scacchiera.
- Una sola scacchiera per tutta l'app: la crea `Stage.svelte` e le viste la guidano da `stage.board`. Il suo posto viene da `frameFor` (`ui/frame.ts`, con test) e il viaggio tra le sezioni è un solo `transform` di 620 ms (`travel`). Una vista non crea mai una scacchiera principale sua.
- I contenuti stanno in due `.zone` (`left`, `right`) ai lati della scacchiera e si danno il cambio con `zoneIn`/`zoneOut` (solo opacità).
- La luce (`Light.svelte`) è fatta di livelli già disegnati di cui cambia l'opacità. Le viste la chiedono con `showLight`; `allowedScene` lascia passare solo il tempo quando `light.live` è vero. Le colonne del tempo (`TimeColumn.svelte`) scorrono con un solo `transform` per tutto il tempo rimasto.
- L'intensità della luce è limitata da `glowFor` (`ui/light.ts`) perché il testo sopra resti AA; nella zona di chi muove tutto il testo è primario. Lo verificano `light.test.ts` e `color.test.ts`.
- Nessuna transizione su colori o sfondi, nemmeno al passaggio del mouse: cambiano subito. Ciò che deve sfumare lo fa con l'opacità.
- Le icone sono Phosphor (`@phosphor-icons/core`), incorporate da `ui/icons.ts`: contorno di base, piena quando attiva, sempre con l'etichetta.
- La partita in Gioca vive in `play/session.svelte.ts` e sopravvive al cambio di sezione. Per ora è solo la partita demo; la fase 1 riempirà lo stesso `Game` con le partite di Lichess.
- Durante una partita ogni mossa si gioca con il giudizio neutro (`good`, o `mate`): nessuna etichetta, nessun colore di giudizio.
- Sotto il 10% del tempo le cifre dell'orologio usano `--amber-text`, a ogni misura; la colonna ambra è limitata da `lowGlow` (`ui/light.ts`) perché quelle cifre restino AA.
- La linea in cima alla colonna del tempo vive solo nel margine tra scacchiera e contenuti (`--gutter-left`, `--gutter-right`) e lì sfuma: nessun testo può stare in quel margine. Lo verifica `e2e/run.mjs` a ogni misura.
- La luce di una mossa giudicata viene da `lightCues` e `playLight` (`ui/moveLight.ts`, con test): la usa l'anteprima di Aspetto e la userà Rivedi. Al picco (`flash`) la classe `lit` rende primario anche il testo secondario.
- Controlli condivisi: `Segmented.svelte` (scelta tra poche voci), `Switch.svelte` (acceso/spento), `Strip.svelte` (campioni grandi a scelta singola), `.quiet` (azione di solo testo e icona, per ciò che si usa di rado), `dialog.sheet` (Cerca e Scorciatoie).
- Aspetto sta tutta nello schermo a 21:9 senza scorrere, anche in finestra affiancata; scorre solo su portatile e telefono. Lo verifica `e2e/run.mjs`.
- In `e2e/run.mjs` ogni controllo che segue un tasto o un clic aspetta lo stato con `settles` (o `says`, `openSearch`): mai leggere indirizzo, DOM o `localStorage` subito dopo un gesto.
- Il tempo che passa si prova in browser con l'orologio finto di Playwright (`page.clock`): le animazioni WAAPI però restano in tempo reale.
- «Torna ai valori iniziali» non tocca il link della musica: non fa parte dell'aspetto.
