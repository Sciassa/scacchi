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
5. **La scacchiera non si sposta** quando cambia il contenuto attorno.

## Schermate

| Sezione | Sinistra | Centro | Destra | Sotto |
|---|---|---|---|---|
| Gioca | parete del tempo avversaria | scacchiera | parete del mio tempo, mosse, azioni | |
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

**Finestra affiancata.** Tengo spesso un'altra finestra, per esempio Spotify, accanto, ancorato al bordo. Prova anche 2140×1080, 1720×1080 e 2290×1440: la scacchiera resta grande uguale e si restringono le zone laterali. Usa container query sulle zone, non solo media query sulla finestra.

Dimensioni in funzione della finestra: il testo base cresce da 15-16 px fino a circa 26 px su 3440. Nessun testo sotto i 13 px. Righe lunghe al massimo 70 caratteri.

## Token

Parti da questi, presi dal mockup:

```
sfondo #111316   superficie #181b20   rilievo #23272e
testo #f1f2f4    testo secondario #a0a7b1
case #ebecd0 / #739552   ultima mossa #f0e04a al 62%
raggio 6px   spazi 4 8 12 16 24 32 48
```

La parete del tempo attiva prende il colore delle case scure, mescolato con lo sfondo: se l'utente cambia scacchiera, tutta l'app la segue.

## Prova del nove

Guarda la schermata a 2560×1080 e chiediti: se fosse 16:9, cosa perderei? Se la risposta è "niente", la schermata non sta usando il monitor.
