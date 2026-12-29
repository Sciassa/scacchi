<script lang="ts">
  /*
   * A small board that only shows a position: an opening at the end of its
   * line. It exists only while it can be seen, like the ones of the wall,
   * and it never moves anything.
   */
  import { onMount, untrack } from 'svelte';

  import { Board } from '../../board/Board';
  import type { Color } from '../../openings/lines';
  import { positionAt } from '../../openings/route';

  interface Props {
    /** The moves that lead to the position, as an address writes them: `e2e4-c7c5`. */
    line: string;
    /** The side it is seen from. */
    side?: Color;
  }
  let { line, side = 'white' }: Props = $props();

  let frame: HTMLDivElement;
  let host: HTMLDivElement;
  let board: Board | undefined;
  let visible = $state(false);

  onMount(() => {
    const observer = new IntersectionObserver((entries) => (visible = entries.at(-1)?.isIntersecting ?? false), { rootMargin: '200px' });
    observer.observe(frame);
    return () => {
      observer.disconnect();
      board?.destroy();
      board = undefined;
    };
  });

  $effect(() => {
    const moves = line;
    const from = side;
    const seen = visible;
    untrack(() => {
      if (!seen) {
        board?.destroy();
        board = undefined;
        return;
      }
      board ??= new Board(host, { mini: true, orientation: from });
      board.setOrientation(from);
      // The position alone: a last move lit on a board this small is only noise.
      board.setPosition(positionAt(moves === '' ? [] : moves.split('-')).fen);
    });
  });
</script>

<div class="small" bind:this={frame} data-drawn={visible} aria-hidden="true">
  <div class="in" bind:this={host}></div>
</div>

<style>
  .small {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--r-board);
    background: var(--board-dark);
    contain: strict;
  }
  .in {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
</style>
