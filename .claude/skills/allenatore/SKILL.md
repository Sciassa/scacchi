---
name: allenatore
description: Logica della palestra degli errori, della ripetizione nel tempo, dei puzzle sui punti deboli, dell'analisi del tempo, delle aperture a tre vie e del repertorio. Da usare per le sezioni Allenati e Aperture.
---

# Allenatore

## Palestra dei miei errori

**Import.** Prima le ultime 200 partite Rapid e Classical, mostrando risultati man mano. Le altre in sottofondo e solo se richiesto. Poi solo le nuove.

**Da errore a esercizio.** Un mio Errore o Errore grave diventa un esercizio se: esiste una risposta chiaramente giusta (la migliore supera la terza di almeno 8 punti di vittoria), la posizione non era già decisa (tra 10% e 90% prima dell'errore), e non è un doppione di uno esistente. Accetta come corretta ogni mossa entro 2 punti dalla migliore. Mostra la posizione dal mio lato.

**Ripetizione.** Intervalli: 1, 3, 7, 16, 35 giorni. Risolto al primo tentativo: passa al successivo. Sbagliato: torna a 1. Con aiuto: resta dov'è. Dopo 35 giorni è imparato, e resta consultabile.

**Sessione.** Massimo 15 esercizi, circa dieci minuti. Prima quelli in scadenza, poi errori nuovi, poi puzzle sui temi deboli. Alla fine una frase concreta, non un punteggio: "Le forchette vanno meglio: 7 su 8. Tornano domani 3 posizioni."

Niente serie di giorni da mantenere, monete, trofei o notifiche.

## Punti deboli

Dal quadro dei puzzle di Lichess prendi i temi con almeno 10 tentativi e la resa peggiore. Chiedi puzzle di quei temi, a lotti. Invia i risultati a Lichess, come classificati solo se l'utente lo ha scelto. Collega i temi dei puzzle ai motivi riconosciuti nelle partite: se perdo pezzi per forchette, voglio puzzle di forchette.

## Dove perdo tempo

Dai campi `clocks` ricava i secondi per mossa, tenendo conto dell'incremento. Incrocia con giudizi e fase della partita (`division`).

Rispondi a tre domande, ognuna con un grafico semplice e una frase:
1. In quale fase spendo il tempo, e in quale sbaglio?
2. Gli errori arrivano su mosse giocate in fretta o dopo aver pensato a lungo?
3. Quante partite perdo in posizione buona perché resto senza tempo?

Mostra una conclusione solo con almeno 20 partite. Sotto quella soglia dillo, invece di mostrare numeri fragili. Ogni dato porta alle partite da cui nasce.

## Aperture a tre vie

Tre fonti sulla stessa posizione: io, giocatori del mio livello (gruppi di punteggio attorno al mio, Rapid e Classical), maestri.

- Le mosse stanno sulla stessa riga nelle tre colonne, così il confronto è immediato.
- Evidenzia **il distacco**: la prima mossa che gioco spesso e che i maestri quasi non giocano, o dove rendo peggio del mio livello.
- Sotto le 5 partite mie, mostra il numero di partite e non la percentuale.
- Le risposte arrivano in momenti diversi: ogni colonna si riempie da sola, senza spostare le altre.

## Repertorio

- Uno Studio privato su Lichess per colore, creato la prima volta con il mio consenso. Un capitolo per apertura, fino a 64.
- Lo Studio è la fonte di verità. In locale resta una copia per usarlo senza rete e gli intervalli di ripetizione.
- Prima di scrivere, rileggi lo Studio: se è cambiato altrove, mostrami la differenza e chiedi.
- L'interrogazione parte dalla prima mossa e continua finché non sbaglio. Ripeti solo i rami sbagliati.

## Finali perfetti

Posizioni fino a 7 pezzi, prese prima dai finali che ho giocato e poi da un elenco di base: opposizione, regola del quadrato, Lucena, Philidor, donna contro pedone. Ogni casa di arrivo si colora per esito, con un segno oltre al colore. Attenzione al punto di vista: le `category` delle mosse descrivono la posizione **dopo**, vista dall'avversario.
