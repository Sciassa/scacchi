---
name: controllo-qualita
description: Lista di verifica da eseguire alla fine di ogni fase e prima di ogni pull request. Copre correttezza, aspetto, prestazioni, accessibilità e pubblicazione.
---

# Controllo qualità

Esegui tutto, guarda i risultati, correggi, ripeti. Nel resoconto separa ciò che hai visto funzionare da ciò che non hai potuto provare.

## 1. Funziona
- Controllo dei tipi, lint, test e build senza errori né avvisi nuovi.
- Percorri in demo il flusso completo della fase, da tastiera e con il puntatore.
- Prova i casi scomodi: rete assente, 429, stream che si chiude, ricarica a metà partita, due schede aperte, dati vuoti, arrocco, en passant, promozione, patta per ripetizione.
- Console pulita.

## 2. Si vede bene
- Fai screenshot a 2560×1080, 3440×1440, 1720×1080 (finestra affiancata), 1366×768, 390×844. **Guardali** uno per uno.
- Metti ogni schermata accanto alla sua in `riferimento/nuovo-stile/schermate/`, elenca le differenze e correggile finché la tua è almeno altrettanto buona.
- Chiediti: questa schermata potrebbe appartenere a un'app qualunque? Se sì, non è finita.
- Niente schede o riquadri attorno ai contenuti, niente file di pulsanti uguali, niente titoli che ripetono il nome della sezione.
- Cerca: testo tagliato o che va a capo male, sovrapposizioni, scorrimento orizzontale, elementi che si spostano al caricamento, zone vuote senza motivo.
- Cambia scacchiera e pezzi: niente deve perdere contrasto, nemmeno il testo sopra la luce accesa.
- Critica la schermata come farebbe un designer esigente e correggi le due cose peggiori prima di consegnare.

## 3. È fluido
- Registra una traccia delle prestazioni durante Geniale, Scacco matto, avanzamento della coda e trascinamento.
- Obiettivi: nessuna attività lunga sul thread principale durante gli effetti, lavoro per fotogramma sotto 4 ms, nessun ricalcolo di layout forzato, nessuno spostamento di layout.
- Premi freccia destra venti volte in fretta: la posizione finale è giusta e non resta nessun velo o etichetta.
- Lascia l'app aperta con un'analisi in corso: l'interfaccia resta pronta e la memoria non cresce senza fine.
- In un ambiente senza schermo veloce non puoi certificare i 240 Hz. Dichiaralo, e lascia una vista diagnostica (`?fps`) con cui l'utente li misura sul suo monitor.

## 4. È accessibile
- Percorso completo da tastiera, focus sempre visibile, etichette sui pulsanti con sola icona.
- Contrasto AA. Nessuna informazione affidata solo al colore.
- Con movimento ridotto l'app resta comprensibile.

## 5. È pubblicabile
- La build funziona sotto `/scacchi/`, anche ricaricando la pagina.
- Nessun token o dato personale nella repo e nella cronologia.
- Nessuna richiesta a domini diversi da quello dell'app e da `lichess.org` con i suoi sottodomini.
- I test della skill `fair-play` passano.
- Crediti e licenze aggiornati.
