<script lang="ts">
  import { more } from './more';

  let { open = $bindable(false) }: { open: boolean } = $props();
  let dialog: HTMLDialogElement;

  /** Only shortcuts that work today. Each section adds its own when it is built. */
  const SHORTCUTS: readonly { keys: readonly string[]; does: string }[] = [
    { keys: ['Ctrl', 'K'], does: 'Cerca sezioni, partite, avversari e aperture' },
    { keys: ['1', '…', '7'], does: 'Cambia sezione' },
    { keys: ['F'], does: 'Schermo intero' },
    { keys: ['?'], does: 'Mostra questo elenco' },
    { keys: ['Esc'], does: 'Chiudi una finestra, annulla, torna alla partita' },
    { keys: ['←', '→'], does: 'Mossa prima, mossa dopo: in partita, in Rivedi, Aperture e Osserva' },
    { keys: ['↑', '↓'], does: 'Prima e ultima posizione (anche Inizio e Fine)' },
    { keys: ['Spazio'], does: 'Fai scorrere le mosse, o ferma' },
    { keys: ['Maiusc', '←', '→'], does: 'In Rivedi: la seconda scacchiera (Maiusc e Spazio la ferma)' },
    { keys: ['Tab', 'Invio'], does: 'Sulla scacchiera: frecce per le case, Invio prende e posa' },
    { keys: ['Tasto destro'], does: 'Freccia trascinando, cerchio con un clic (con Maiusc l’altro colore)' },
    { keys: ['Invio'], does: 'In un esercizio finito: passa al prossimo' },
  ];

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  class="sheet"
  bind:this={dialog}
  aria-labelledby="shortcuts-title"
  oncancel={() => (open = false)}
  onclose={() => {
    // This event arrives a moment after the dialog closed: if it has been
    // opened again meanwhile, it stays open.
    if (!dialog.open) open = false;
  }}
  onclick={(e) => {
    if (e.target === dialog) open = false;
  }}
>
  <div class="box">
    <h2 id="shortcuts-title">Scorciatoie</h2>
    <dl {@attach more}>
      {#each SHORTCUTS as s (s.does)}
        <div>
          <dt>
            {#each s.keys as key (key)}{#if key === '…'}<span class="soft">…</span>{:else}<kbd>{key}</kbd>{/if}{/each}
          </dt>
          <dd>{s.does}</dd>
        </div>
      {/each}
    </dl>
    <button type="button" class="b primary" onclick={() => (open = false)}>Chiudi</button>
  </div>
</dialog>

<style>
  /* Ten rows: a little taller than the other sheets, so that at 21:9 the whole list is in view. */
  dialog {
    width: min(36rem, 92vw);
    max-height: 92vh;
  }
  /* In a low window the list scrolls between the title and «Chiudi», which stay; its edge says so. */
  .box {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    max-height: 92vh;
    padding: 2rem 2.2rem 1.8rem;
  }
  dl {
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  h2 {
    margin-bottom: 1.1rem;
    font-size: 2.3rem;
    font-weight: 680;
    font-stretch: 112%;
    line-height: 1.1;
  }
  /* Keys on the left, what they do on the right, on thin lines. */
  dl div {
    display: grid;
    grid-template-columns: 11.5rem 1fr;
    align-items: center;
    gap: var(--s3);
    min-height: 3rem;
    /* A description on two lines keeps the same air as one on a single line. */
    padding: 0.4rem 0;
    border-top: 1px solid var(--line);
  }
  dl div:last-child {
    border-bottom: 1px solid var(--line);
  }
  dt {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  kbd {
    min-width: 2.1rem;
    padding: 0 0.6rem;
    border-radius: 0.55rem;
    font-size: 0.95rem;
    line-height: 2.1rem;
  }
  dd {
    text-wrap: balance;
  }
  .b {
    justify-self: end;
    min-width: 8rem;
    margin-top: 1.5rem;
  }
  @media (max-width: 520px) {
    .box {
      padding: 1.4rem 1.2rem;
    }
    dl div {
      grid-template-columns: 1fr;
      gap: 0.3rem;
      padding: 0.7rem 0;
    }
  }
</style>
