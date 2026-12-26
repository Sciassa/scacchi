<script lang="ts">
  /*
   * A column of light as tall as the time left. The column is drawn full
   * height and slides down inside a clip: one transform, running on the
   * compositor for as long as the clock runs. Nothing is computed per frame.
   */
  import { isLow, LOW_TIME } from './light';
  import type { ColumnState } from './light.svelte';

  interface Props {
    side: 'left' | 'right';
    column: ColumnState;
    /** No continuous motion: the column steps once a second instead. */
    calm: boolean;
  }

  let { side, column, calm }: Props = $props();
  let level: HTMLDivElement;
  let low = $state(false);

  /** How far down the column has slid, in percent of its height. */
  const slid = (left: number, total: number): number => (1 - Math.min(1, Math.max(0, total > 0 ? left / total : 1))) * 100;

  $effect(() => {
    const { remaining, total, running, at } = column;
    const left = (): number => Math.max(0, remaining - (running ? performance.now() - at : 0));
    const place = (): void => {
      level.style.transform = `translateY(${slid(left(), total)}%)`;
      low = isLow(left(), total);
    };
    place();
    if (!running || left() <= 0) return;

    if (calm) {
      const timer = setInterval(place, 1000);
      return () => clearInterval(timer);
    }
    const now = left();
    const fall = level.animate(
      [{ transform: `translateY(${slid(now, total)}%)` }, { transform: 'translateY(100%)' }],
      { duration: now, easing: 'linear', fill: 'forwards' },
    );
    // The colour changes once, when the tenth of the time is crossed.
    const untilLow = now - total * LOW_TIME;
    const timer = untilLow > 0 ? setTimeout(() => (low = true), untilLow) : undefined;
    return () => {
      clearTimeout(timer);
      // Leaves the column where the clock says it is, then lets go of the animation.
      place();
      fall.cancel();
    };
  });
</script>

<div class={['column', side, { running: column.running, low }]}>
  <div class="level" bind:this={level}>
    <i class="tone board"></i>
    <i class="tone amber"></i>
  </div>
</div>

<style>
  .column {
    position: fixed;
    top: 0;
    bottom: 0;
    overflow: hidden;
  }
  .column.left {
    left: var(--rail);
    width: calc(var(--bx) - var(--rail));
    --dir: to left;
    --gutter: var(--gutter-left);
  }
  .column.right {
    left: calc(var(--bx) + var(--bs));
    right: 0;
    --dir: to right;
    --gutter: var(--gutter-right);
  }
  .level,
  .tone {
    position: absolute;
    inset: 0;
  }
  /* Drawn at the strength of the side to move; a waiting column is the same picture, dimmer. */
  .tone {
    transition: opacity 0.4s ease;
  }
  .tone.board {
    background: linear-gradient(
      var(--dir),
      color-mix(in srgb, var(--board-dark) calc(var(--glow-active) * 100%), transparent),
      transparent 92%
    );
    opacity: calc(var(--glow-idle) / var(--glow-active));
  }
  .tone.amber {
    background: linear-gradient(
      var(--dir),
      color-mix(in srgb, var(--amber) calc(var(--amber-active) * 100%), transparent),
      transparent 92%
    );
    opacity: 0;
  }
  .running .tone.board {
    opacity: 1;
  }
  .low .tone.board {
    opacity: 0;
  }
  .low .tone.amber {
    opacity: calc(var(--amber-idle) / var(--amber-active));
  }
  .low.running .tone.amber {
    opacity: 1;
  }
  /*
   * The surface of the column: a short line of the light squares' colour. It
   * starts at the board and fades out inside the gutter, before any text.
   */
  .level::after {
    content: '';
    position: absolute;
    top: 0;
    width: calc(var(--gutter) * 0.85);
    height: 2px;
    background: linear-gradient(var(--dir), var(--board-light), transparent);
    opacity: 0.35;
    transition: opacity 0.4s ease;
  }
  .left .level::after {
    right: 0;
  }
  .right .level::after {
    left: 0;
  }
  .running .level::after {
    opacity: 1;
  }
  .low .level::after {
    background: linear-gradient(var(--dir), var(--amber-text), transparent);
  }
  :global(.calm) .tone,
  :global(.calm) .level::after {
    transition-duration: 0.01ms;
  }
  :global(.narrow-layout) .column {
    display: none;
  }
</style>
