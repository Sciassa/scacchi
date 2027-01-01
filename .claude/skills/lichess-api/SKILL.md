---
name: lichess-api
description: Regole, endpoint, permessi e insidie delle API di Lichess usate da questo progetto. Da usare per login, partite dal vivo, sfide, import delle partite, puzzle, aperture, studi, finali e tornei.
---

# API di Lichess

Fonte ufficiale, da consultare prima di usare un campo non elencato qui:
- Specifica: https://github.com/lichess-org/api, file `doc/specs/lichess-api.yaml` e cartelle `tags/` e `schemas/`
- Client di esempio, tutto nel browser e su GitHub Pages: https://github.com/lichess-org/api-demo. Leggi `src/auth.ts`, `src/ndJsonStream.ts`, `src/game.ts`, `src/seek.ts`.

Questa skill riassume la specifica letta il 26 dicembre 2026. Se non coincide con quella attuale, vale quella attuale.

## Login

OAuth2 Authorization Code con PKCE, senza server e senza registrare l'app.
- Autorizzazione: `https://lichess.org/oauth`. Token: `POST https://lichess.org/api/token`. Uscita: `DELETE /api/token`.
- `client_id`: una stringa unica a scelta. Solo `code_challenge_method=S256`. Usa e verifica `state`.
- Il token dura circa un anno, non esiste il refresh. Può essere lungo almeno 512 caratteri.
- `redirect_uri` è l'indirizzo della pagina: deve funzionare sia in locale sia sotto `/scacchi/`.

Un accesso nuovo chiede tutti i permessi insieme, così la pagina di Lichess compare una volta sola. Chi ha un token di prima (solo i primi tre) continua a giocare: il resto si chiede la prima volta che entra in una sezione che lo usa, con una riga che dice a cosa serve (`ui/Permission.svelte`). Il token vecchio si revoca quando arriva quello nuovo; se l'utente dice di no, resta valido.

| Permesso | Per |
|---|---|
| `board:play` | giocare, creare sfide, giocare contro il computer |
| `challenge:read` `challenge:write` | ricevere, accettare e rifiutare sfide |
| `puzzle:read` `puzzle:write` | puzzle mai visti, temi deboli, invio dei risultati |

I permessi del token stanno accanto al token (`scopes`). Se Lichess risponde 403 «Missing scope», `scopesMissing` lo ricorda e la sezione chiede il permesso.

## Limiti

- **Una richiesta alla volta**, verso tutti e tre gli host insieme. Passa tutto da una coda unica con priorità: mosse della partita, azioni di partita, ciò che l'utente sta guardando, import in sottofondo. Gli stream aperti restano fuori dalla coda. Una lettura in volo cede il passo a una mossa.
- **Ciò che l'utente guarda passa davanti a ciò che si scarica da solo.** Una richiesta di una sezione interrompe una lettura lunga di sottofondo (lo scaricamento delle partite), che riprende da dove era dopo 2,5 secondi: Lichess deve aver visto chiudersi la richiesta tagliata, o ne conterebbe due insieme.
- **Errori 5xx.** Su una lettura di una sezione la coda riprova da sola dopo 2, 5 e 15 secondi, e la schermata lo dice («Lichess ha risposto con un errore (502): riprovo da solo tra 2 secondi»). Mai su una mossa, un'azione di partita o un invio: quelli non si rimandano alla cieca. Dopo il quarto errore la schermata dice che Lichess non manda il dato e offre «Riprova».
- **Mai un'attesa muta.** Dopo 3 secondi si dice che cosa si aspetta, dopo 10 c'è «Riprova» (`ui/Waiting.svelte`). Una richiesta ritirata o rifiutata mentre la schermata è aperta va rifatta: nessuna schermata resta su «Chiedo a Lichess…» senza che qualcuno stia chiedendo.
- **Tre host:** `lichess.org`, `explorer.lichess.org`, `tablebase.lichess.org`. Il token va ai primi due; alla tablebase mai (non lo accetta nemmeno il suo CORS).
- **Scopo dichiarato:** ogni richiesta che non serve a giocare porta `purpose`, e il blocco del fair play decide prima che parta (skill `fair-play`).
- **429:** ferma la coda, aspetta almeno 60 secondi, riprova piano. L'utente vede un avviso discreto con il tempo rimasto.
- Non scaricare i puzzle in massa.

