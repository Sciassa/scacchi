<script lang="ts" module>
  export interface Tile {
    readonly color: string;
    /** Address of the image of the piece. */
    readonly piece: string;
  }
  export interface Sample<Id extends string> {
    readonly id: Id;
    readonly name: string;
    readonly top: Tile;
    readonly bottom: Tile;
  }
</script>

<script lang="ts" generics="T extends string">
  /*
   * A row of large samples to choose from: each one is two squares with a
   * piece, and its name underneath. Side by side they read as a strip of
   * board. Chosen with a click or with the arrows.
   */
  import { roveRadio } from './radio';

  interface Props {
    /** What is being chosen, for screen readers. */
    label: string;
    items: readonly Sample<T>[];
    /** Null when the current choice is none of the samples. */
    value: T | null;
    onpick: (id: T) => void;
  }

  let { label, items, value, onpick }: Props = $props();
  const current = $derived(Math.max(0, items.findIndex((item) => item.id === value)));
</script>

<div class="strip" role="radiogroup" aria-label={label}>
  {#each items as item, i (item.id)}
    <button
      type="button"
      role="radio"
      aria-checked={item.id === value}
      tabindex={i === current ? 0 : -1}
      onclick={() => onpick(item.id)}
      onkeydown={(e) => roveRadio(e, i, items.length, (n) => onpick(items[n]!.id))}
    >
      <span class="tiles" aria-hidden="true">
        {#each [item.top, item.bottom] as tile, row (row)}
          <i style:background-color={tile.color}><u style:background-image={`url("${tile.piece}")`}></u></i>
        {/each}
      </span>
      <span class="name">{item.name}</span>
    </button>
  {/each}
</div>

<style>
  .strip {
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
  }
  button {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    position: relative;
    min-width: 0;
  }
  /*
   * The focus ring stands on squares of any colour: a dark line and a light
   * one, so that one of the two always shows.
   */
  button:focus-visible {
    outline: none;
  }
  button:focus-visible::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 0.5rem;
    box-shadow:
      inset 0 0 0 2px var(--floor),
      inset 0 0 0 4px var(--ink);
    pointer-events: none;
  }
  .tiles {
    display: grid;
    flex: 1 1 auto;
    grid-template-rows: 1fr 1fr;
    min-height: 6.6rem;
  }
  button:first-child .tiles {
    border-radius: 1rem 0 0 1rem;
  }
  button:last-child .tiles {
    border-radius: 0 1rem 1rem 0;
  }
  .tiles,
  i {
    overflow: hidden;
  }
  i {
    display: grid;
    place-items: center;
  }
  i:first-child {
    border-top-left-radius: inherit;
    border-top-right-radius: inherit;
  }
  i:last-child {
    border-bottom-left-radius: inherit;
    border-bottom-right-radius: inherit;
  }
  u {
    height: 92%;
    max-width: 92%;
    aspect-ratio: 1;
    background: 50% / contain no-repeat;
    transition: transform 350ms var(--out);
  }
  /* The piece of the chosen sample, or of the one under the pointer, steps forward. */
  button:hover i:first-child u,
  [aria-checked='true'] i:first-child u {
    transform: translateY(-3%) scale(1.07);
  }
  .name {
    padding: 0.5rem 0.3rem 0.3rem;
    color: var(--soft);
    line-height: 1.3;
    white-space: nowrap;
  }
  [aria-checked='true'] .name {
    color: var(--ink);
    font-weight: 660;
  }
  /* In a small zone the names stand centred under their sample, in narrow type: five names of nine letters need it under 31rem. */
  @container (max-width: 31rem) {
    .name {
      padding-left: 0;
      font-size: max(13px, 0.8rem);
      font-stretch: 88%;
      text-align: center;
    }
  }
  /* The narrowest zone of all: no room left beside a name, and the tightest type. */
  @container (max-width: 17rem) {
    .name {
      padding-right: 0;
      font-stretch: 80%;
    }
  }
</style>
