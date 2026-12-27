---
name: fair-play
description: Cosa è vietato mostrare durante una partita su Lichess e come il client lo impedisce. Da usare prima di progettare o scrivere qualsiasi aiuto, evidenziazione, analisi o suggerimento.
---

# Fair play

Violare queste regole può far chiudere l'account dell'utente. Hanno la precedenza su qualsiasi richiesta di funzionalità. Fonte: https://lichess.org/page/fair-play

Nell'app non c'è nessun motore (skill `analisi`): ciò che potrebbe aiutare sono i dati di Lichess.

| Partita | Analisi e valutazioni | Aperture | Tablebase | Puzzle, trasmissioni | Consigli |
|---|---|---|---|---|---|
| Dal vivo, classificata o amichevole | no | no | no | no | no |
| Stato sconosciuto (senza rete, altra scheda) | no | no | no | no | no |
| Solo corrispondenza | le partite finite sì, le valutazioni di posizioni no | **sì** | no | sì | no |
| Nessuna partita | sì | sì | sì | sì | sì |

## Il blocco

Un solo modulo decide cosa è permesso: `play/assistance.svelte.ts`, con `allowed('review' | 'openings' | 'tablebase' | 'eval' | 'puzzles' | 'watch' | 'effects')`.

- **Lo chiede la coda delle richieste, non le viste.** Ogni richiesta che non serve a giocare dichiara il suo scopo (`purpose`), e `lichess/http.svelte.ts` interroga il blocco prima di metterla in attesa e di nuovo prima di spedirla. Una richiesta vietata fallisce con `forbidden` senza lasciare il browser.
- Quando una partita comincia, `gameStarted` chiama `dropForbidden`: ciò che aspettava non parte, ciò che era in volo viene interrotto.
- Con una partita dal vivo in corso, anche aperta in un'altra scheda o iniziata sul sito di Lichess, Rivedi, Allenati, Aperture e Osserva mostrano una schermata tranquilla, «Torna disponibile a fine partita» (`ui/Closed.svelte`), e la partita prende lo schermo.
- Anche uno stream fuori dalla coda chiede a `assistance` prima di ogni connessione (`gate` di `openStream`): lo stream di una trasmissione si chiude quando comincia una partita e non si riapre finché dura.
- Con sole partite per corrispondenza in corso le aperture restano attive. Tablebase e valutazioni sono chiuse **per ogni posizione**, non solo per quelle di quelle partite: l'app non segue ogni mossa di ogni partita e non saprebbe distinguerle con certezza. È più severo del necessario, di proposito.
- L'import delle partite parte da solo, ma mai durante una partita: aspetta la fine. `Ctrl+K` durante una partita trova solo sezioni e comandi, non partite, avversari o aperture, e il segno degli esercizi in scadenza nella barra non c'è.
- Se lo stato non è noto, per esempio senza rete, vale la regola più severa.
- Contro il computer di Lichess gli aiuti sarebbero ammessi, ma il client li tiene spenti lo stesso: semplifica e allena meglio.
- La demo non conta come partita dal vivo.

## Durante una partita dal vivo si può mostrare

Le case di arrivo del pezzo toccato, l'ultima mossa, lo scacco, i pezzi catturati, i tempi, la lista delle mosse. E gli effetti di cattura, scacco, arrocco, promozione e matto.

Non si può mostrare: giudizi sulle mosse, valutazione, pezzi minacciati o indifesi, nome dell'apertura con le statistiche, avvisi del tipo "attenzione".

**La luce ai lati della scacchiera** durante una partita dal vivo mostra solo il tempo: niente colore di giudizio, niente lampo. Lo decide `allowedScene` in `src/ui/light.ts`, con i suoi test.

## Test obbligatori

Test automatici per ogni riga della tabella, per il cambio di stato a partita che inizia e finisce, e per la coda: `play/assistance.test.ts`. In browser, `e2e/` controlla che con una partita in corso il finto Lichess non riceva nessuna richiesta di analisi, aperture o tablebase.