## Stream

Formato ndjson: un oggetto JSON per riga, righe vuote ogni 7 secondi circa per tenere viva la connessione. Leggi con `response.body.getReader()`, mai aspettando la fine.

- `GET /api/stream/event`: `gameStart`, `gameFinish`, `challenge`, `challengeCanceled`, `challengeDeclined`. **Ne esiste uno solo per token: aprirne un secondo chiude il primo.** Se l'app è aperta in due schede, solo una lo tiene (Web Locks o BroadcastChannel).
- `GET /api/board/game/stream/{gameId}`: la prima riga è `gameFull`, poi `gameState`, `chatLine`, `opponentGone`. Tempi in millisecondi. `moves` è la partita intera in UCI: ricostruisci sempre da lì, così la riconnessione è gratis.
- Se per più di 15 secondi non arriva nulla, chiudi e riapri con attese crescenti.

## Giocare

- **Avversario casuale:** `POST /api/board/seek`, modulo con `rated`, `time` in **minuti** e `increment` in **secondi**. Solo Rapid o più lento, oppure `days` per la corrispondenza. La ricerca resta attiva finché la connessione è aperta: chiuderla la annulla. Apri prima lo stream degli eventi e aspetta che sia attivo: la partita arriva lì come `gameStart`, non come risposta alla ricerca.
- **Accoppiamento rapido:** una ricerca classificata, con variante normale, colore casuale e un tempo tra quelli dei pulsanti di Lichess (10+0, 10+5, 15+10, 30+0, 30+20) viene offerta anche al gruppo dell'accoppiamento rapido, dove l'avversario arriva in pochi secondi. Perciò non mandare `color` né `ratingRange`. Un'amichevole resta nella lista finché qualcuno la sceglie: può volerci molto di più.
- **La categoria di un tempo** la decide la durata stimata: secondi iniziali + 40 × incremento. UltraBullet sotto 30, Bullet sotto 180, Blitz da 180 a 479, Rapid da 480 a 1499, Classical da 1500. Così `5+5` (500) e `8+0` (480) sono Rapid, `7+1` (460) è Blitz. Nell'app la calcola solo `speedOf` (`play/options.ts`).
- **Limiti dei tempi** (da `doc/specs`): nella ricerca `time` va da 0 a 180 **minuti** e `increment` da 0 a 180 secondi; nelle sfide (amico e computer) `clock.limit` va da 0 a 10800 **secondi** (0, 15, 30, 45, 60, 90 e poi multipli di 60) e `clock.increment` da 0 a **60**. L'app usa solo minuti interi, e con più di 60 secondi per mossa spegne la sfida e dice perché.
- **Da un'app che non è Lichess:** uno sconosciuto solo a Rapid e Classical; amico e computer da Blitz in su; Bullet mai. Ciò che Lichess rifiuterebbe l'app non lo chiede (`refusal`).
- Se la connessione della ricerca si chiude senza `gameStart`, la ricerca è scaduta: aspetta un paio di secondi (il `gameStart` può essere in viaggio), riprova una volta, poi chiedi all'utente.
- **Amico:** `POST /api/challenge/{username}` con `rated`, `clock.limit` e `clock.increment` in **secondi** e `keepAliveStream=true`: la risposta resta aperta e finisce con `{"done":"accepted"}` o `{"done":"declined"}`. Per annullare: `POST /api/challenge/{id}/cancel`. **Link aperto:** `POST /api/challenge/open`. **Computer:** `POST /api/challenge/ai` con `level` da 1 a 8 e `clock.limit` in **secondi**. Qui funziona anche il Blitz. Il Bullet mai.
- **Sfide ricevute:** evento `challenge` sullo stream degli eventi, poi `POST /api/challenge/{id}/accept` o `/decline`. Arrivano anche `challengeCanceled` e `challengeDeclined`.
- `gameStart` porta `game.compat.board`: se è falso (Bullet, per esempio) la partita non si può giocare da qui. Conta comunque come partita in corso per il fair play.
- **Mossa:** `POST /api/board/game/{gameId}/move/{uci}`. Poi `resign`, `abort`, `draw/{yes|no}`, `takeback/{yes|no}`, `claim-victory`, `claim-draw`.
- **Arrocco:** invia la forma normale (`e1g1`). In lettura accetta anche «il re prende la torre» (`e1h1`), che è la forma di chessops. Promozione con la lettera finale (`e7e8q`).
- **Premove:** non esiste nelle API. Lo gestisce il client e lo invia appena arriva la mossa avversaria, se è ancora legale.
- **Orologio:** parti da `wtime` e `btime` dell'ultimo `gameState` e scala in locale con `performance.now()`. Non correggere all'indietro sotto gli occhi dell'utente. **Gli orologi partono solo dopo la prima mossa di entrambi**: prima vale `expiration` (`idleMillis`, `millisToMove`), scaduto il quale la partita si annulla. L'orologio locale non decide mai la fine: a zero si aspetta il server.
- **Stati:** `gameState.status` vale `created`, `started`, `aborted`, `mate`, `resign`, `stalemate`, `timeout` (avversario andato via), `draw`, `outoftime`, `insufficientMaterialClaim`, `cheat`, `noStart`, `unknownFinish`, `variantEnd`. `winner` può mancare: `outoftime` senza vincitore è una patta, perché chi resta non ha materiale per dare matto. Uno stato sconosciuto si tratta come «partita chiusa da Lichess». `wdraw`, `bdraw`, `wtakeback`, `btakeback` dicono chi ha un'offerta aperta. Una ripresa accettata accorcia `moves`.
- **Patta per ripetizione o per le cinquanta mosse:** non è automatica (lo diventa solo alla quinta ripetizione o alle 75 mosse). Va reclamata con `claim-draw`; il client la calcola da `moves` e mostra il pulsante, come fa il sito.
- **Avversario sparito:** `opponentGone` con `claimWinInSeconds`; dopo quel tempo `claim-victory`.
- **Variazione del punteggio:** `ratingDiff` dentro `gameFinish`, sullo stream degli eventi. Può mancare o arrivare dopo la fine vista sullo stream della partita.
- **Chat:** `POST /api/board/game/{id}/chat`, modulo con `room=player` e `text` (al massimo 140 caratteri). Il messaggio torna sullo stream della partita come `chatLine` con il mio nome: si mostra quello, una volta sola, e mai una copia locale. È un'azione di partita come le altre (priorità `game`).

