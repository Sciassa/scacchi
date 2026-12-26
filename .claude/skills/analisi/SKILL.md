---
name: analisi
description: Come usare Stockfish nel browser, classificare le mosse (Geniale, Errore e le altre) e scrivere spiegazioni vere in italiano. Da usare per Rivedi e per ricavare esercizi dagli errori.
---

# Analisi

## Motore

- Pacchetto npm `stockfish` 19, file `stockfish-19-lite-single.js` e `.wasm`, circa 1,8 MB. Servili dalla nostra cartella pubblica. Le versioni complete pesano circa 99 MB: non usarle.
- Un worker dedicato, dietro un'interfaccia con annullamento. Una posizione nuova interrompe quella vecchia.
- **Due passate:** prima veloce su tutta la partita, così la linea del tempo compare subito. Poi più profonda, con 3 linee, solo dove il giudizio può cambiare.
- Se la partita ha già `analysis` da Lichess, usala e risparmia lavoro. Il motore serve comunque per le linee alternative.
- Salva i risultati: una partita si analizza una volta sola.
- Rispetta il blocco della skill `fair-play`.

## Probabilità di vittoria

Ragiona in probabilità, non in centesimi di pedone:

```
vittoria% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
```

`cp` è dal punto di vista di chi si valuta. Matto a favore 100, contro 0. È la stessa formula di Lichess.

## Giudizi

Perdita = vittoria% prima della mossa (con la migliore) meno vittoria% dopo.

| Giudizio | Regola |
|---|---|
| Errore grave | perdita di almeno 15 punti |
| Errore | almeno 10 |
| Imprecisione | almeno 5 |
| La migliore | è la prima scelta del motore, oppure perde meno di 1 punto |
| Grande mossa | è la migliore e la seconda scelta perde almeno 10 punti |
| Geniale | tutte le condizioni sotto |
| Apertura | la posizione è ancora nel database dei maestri con abbastanza partite |
| Obbligata | era l'unica mossa legale |

Le prime tre soglie corrispondono a quelle di Lichess.

**Geniale è raro.** Servono tutte:
- la mossa è la migliore o quasi, entro 2 punti;
- **offre un pezzo**: dopo la mossa, un mio pezzo (non un pedone) può essere preso, e facendo tutti i cambi su quella casa ci rimetto almeno 1 punto netto, contando anche ciò che la mossa ha catturato. Valori 1, 3, 3, 5, 9. Conta l'offerta, anche se l'avversario fa meglio a non accettarla;
- la posizione non era vinta comunque: la seconda scelta sta sotto il 97%;
- dopo la mossa non sto perdendo: almeno 50%.

**Grande mossa** non si assegna a una ripresa ovvia.

Meglio non assegnare un Geniale vero che regalarne uno falso: se compare ogni partita, non vale più nulla.

Prova la classificazione sulla partita di Morphy del mockup (Parigi 1858). Con il motore lite a profondità 15 queste regole danno:
- Geniali: 10.Cxb5, 13.Txd7, 16.Db8+
- Grandi mosse, tra le altre: 7.Db3, 11.Axb5+
- Errore: 9...b5. Imprecisioni: 4...Axf3, 6...Cf6, 10...cxb5
- Matto: 17.Td8

I giudizi scritti a mano nel mockup differiscono in qualche punto, per esempio 6...Cf6: valgono queste regole. Vicino alle soglie il giudizio può cambiare con la profondità, quindi nei test lascia un margine di 2 punti. Aggiungi una decina di partite già analizzate da Lichess e confronta gli errori.

## Spiegazioni

Generate da regole, senza servizi esterni. **Ogni frase deve essere vera in quella posizione**: si parte da un fatto verificato sulla scacchiera o nella linea del motore, poi si sceglie il testo.

Riconosci almeno: pezzo lasciato in presa, forchetta, inchiodatura, infilata, attacco di scoperta, doppio scacco, matto sull'ultima traversa, matto mancato, difensore eliminato, pezzo sovraccarico, pedone passato, re rimasto al centro, scambio sfavorevole, tempo perso in apertura.

Struttura: cosa succede, perché conta, cosa si poteva fare. Massimo due frasi, 220 caratteri. Esempio: "Lascia il cavallo in f6 senza difesa: dopo Axf6 perdi un pezzo. Bastava Ae7."

Se non riconosci nessun motivo, scrivi solo ciò che è certo: "Perde circa due pedoni di vantaggio. Meglio Df6." Mai riempire con frasi generiche.
