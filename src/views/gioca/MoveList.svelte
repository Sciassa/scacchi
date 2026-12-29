<script lang="ts">
  /*
   * The moves of the game, in Italian notation and narrow type. The one on
   * the board stands out: the last one, or the one being looked at again.
   * Each move is a button that shows the position after it.
   */
  import { follow } from '../../ui/follow';
  import { more } from '../../ui/more';
  import { tick } from 'svelte';

  import { toItalian } from '../../board/notation';

  interface Props {
    sans: readonly string[];
    /** How many moves are on the board: all of them, unless the game is being looked back at. */
    shown?: number | undefined;
    /** A move was chosen: show the position after that many moves. Absent: the moves are only read. */
    onpick?: ((count: number) => void) | undefined;
  }
  let { sans, shown, onpick }: Props = $props();
  let list: HTMLOListElement;

  const at = $derived(shown ?? sans.length);
  const rows = $derived(
    Array.from({ length: Math.ceil(sans.length / 2) }, (_, i) => ({
      number: i + 1,
      white: sans[i * 2]!,
      black: sans[i * 2 + 1],
    })),
  );

  // Always shows the latest moves; looking back, the move on the board.
  $effect(() => {
    const count = sans.length;
    const here = at;
    if (here >= count) return void (list.scrollTop = list.scrollHeight);
    void tick().then(() => {
      const el = list.querySelector<HTMLElement>('.here');
      if (!el) return void (list.scrollTop = 0);
      const top = el.offsetTop;
      if (top < list.scrollTop || top + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = Math.max(0, top - (list.clientHeight - el.offsetHeight) / 2);
    });
  });
</script>

{#snippet move(san: string, count: number)}
  {#if onpick}
    <button type="button" class={['mv', { here: count === at }]} aria-current={count === at ? 'step' : undefined} onclick={() => onpick(count)}>{toItalian(san)}</button>
  {:else}
    <b class={['mv', { here: count === at }]}>{toItalian(san)}</b>
  {/if}
{/snippet}

<ol class="moves narrow" aria-label="Mosse" bind:this={list} {@attach more} {@attach follow}>
  {#each rows as row (row.number)}
    <li>
      <span class="n">{row.number}</span>
      {@render move(row.white, row.number * 2 - 1)}
      {#if row.black}{@render move(row.black, row.number * 2)}{/if}
    </li>
  {/each}
</ol>

<style>
  .moves {
    position: relative;
    flex: 1 1 0;
    min-height: 3.9rem;
    overflow-y: auto;
    scrollbar-width: none;
    font-size: 1.12rem;
    line-height: 1.95;
  }
  li {
    display: grid;
    grid-template-columns: 2.6rem 5.6rem 5.6rem;
  }
  .n {
    color: var(--soft);
  }
  b,
  button {
    font-weight: 540;
    text-align: left;
  }
  .here {
    font-weight: 780;
  }
  :global(.narrow-layout) .moves {
    flex: none;
    max-height: 6.6rem;
  }
</style>
