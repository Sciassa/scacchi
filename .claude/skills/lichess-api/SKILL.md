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

Chiedi solo i permessi che servono, e solo quando servono:

| Permesso | Per |
|---|---|
| `board:play` | giocare, creare sfide, giocare contro il computer |
| `challenge:read` `challenge:write` | ricevere, accettare e rifiutare sfide |
| `puzzle:read` `puzzle:write` | puzzle mai visti, temi deboli, invio dei risultati |
| `study:read` `study:write` | repertorio negli Studi, tornei trasmessi |

## Limiti

- **Una richiesta alla volta.** Passa tutto da una coda unica con priorità: mosse della partita, poi azioni dell'utente, poi import in sottofondo. Gli stream aperti restano fuori dalla coda.
- **429:** ferma la coda, aspetta almeno 60 secondi, riprova piano. L'utente vede un avviso discreto con il tempo rimasto.
- Non scaricare i puzzle in massa.

## Stream

Formato ndjson: un oggetto JSON per riga, righe vuote ogni 7 secondi circa per tenere viva la connessione. Leggi con `response.body.getReader()`, mai aspettando la fine.

- `GET /api/stream/event`: `gameStart`, `gameFinish`, `challenge`, `challengeCanceled`, `challengeDeclined`. **Ne esiste uno solo per token: aprirne un secondo chiude il primo.** Se l'app è aperta in due schede, solo una lo tiene (Web Locks o BroadcastChannel).
- `GET /api/board/game/stream/{gameId}`: la prima riga è `gameFull`, poi `gameState`, `chatLine`, `opponentGone`. Tempi in millisecondi. `moves` è la partita intera in UCI: ricostruisci sempre da lì, così la riconnessione è gratis.
- Se per più di 15 secondi non arriva nulla, chiudi e riapri con attese crescenti.

## Giocare

- **Avversario casuale:** `POST /api/board/seek`, `time` in minuti e `increment` in secondi. Solo Rapid o più lento, oppure `days` per la corrispondenza. La ricerca resta attiva finché la connessione è aperta: chiuderla la annulla. Apri prima lo stream degli eventi.
- **Amico:** `POST /api/challenge/{username}`. **Link aperto:** `POST /api/challenge/open`. **Computer:** `POST /api/challenge/ai`. Qui funziona anche il Blitz. Il Bullet mai.
- **Mossa:** `POST /api/board/game/{gameId}/move/{uci}`. Poi `resign`, `abort`, `draw/{yes|no}`, `takeback/{yes|no}`, `claim-victory`, `claim-draw`.
- **Premove:** non esiste nelle API. Lo gestisce il client e lo invia appena arriva la mossa avversaria, se è ancora legale.
- **Orologio:** parti dal valore dell'ultimo `gameState` e scala in locale. Non correggere all'indietro sotto gli occhi dell'utente.

## Dati

| Cosa | Endpoint | Note |
|---|---|---|
| Partite in corso | `GET /api/account/playing` | le più urgenti per prime |
| Le mie partite | `GET /api/games/user/{me}` | `Accept: application/x-ndjson`, `clocks=true&evals=true&division=true&opening=true`. Fino a 60 al secondo. Usa `since` per gli aggiornamenti |
| Orologi | campo `clocks` | centesimi di secondo |
| Valutazioni | campo `analysis` | solo se la partita è già stata analizzata su Lichess. Non c'è un endpoint per chiederne l'analisi: usa Stockfish in locale |
| Puzzle | `GET /api/puzzle/batch/{tema}` | `nb` da 1 a 50, `difficulty`. Con login, solo puzzle mai visti |
| Risultati puzzle | `POST /api/puzzle/batch/{tema}` | `{solutions:[{id, win, rated}]}` |
| Temi deboli | `GET /api/puzzle/dashboard/{giorni}` | `themes`, con risultati per tema |
| Aperture, maestri | `https://explorer.lichess.org/masters` | serve il login, qualsiasi token |
| Aperture, il mio livello | `https://explorer.lichess.org/lichess` | `speeds`, `ratings` a gruppi: 0, 1000, 1200 fino a 2500 |
| Aperture, io | `https://explorer.lichess.org/player` | `player`, `color`. Risponde in ndjson con aggiornamenti mentre indicizza: mostra subito i dati parziali e `queuePosition` |
| Finali | `https://tablebase.lichess.org/standard?fen=` | fino a 7 pezzi, senza login. `moves` con `category` e `dtz`, dal punto di vista di chi muove **dopo** la mossa |
| Valutazioni pronte | `GET /api/cloud-eval` | poche posizioni ogni tanto, non per intere partite |
| Studi | `POST /api/study`, `POST /api/study/{id}/import-pgn`, `POST /api/study/{id}/{capitolo}/moves`, `GET /api/study/{id}.pgn` | massimo 64 capitoli per studio, 30 studi nuovi al giorno |
| Tornei | `GET /api/broadcast/top` senza login, `GET /api/stream/broadcast/round/{id}.pgn` con `study:read` | a ogni mossa arriva il PGN intero della partita |

Salva in IndexedDB le risposte delle aperture per almeno qualche giorno: cambiano poco e risparmi richieste.