## Insidie imparate

- **Il browser rimanda da solo un POST** se la connessione riusata viene chiusa: una mossa già giocata può tornare come 400 «Not your turn». Un rifiuto non basta per riportare indietro il pezzo: riapri lo stream e guarda se la mossa è in `moves`.
- **Rete caduta durante una mossa:** non rimandarla alla cieca. Riapri lo stream, e rimandala solo se manca ed è ancora il tuo turno.
- **429 durante una partita:** la mossa aspetta il minuto in testa alla coda; l'orologio intanto scorre davvero, e va detto all'utente.
- **Stream degli eventi unico per token:** due schede se lo contendono. Lo tiene una sola, con un Web Lock; l'altra offre «Gioca qui».
- **CORS:** `lichess.org` risponde a qualsiasi origine e ammette l'intestazione `Authorization`. Senza token `/api/account` risponde 401 in JSON.
- **Senza account non si prova nulla di vero.** Le prove usano `e2e/fake-lichess.mjs`: quando la specifica cambia, va aggiornato insieme al client.

## Dati

| Cosa | Endpoint | Note |
|---|---|---|
| Partite in corso | `GET /api/account/playing` | le più urgenti per prime |
| Le mie partite | `GET /api/games/user/{me}` | `Accept: application/x-ndjson`, `perfType=rapid,classical`, `max`, `since`, `until`, `clocks=true&evals=true&accuracy=true&opening=true&division=true`. Le più recenti per prime, fino a 60 al secondo per le proprie |
| Una partita | `POST /api/games/export/_ids` | corpo `text/plain` con l'id, stessi parametri, `Accept: application/x-ndjson`. **Mai `GET /game/export/{id}` dal browser:** con `Authorization` parte prima una richiesta `OPTIONS`, e lila (`HttpRequestHandler`, `isApiOrApp`) risponde 404 a ogni percorso che non comincia con `/api/` e non finisce con `.pgn`. Vale per ogni richiesta nuova: solo percorsi `/api/` |
| Analisi | campo `analysis` | solo se la partita è già stata analizzata su Lichess. Non esiste un endpoint per chiederla: quando manca la partita la analizza Stockfish nel browser (skill `analisi`), senza chiedere nulla a Lichess |
| Precisione | `players.{colore}.analysis.accuracy` e `.phases` | con `accuracy=true`; `phases` ha `opening`, `middlegame`, `endgame`, solo per le fasi giocate |
| Orologi | campo `clocks` | centesimi di secondo; può avere una voce in più delle mosse |
| Puzzle | `GET /api/puzzle/batch/{tema}` | `nb` da 1 a 50 (15 di norma), `difficulty`. Con login, solo puzzle mai visti. Risponde `puzzles` e `glicko` |
| Risultati puzzle | `POST /api/puzzle/batch/{tema}` | corpo **JSON** `{"solutions":[{"id","win","rated"}]}`; risponde `rounds` con `ratingDiff` |
| Temi deboli | `GET /api/puzzle/dashboard/{giorni}` | `global` e `themes`, ciascuno con `nb`, `firstWins`, `replayWins`, `performance`, `puzzleRatingAvg` |
| Aperture, maestri | `https://explorer.lichess.org/masters` | `play` (UCI separate da virgole) o `fen`, `moves`, `topGames` |
| Aperture, il mio livello | `https://explorer.lichess.org/lichess` | in più `speeds`, `ratings` a gruppi: 0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500 |
| Aperture, io | `https://explorer.lichess.org/player` | `player`, `color`, `speeds`, `modes`, `recentGames`. Risponde in **ndjson**, più volte, mentre indicizza: ogni riga è la risposta intera aggiornata; `queuePosition` dice quanti aspettano prima. 503 se la coda è piena |
| Finali | `https://tablebase.lichess.org/standard?fen=` | fino a 7 pezzi, senza token. `category` della posizione vista da chi muove; quella di ogni mossa descrive la posizione **dopo** la mossa, vista dall'avversario: va invertita. `moves` è ordinato dalla migliore |
| Valutazioni pronte | `GET /api/cloud-eval?fen=` | 404 se la posizione non c'è. `pvs` con `cp` o `mate`, dal punto di vista del Bianco, e `moves` in UCI |
| Tornei | `GET /api/broadcast/top` (`active`, `past`), `GET /api/broadcast/-/-/{turno}` (`games` con `fen`, `lastMove`, `players` con `clock`, `status`), `GET /api/stream/broadcast/round/{turno}.pgn` | `broadcast/top` non chiede permessi. Il turno e lo stream sono segnati `study:read` nella specifica, ma Lichess li dà a chiunque se la trasmissione è pubblica (verificato senza account: 200, con `access-control-allow-origin: *`): li chiediamo **senza token**, perché con un token vorrebbe quel permesso, che l'app non chiede. Lo stream (`application/x-chess-pgn`) manda prima tutte le partite, poi a ogni mossa il PGN intero di quella partita, con `[%clk]` e a volte `[%eval]` nei commenti; l'id della partita si legge da `GameURL`. `players[].clock` nel JSON del turno è in **centesimi di secondo**. `GET /api/broadcast/round/{turno}.pgn` dà tutto il turno in una volta: serve per un turno finito |

