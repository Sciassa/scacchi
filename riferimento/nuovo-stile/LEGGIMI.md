# Nuovo stile

`nuovo-stile.html` è il prototipo che definisce l'aspetto dell'app: una sola scacchiera che viaggia tra le sezioni, la luce ai lati che mostra il tempo o il giudizio, Mona Sans in tre larghezze. Per l'estetica sostituisce `riferimento/mockup/`.

È un riferimento per aspetto, proporzioni e comportamento. **Non è codice da copiare**: usa scorciatoie (animazioni di `strokeDashoffset`, `width`, transizioni di colore) che l'app non ammette, e alcune sue scelte non raggiungono il contrasto AA sopra la luce accesa.

Si apre direttamente nel browser, senza server. Va guardato a 2560×1080.

`schermate/` contiene le schermate del prototipo a 2560×1080: sono il traguardo da raggiungere.

| File | Cosa mostra |
|---|---|
| `gioca-scelta.webp` | Gioca prima della partita: tempo a sinistra, avversario a destra |
| `gioca-partita.webp` | Partita in corso: colonne di luce alte quanto il tempo rimasto |
| `rivedi.webp` | Rivedi: giudizio enorme, linea migliore, partita intera sotto |
| `rivedi-geniale-sospeso.webp` | Geniale, pezzo sospeso: la stanza si spegne |
| `rivedi-geniale-impatto.webp` | Geniale, impatto: la stanza si accende |
| `viaggio-della-scacchiera.webp` | La scacchiera a metà strada tra due sezioni |
| `aspetto.webp` | Aspetto: campioni di scacchiere e pezzi, elenco degli effetti |
| `aspetto-noce.webp` | Aspetto con un'altra scacchiera: cambia tutta l'app |

Le crepe di Errore grave non sono nel prototipo: restano quelle di `src/board/crack.ts`.
