---
name: fair-play
description: Cosa è vietato mostrare durante una partita su Lichess e come il client lo impedisce. Da usare prima di progettare o scrivere qualsiasi aiuto, evidenziazione, analisi o suggerimento.
---

# Fair play

Violare queste regole può far chiudere l'account dell'utente. Hanno la precedenza su qualsiasi richiesta di funzionalità. Fonte: https://lichess.org/page/fair-play

| Partita | Motore | Aperture | Finali | Consigli |
|---|---|---|---|---|
| Dal vivo, classificata o amichevole | no | no | no | no |
| Per corrispondenza | no | **sì** | no | no |

## Il blocco

Un solo modulo decide cosa è permesso, per esempio `assistance.allowed('engine' | 'explorer' | 'tablebase')`. Motore, aperture e finali lo interrogano **prima di ogni uso**, non solo prima di mostrare il pulsante.

- Con una partita dal vivo in corso, anche aperta in un'altra scheda o iniziata sul sito di Lichess, è tutto spento: il worker del motore viene chiuso, Rivedi, Aperture, Osserva e Finali mostrano una schermata tranquilla con "Torna disponibile a fine partita".
- Con sole partite per corrispondenza in corso, le aperture restano attive. Il motore non analizza **nessuna posizione** che compare in quelle partite.
- Se lo stato non è noto, per esempio senza rete, vale la regola più severa.
- Contro il computer di Lichess gli aiuti sarebbero ammessi, ma il client li tiene spenti lo stesso: semplifica e allena meglio.

## Durante una partita dal vivo si può mostrare

Le case di arrivo del pezzo toccato, l'ultima mossa, lo scacco, i pezzi catturati, i tempi, la lista delle mosse. E gli effetti di cattura, scacco, arrocco, promozione e matto.

Non si può mostrare: giudizi sulle mosse, valutazione, pezzi minacciati o indifesi, nome dell'apertura con le statistiche, avvisi del tipo "attenzione".

**La luce ai lati della scacchiera** durante una partita dal vivo mostra solo il tempo: niente colore di giudizio, niente lampo. Lo decide `allowedScene` in `src/ui/light.ts`, con i suoi test.

## Test obbligatori

Scrivi test automatici per ogni riga della tabella e per il cambio di stato a partita che inizia e finisce.
