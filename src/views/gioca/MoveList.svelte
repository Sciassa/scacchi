<script lang="ts">
  /* The moves of the game, in Italian notation and narrow type. The last one stands out. */
  import { toItalian } from '../../board/notation';

  let { sans }: { sans: readonly string[] } = $props();
  let list: HTMLOListElement;

  const rows = $derived(
    Array.from({ length: Math.ceil(sans.length / 2) }, (_, i) => ({
      number: i + 1,
      white: sans[i * 2]!,
      black: sans[i * 2 + 1],
    })),
  );

  // Always shows the latest moves.
  $effect(() => {
    void sans.length;
    list.scrollTop = list.scrollHeight;
  });
</script>

<ol class="moves narrow" aria-label="Mosse" bind:this={list}>
  {#each rows as row (row.number)}
    <li>
      <span class="n">{row.number}</span>
      <b class={{ last: row.number * 2 - 1 === sans.length }}>{toItalian(row.white)}</b>
      {#if row.black}<b class={{ last: row.number * 2 === sans.length }}>{toItalian(row.black)}</b>{/if}
    </li>
  {/each}
</ol>

<style>
  .moves {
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
  b {
    font-weight: 540;
  }
  b.last {
    font-weight: 780;
  }
  :global(.narrow-layout) .moves {
    flex: none;
    max-height: 6.6rem;
  }
</style>