Le risposte delle aperture si tengono in IndexedDB (`cache`) per qualche giorno: cambiano poco e si risparmiano richieste.

Verificato sulla specifica ufficiale (`doc/specs`) per le aperture:
- Nelle risposte dell'esploratore l'arrocco è scritto come «il re sulla propria torre» (`e1h1`), come in chessops: anche `play` va scritto così.
- La risposta su una posizione elenca ogni mossa giocata da lì con le sue partite: per contare molte aperture bastano poche richieste (`tools/openings.mjs`, circa 2.450 per tutto il catalogo).

**Il profilo di un giocatore** (`src/profile/`), tre letture pubbliche, con o senza token, scopo `profile`:
- `GET /api/user/{nome}`: `id`, `username`, `perfs.{rapid,…}` con `rating`, `prog` (la variazione nelle ultime partite), `games`, `prov`; `count.{all,win,draw,loss}`; `createdAt`, `seenAt` (millisecondi); `playTime.total` (secondi); `title`, `patron`, `disabled`, `tosViolation`. Un nome che non esiste dà 404.
- `GET /api/user/{nome}/rating-history`: un elenco per categoria, `{ name, points: [[anno, mese, giorno, punteggio]] }`, con **il mese che parte da 0**.
- `GET /api/crosstable/{io}/{lui}`: `{ users: { id: punti }, nbGames }`; i punti sono mezzi punti interi o con `.5`.

