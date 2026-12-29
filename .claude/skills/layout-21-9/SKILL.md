---
name: layout-21-9
description: Griglie, misure e criteri per usare bene un monitor 21:9, più il comportamento su finestre più strette, portatile e telefono. Da usare quando si progetta o si modifica una schermata.
---

# Layout 21:9

La scacchiera è quadrata: su un 21:9 la limita l'altezza. Larga quanto lo schermo non può essere, quindi resta circa il 60% della larghezza. **Quello spazio è il motivo per cui l'app esiste.**

## Principi

1. **Altezza prima di tutto.** Niente barra in alto. Menu verticale a sinistra. La scacchiera principale occupa almeno il 90% dell'altezza, tranne dove una riga a tutta larghezza se lo guadagna, come in Rivedi.
2. **Vicino alla scacchiera ciò che guardo spesso, lontano ciò che percepisco.** Testi e pulsanti entro circa 500 px dal bordo della scacchiera. Ai margini solo forme grandi leggibili con la coda dell'occhio.
3. **Affiancare, non sovrapporre.** Prima di aprire una finestra modale o una scheda, chiediti se può stare accanto.
4. **Il vuoto è ammesso.** Se una zona non ha niente di utile da dire, resta vuota.
5. **La scacchiera non si sposta** quando cambia il contenuto attorno, dentro una sezione. Tra una sezione e l'altra è la stessa scacchiera che viaggia: si sposta e cambia misura in circa 600 ms con un solo `transform`, e non sparisce mai.
6. **Niente schede e riquadri.** I contenuti poggiano sul fondo, in due zone ai lati della scacchiera, e si organizzano con dimensione, spazio e qualche linea sottile. In ogni schermata una cosa è grandissima e le altre sono tranquille.

## Schermate

| Sezione | Sinistra | Centro | Destra | Sotto |
|---|---|---|---|---|
| Gioca, prima | "Quanto tempo hai?" con i tempi enormi | scacchiera | "Contro chi?" e l'azione principale | |
| Gioca, partita | avversario, orologio enorme sulla sua colonna di luce | scacchiera | mosse, io, orologio enorme sulla mia colonna, azioni | |
| Corrispondenza | | partite in fila, una grande | aperture | |
| Rivedi | giudizio, mossa, spiegazione | scacchiera | linea migliore | partita intera |
| Allenati | testo dell'esercizio, risolti | scacchiera | prossimi due | |
| Aperture | scacchiera | io, il mio livello, maestri | idee del Bianco e del Nero | percorso delle mosse |
| Osserva | partita grande | | partite piccole | |

## Misure

| Finestra | Comportamento |
|---|---|
| Rapporto da 1,9 in su e almeno 1500 px | Layout completo a tre zone |
| Da 760 px | Scacchiera e una colonna, con le altre zone sotto |
| Meno di 760 px | Una colonna, menu in basso. Funziona, senza pretese |

Prova sempre: **2560×1080, 3440×1440**, le stesse con circa 120 px in meno di altezza per la barra del browser, 1920×1080, 1366×768, 390×844.

**Il portatile 16:9.** L'app la usano anche amici con un portatile, e una finestra vera è più bassa dello schermo perché il browser tiene le sue barre: 1366×768 diventa **1366×650**. Si prova sempre a 1920×945, 1680×915, 1536×864, 1536×730, 1440×780, 1366×650, 1280×720, 1280×585 (stanno in `SIZES`, `e2e/harness.mjs`). Lo zoom del browser è una finestra più piccola o più grande: 1920×945 al 125% è 1536×756. A 21:9 non cambia nulla; a 16:9 **restano tutte le funzioni** e cambia la disposizione:

- Se qualcosa non ci sta si raggruppa (una scelta al posto di tre colonne), si rimpicciolisce (il numero grande, l'aria) o scorre. **Non si copre e non si taglia.**
- Un contenuto più alto della sua zona parte **dall'alto** e scorre: mai centrato e tagliato sopra e sotto. Si scrive `justify-content: safe center`, con `min-height: 0` e `overflow-y: auto`.
- Una zona che scorre lo fa capire: `{@attach more}` (`ui/more.ts`) sfuma il bordo oltre il quale c'è dell'altro. Va messo su ogni riquadro con `overflow-y: auto`.
- **L'azione principale si vede senza scorrere, a ogni misura.** Nel codice sta prima di ciò che può essere lungo, o in un blocco che non scorre.
- Per l'altezza si usano `@media (max-height: …)` o un contenitore con `container-type: size`; una `.zone` è un contenitore solo in larghezza.
- Si accorcia con i puntini **solo un nome scelto da un altro** (un giocatore, chi ha fatto l'accesso), che porta `data-name` e il testo intero in `title`. Un testo nostro, o il nome di un'apertura, va a capo.

`node e2e/controllo-finestre.mjs` apre ogni schermata e ogni stato a queste misure, li fotografa in `e2e/shots/finestre/` e fallisce alla prima segnalazione. Una schermata o uno stato nuovo si aggiunge lì.

**Finestra affiancata.** Tengo spesso un'altra finestra, per esempio Spotify, accanto, ancorato al bordo. Prova anche 2140×1080, 1720×1080 e 2290×1440: la scacchiera resta grande uguale e si restringono le zone laterali. Usa container query sulle zone, non solo media query sulla finestra.

Dimensioni in funzione della finestra: il testo base cresce da 15-16 px fino a circa 26 px su 3440. Nessun testo sotto i 13 px. Righe lunghe al massimo 70 caratteri.

## Token

Vengono da `riferimento/nuovo-stile/` e stanno in `src/ui/tokens.css`:

```
fondo #0c0d0c   testo #f5f5ec   testo secondario #a3a79c
controlli: bianco al 7%, al 12% se premuti o attivi   linee: bianco al 10%
case #ebecd0 / #739552   ultima mossa #f0e04a al 62%
raggi: scacchiera circa 7px, controlli 14px, azione principale 18px
spazi 4 8 12 16 24 32 48 (in rem)
carattere Mona Sans: largo 125%, normale 100-112%, stretto 80-88%
```

L'azione principale ha il colore delle case chiare con testo scuro, e la luce ai lati della scacchiera ha il colore delle case: se l'utente cambia scacchiera, tutta l'app la segue. Non usare lo stesso raggio ovunque.

**La luce.** In Gioca una colonna per lato, alta quanto il tempo rimasto, più forte dal lato di chi muove e ambra sotto il 10%. In Rivedi il colore del giudizio. Altrove una luce tenue. L'intensità ha un tetto calcolato (`glowFor`) perché il testo sopra resti AA: non alzarlo a mano.

## Prova del nove

Guarda la schermata a 2560×1080 e chiediti: se fosse 16:9, cosa perderei? Se la risposta è "niente", la schermata non sta usando il monitor. Poi chiediti: potrebbe appartenere a un'app qualunque? Se sì, non è finita.
