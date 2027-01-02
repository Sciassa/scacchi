# Scacchi

Un altro modo di usare [Lichess](https://lichess.org): giochi le tue partite, le rivedi con l'analisi e ti alleni sui tuoi errori, senza cambiare pagina. È pensata per un monitor largo (21:9) e funziona su un portatile 16:9 e sul telefono.

**Provala: <https://sciassa.github.io/scacchi/>**

![Una partita: la scacchiera al centro, il tempo dei due giocatori ai lati](docs/immagini/partita.png)

Non è un sito di Lichess e non ne fa parte: usa le sue [API pubbliche](https://lichess.org/api). Partite, puzzle, aperture, finali e tornei vengono da Lichess; l'analisi di una partita che Lichess non ha analizzato la fa Stockfish nel tuo browser, a partita finita.

## Come si usa

Si apre e basta: non c'è niente da installare.

- **Prova subito, senza account.** Parte una partita contro un avversario d'esempio, e ogni sezione si apre con partite d'esempio giocate davvero su Lichess.
- **Accedi con Lichess.** Serve per giocare e per leggere le tue partite. La password la scrivi solo su lichess.org: l'app riceve un permesso che resta nel tuo browser. Uscendo dall'app (il tuo nome, in basso nella barra, apre il tuo profilo: lì c'è «Esci da Lichess») il permesso viene revocato; lo puoi togliere anche dalle impostazioni di sicurezza del tuo account su Lichess.

Le sette sezioni:

| Sezione | A cosa serve |
|---|---|
| **Gioca** | Una partita su Lichess: contro un avversario casuale, un amico o il computer, con il tempo che scegli. |
| **Rivedi** | Le tue partite. Per ognuna: com'è andata fase per fase, gli errori più pesanti, che cosa c'era di meglio. |
| **Allenati** | Dieci minuti al giorno: i tuoi errori che tornano nel giorno giusto, i puzzle di Lichess sui temi dove rendi meno, i finali, dove perdi tempo. |
| **Aperture** | Cosa giochi, come lo impari, cos'altro esiste: tre aperture ti bastano, e ognuna si impara in cinque passi. |
| **Osserva** | Le trasmissioni dei tornei, con tutte le scacchiere di un turno insieme. |
| **Analisi** | Una scacchiera libera: muovi i pezzi di tutti e due, incolli una posizione o una partita, e Stockfish la guarda con te. Chiusa durante una partita. |
| **Aspetto** | Scacchiera, pezzi e i loro colori, effetti, velocità con cui scorrono le mosse, suoni, e i tuoi dati. |

![Il riepilogo di una partita: com'è andata, fase per fase](docs/immagini/riepilogo.png)

![Le tue aperture: una col Bianco e due col Nero](docs/immagini/aperture.png)

Da tastiera: `Ctrl+K` cerca qualsiasi cosa, `?` mostra le scorciatoie, le frecce scorrono le mosse.

### Fair play

Durante una partita dal vivo l'app non mostra nessun aiuto e non ne chiede: niente motore, aperture, finali, valutazioni o suggerimenti, nemmeno se la partita è cominciata sul sito di Lichess o in un'altra scheda. Le altre sezioni si chiudono e si riaprono a partita finita.

### I tuoi dati

Tutto ciò che l'app ricorda (partite scaricate, esercizi, aperture, preferenze) sta nel tuo browser, separato per account. Non c'è un server dell'app: le sole richieste vanno a Lichess. In **Aspetto, I miei dati** puoi salvare un file, ricaricarlo su un altro computer o cancellare tutto.

## Avviarla sul proprio computer

Serve [Node.js](https://nodejs.org) 22.12 o successivo.

```bash
git clone https://github.com/Sciassa/scacchi.git
cd scacchi
npm install
npm run dev
```

Poi si apre l'indirizzo che compare (di solito `http://localhost:5173`). Aggiungendo `?demo` l'app usa solo i dati d'esempio e non contatta Lichess.

| Comando | Che cosa fa |
|---|---|
| `npm run dev` | Sviluppo, con ricarica immediata. |
| `npm run verify` | Tipi, lint, test, build e controllo del motore: ciò che deve passare prima di pubblicare. |
| `npm run build` e `npm run preview` | La build di produzione, servita come su GitHub Pages. |
| `npm run e2e` | Le prove nel browser contro un finto Lichess (richiede la build). |
| `npm run test:engine` | Il motore vero confrontato con le analisi di Lichess (circa mezz'ora). |

L'accesso a Lichess funziona dall'indirizzo pubblicato e da `localhost`. Chi pubblica una copia propria non deve cambiare nulla: Lichess non chiede di registrare l'app. Il sito si pubblica da solo su GitHub Pages a ogni modifica di `main` (`.github/workflows/deploy.yml`).

Le regole del progetto e le scelte fatte stanno in [`CLAUDE.md`](CLAUDE.md); il progetto completo in [`PROMPT.md`](PROMPT.md).

## Licenza e crediti

Il codice è libero, con licenza [GPL 3.0 o successiva](LICENSE).

- I dati sono di [Lichess](https://lichess.org), tramite le sue API. Il catalogo delle aperture è [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- Regole e notazione: [chessops](https://github.com/niklasf/chessops) di Niklas Fiekas (GPL 3.0 o successiva).
- Analisi: [Stockfish](https://stockfishchess.org) nella versione per il browser di [Nathan Rugg](https://github.com/nmrugg/stockfish.js) (GPL 3.0), senza modifiche.
- Carattere [Mona Sans](https://github.com/github/mona-sans) (SIL OFL 1.1), icone [Phosphor](https://phosphoricons.com) (MIT).
- I pezzi e i loro autori sono elencati nella pagina **Crediti** dell'app e in [`riferimento/pezzi/`](riferimento/pezzi/).
- Le spiegazioni delle aperture sono scritte a mano a partire dalle fonti elencate in [`src/openings/data/FONTI.md`](src/openings/data/FONTI.md).
