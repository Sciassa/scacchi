<script lang="ts">
  let { open = $bindable(false) }: { open: boolean } = $props();
  let dialog: HTMLDialogElement;

  /** Only shortcuts that work today. Each section adds its own when it is built. */
  const SHORTCUTS: readonly { keys: readonly string[]; does: string }[] = [
    { keys: ['Ctrl', 'K'], does: 'Cerca un comando' },
    { keys: ['1', '…', '6'], does: 'Cambia sezione' },
    { keys: ['F'], does: 'Schermo intero' },
    { keys: ['?'], does: 'Mostra questo elenco' },
    { keys: ['Esc'], does: 'Chiudi una finestra o annulla una promozione' },
  ];

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  aria-labelledby="shortcuts-title"
  onclose={() => (open = false)}
  onclick={(e) => {
    if (e.target === dialog) open = false;
  }}
>
  <div class="box">
    <h2 id="shortcuts-title">Scorciatoie da tastiera</h2>
    <dl>
      {#each SHORTCUTS as s (s.does)}
        <div>
          <dt>
            {#each s.keys as key (key)}{#if key === '…'}<span class="soft">…</span>{:else}<kbd>{key}</kbd>{/if}{/each}
          </dt>
          <dd>{s.does}</dd>
        </div>
      {/each}
    </dl>
    <form method="dialog"><button class="primary">Chiudi</button></form>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, 92vw);
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: var(--panel);
    color: var(--ink);
  }
  dialog::backdrop {
    background: #0b0c0ecc;
  }
  .box {
    display: grid;
    gap: 20px;
    padding: 28px;
  }
  h2 {
    font-size: 1.3em;
    font-weight: 600;
  }
  dl {
    display: grid;
    gap: 12px;
  }
  dl div {
    display: grid;
    grid-template-columns: 9em 1fr;
    align-items: center;
    gap: 12px;
  }
  dt {
    display: flex;
    gap: 6px;
  }
  form {
    justify-self: end;
  }
</style>
