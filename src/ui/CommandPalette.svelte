<script lang="ts">
  import { filterCommands, type Command } from './commands';

  interface Props {
    open: boolean;
    /** Called each time the palette opens, so the list reflects the current state. */
    commands: () => Command[];
  }

  let { open = $bindable(false), commands }: Props = $props();

  let dialog: HTMLDialogElement;
  let listbox: HTMLUListElement | undefined = $state();
  let query = $state('');
  let active = $state(0);
  let all: Command[] = $state.raw([]);
  const found = $derived(filterCommands(all, query));
  const activeId = $derived.by(() => {
    const command = found[active];
    return command ? `palette-${command.id}` : undefined;
  });

  $effect(() => {
    if (open && !dialog.open) {
      all = commands();
      query = '';
      active = 0;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });

  $effect(() => {
    listbox?.children[active]?.scrollIntoView({ block: 'nearest' });
  });

  function run(command: Command | undefined): void {
    if (!command) return;
    open = false;
    command.run();
  }

  function onkeydown(e: KeyboardEvent): void {
    const n = found.length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      active = (active + 1) % n;
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      active = (active - 1 + n) % n;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(found[active]);
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog
  bind:this={dialog}
  aria-label="Cerca comandi"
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
    <input
      type="text"
      role="combobox"
      aria-label="Cerca un comando"
      aria-expanded="true"
      aria-controls="palette-list"
      aria-autocomplete="list"
      aria-activedescendant={activeId}
      placeholder="Cerca un comando"
      autocomplete="off"
      spellcheck="false"
      bind:value={query}
      oninput={() => (active = 0)}
      {onkeydown}
    />
    {#if found.length}
      <ul id="palette-list" role="listbox" aria-label="Comandi" bind:this={listbox}>
        {#each found as command, i (command.id)}
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li
            id="palette-{command.id}"
            role="option"
            aria-selected={i === active}
            onpointermove={() => (active = i)}
            onclick={() => run(command)}
          >
            <span>{command.title}</span>
            <span class="soft">
              {command.group}
              {#if command.keys}<kbd>{command.keys}</kbd>{/if}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty soft">Nessun comando per «{query}». Prova con una parola sola, per esempio «suoni».</p>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(640px, 92vw);
    margin-top: 16vh;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: var(--panel);
    color: var(--ink);
  }
  dialog::backdrop {
    background: #0b0c0ecc;
  }
  dialog[open] {
    animation: appear var(--fast) var(--ease);
  }
  @keyframes appear {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
  }
  .box {
    display: grid;
  }
  input {
    width: 100%;
    min-height: 60px;
    padding: 0 20px;
    border-radius: 0;
    background: none;
    font-size: 1.15em;
  }
  input:focus-visible {
    outline: none;
  }
  ul {
    max-height: min(50vh, 480px);
    padding: 0 8px 8px;
    overflow-y: auto;
    scrollbar-width: thin;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: var(--hit);
    padding: 0 12px;
    border-radius: var(--radius);
    cursor: pointer;
  }
  li[aria-selected='true'] {
    background: var(--raised);
  }
  li .soft {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.9em;
  }
  .empty {
    padding: 4px 20px 20px;
  }
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
</style>