**Gli Studi non si usano più.** Il repertorio viveva in uno Studio privato: creato con `shareable: nobody` non lo rileggeva nemmeno il proprietario. Ora ciò che l'utente tiene delle aperture sta in IndexedDB, e l'accesso chiede solo `board:play`, `challenge:read`, `challenge:write`, `puzzle:read`, `puzzle:write`.

## Verificato sul Lichess vero, senza account (26 dicembre 2026)

- **CORS:** `lichess.org` ammette `Authorization` e `Content-Type` (quindi anche il POST in JSON dei puzzle); `explorer.lichess.org` ammette `Authorization`, solo GET; `tablebase.lichess.org` non ammette `Authorization`.
- **Esploratore:** `masters` risponde a chiunque; `lichess` e `player` rispondono **401 senza token**, con una pagina HTML di nginx e non con JSON: un 401 dell'esploratore non significa che il token sia morto e non deve far uscire l'utente.
- **Senza token** rispondono: `puzzle/batch`, `puzzle/daily`, `cloud-eval`, `broadcast/top`, la tablebase.
- Il finto Lichess delle prove fa come lila: un `OPTIONS` fuori da `/api/` riceve 404 e finisce in `fake.refusedPreflights`, che deve restare vuoto.
- `/api/games/user/{utente}` da un centro dati e senza token ha risposto 404: con il token dell'utente non è stato possibile provarlo.
- Un lotto di puzzle chiesto senza token è lo stesso per un po' di tempo, qualunque sia `nb`.
- `clocks` ha spesso una voce in più delle mosse; `analysis` una in meno quando la partita finisce con il matto; una mossa che porta al matto forzato ha `mate` al posto di `eval` e il commento «Checkmate is now unavoidable».

## Dati di esempio

`src/demo/sample/` contiene risposte vere registrate con `node tools/record-sample.mjs` (senza account, una richiesta alla volta, con cache in `.sample-cache/`). Le servono, con la stessa forma delle risposte ufficiali, sia la demo nel browser sia `e2e/fake-lichess.mjs`: il codice è uno solo, `src/demo/lichess/`.
