<script lang="ts">
  import { onMount } from 'svelte';

  import { Board } from '../board/Board';
  import { attachDrawing } from '../board/draw';
  import { frameFor, type Arrangement, type Frame } from './frame';
  import { stage, travel, travelsWithBoard } from './stage.svelte';

  interface Props {
    /** How the current screen arranges itself around the board. */
    arrangement: Arrangement;
  }

  let { arrangement }: Props = $props();
  let box: HTMLDivElement;
  let host: HTMLDivElement;
  let ground: HTMLDivElement;
  let size = $state({ width: innerWidth, height: innerHeight });
  let last: { arrangement: Arrangement; frame: Frame } | undefined;

  onMount(() => {
    const board = new Board(host, { label: 'Scacchiera' });
    stage.board = board;
    // For the checks in the browser only (`?banco`): the board itself, to play any move with any effect.
    if (new URLSearchParams(location.search).has('banco')) (window as unknown as { banco?: Board }).banco = board;
    const forget = travelsWithBoard(box);
    const forgetGround = travelsWithBoard(ground);
    // Arrows and circles with the right button, on every screen that shows this board.
    const undraw = attachDrawing(board);
    return () => {
      undraw();
      forget();
      forgetGround();
      board.destroy();
      stage.board = undefined;
    };
  });

  // Runs before the page is painted, so the board never shows at its old place.
  $effect.pre(() => {
    const frame = frameFor(arrangement, size.width, size.height);
    const moving = last !== undefined && last.arrangement !== arrangement && !last.frame.narrow && !frame.narrow;
    // The only layout read of the journey, taken before anything is written.
    const seen = moving ? box.getBoundingClientRect() : undefined;

    const root = document.documentElement;
    root.style.setProperty('--bx', `${frame.x}px`);
    root.style.setProperty('--by', `${frame.y}px`);
    root.style.setProperty('--bs', `${frame.size}px`);
    root.classList.toggle('narrow-layout', frame.narrow);
    stage.frame = frame;
    if (seen) travel({ x: seen.left, y: seen.top, size: seen.width }, frame);
    last = { arrangement, frame };
  });
</script>

<svelte:window onresize={() => (size = { width: innerWidth, height: innerHeight })} />

<div class="ground" bind:this={ground}></div>
<div class="stage" bind:this={box}>
  <div bind:this={host}></div>
</div>

<style>
  .stage {
    position: fixed;
    z-index: 5;
    top: var(--by);
    left: var(--bx);
    width: var(--bs);
    transform-origin: 0 0;
  }
  .stage::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: calc(var(--bs) * 0.0068);
    box-shadow: 0 0 0 1px #ffffff14;
  }
  /* While a piece flies the board leans out of its place: the hairline around that place would stay behind, alone. */
  .stage:has(:global(.cb-aloft))::before {
    opacity: 0;
  }
  /*
   * The shadow the board casts: drawn once, it travels with the board. It lies under the zones:
   * cast from the board itself it fell on whatever stood beside it, and shaded the first file
   * of a small board there.
   */
  .ground {
    position: fixed;
    z-index: 3;
    top: var(--by);
    left: var(--bx);
    width: var(--bs);
    height: var(--bs);
    border-radius: calc(var(--bs) * 0.0068);
    box-shadow: 0 2.4rem 5rem -1rem #000c;
    transform-origin: 0 0;
    pointer-events: none;
  }
  /* Stacked, the board is in the flow and nothing stands beside it: the shadow is its own again. */
  :global(.narrow-layout) .ground {
    display: none;
  }
  :global(.narrow-layout) .stage::before {
    box-shadow:
      0 2.4rem 5rem -1rem #000c,
      0 0 0 1px #ffffff14;
  }
  :global(.narrow-layout) .stage {
    position: relative;
    top: auto;
    left: auto;
    width: min(100%, 100svh - 16rem);
    margin: 0 auto;
  }
</style>
