<script lang="ts">
  import { more as fading } from './more';
  import { search, type Command, type Shelf } from './commands';
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    /** Called each time the palette opens, so the list reflects the current state. */
    commands: () => Command[];
    /** What is found only when something is typed: games, opponents, openings. Asked for at the same moment. */
    more?: () => Shelf<Command>[];
  }

  let { open = $bindable(false), commands, more }: Props = $props();

  let dialog: HTMLDialogElement;
  let listbox: HTMLUListElement | undefined = $state();
  let query = $state('');
  let active = $state(0);
  let all: Command[] = $state.raw([]);
  let shelves: Shelf<Command>[] = $state.raw([]);
  const found = $derived(search(all, shelves, query));
  const activeId = $derived.by(() => {
    const command = found[active];
    return command ? `palette-${command.id}` : undefined;
  });

  $effect(() => {
    if (open && !dialog.open) {
      all = commands();
      shelves = more?.() ?? [];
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
  class="sheet"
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
    <label class="field">
      <Icon name="magnifying-glass" />
      <input
        type="text"
        role="combobox"
        aria-label="Cerca"
        aria-expanded="true"
        aria-controls="palette-list"
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        placeholder="Cosa cerchi?"
        autocomplete="off"
        spellcheck="false"
        bind:value={query}
        oninput={() => (active = 0)}
        {onkeydown}
      />
    </label>
    {#if found.length}
      <ul id="palette-list" role="listbox" aria-label="Comandi" bind:this={listbox} {@attach fading}>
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
            <span class="where">
              {command.group}
              {#if command.keys}<kbd>{command.keys}</kbd>{/if}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty soft">Niente per «{query}». Prova con una parola sola: una sezione, un avversario, un’apertura.</p>
    {/if}
    {#if query.trim() === '' && shelves.some((shelf) => shelf.items.length > 0)}
      <p class="hint soft">Scrivi per trovare anche partite, avversari e aperture.</p>
    {/if}
    <p class="keys" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd>scegli</span>
      <span><kbd>Invio</kbd>esegui</span>
      <span><kbd>Esc</kbd>chiudi</span>
    </p>
  </div>
</dialog>

<style>
  dialog {
    width: min(42rem, 92vw);
    margin-top: 14vh;
  }
  .box {
    display: grid;
  }
  .hint {
    padding: 0.7rem 1.5rem 0;
  }
  /* The question is the large thing: typed in big type, on a thin line. */
  .field {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0 1.5rem;
    border-bottom: 1px solid var(--line);
    color: var(--soft);
  }
  .field :global(.icon) {
    width: 1.6rem;
    height: 1.6rem;
  }
  input {
    flex: 1;
    min-height: 4.6rem;
    padding: 0;
    border-radius: 0;
    background: none;
    font-size: 1.5rem;
    font-weight: 560;
    font-stretch: 108%;
  }
  input:focus-visible {
    outline: none;
  }
  ul {
    max-height: min(50vh, 27rem);
    padding: 0.6rem;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s4);
    min-height: var(--hit);
    padding: 0 0.9rem;
    border-radius: var(--r-control);
    font-weight: 540;
    cursor: pointer;
  }
  li[aria-selected='true'] {
    background: var(--fill-2);
  }
  .where {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--soft);
    font-size: var(--small);
  }
  .empty {
    padding: 1.2rem 1.5rem;
  }
  .keys {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 1.4rem;
    padding: 0.7rem 1.5rem 0.9rem;
    border-top: 1px solid var(--line);
    color: var(--soft);
    font-size: var(--small);
  }
  .keys span {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
</style>
