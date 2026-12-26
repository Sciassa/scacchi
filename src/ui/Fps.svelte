<script lang="ts">
  /**
   * Diagnostic view, shown with `?fps`: measures on this monitor how often the
   * browser draws while the app runs. It reads the frame clock and nothing else.
   */
  import { framePeriod, frameStats, skippedFrames, type FrameStats } from './fps';

  const WINDOW = 480;
  /** Frames ignored after a start: the page is still settling. */
  const WARM_UP = 30;
  const REFRESH_MS = 500;

  let stats: FrameStats = $state({ hz: 0, mean: 0, worst: 0 });
  let skipped = $state(0);
  let reset = $state(0);

  const ms = (value: number): string =>
    value.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  $effect(() => {
    void reset;
    const deltas: number[] = [];
    let previous = 0;
    let shown = 0;
    let missed = 0;
    let warm = 0;
    let frame = requestAnimationFrame(function tick(now) {
      if (previous > 0 && ++warm > WARM_UP) {
        const delta = now - previous;
        // A longer interval than usual means the browser skipped frames.
        if (deltas.length >= 30) missed += skippedFrames(delta, framePeriod(deltas.slice(-60)));
        deltas.push(delta);
        if (deltas.length > WINDOW) deltas.shift();
      }
      previous = now;
      if (now - shown >= REFRESH_MS) {
        shown = now;
        stats = frameStats(deltas);
        skipped = missed;
      }
      frame = requestAnimationFrame(tick);
    });
    // A hidden tab draws nothing: that pause is not a skipped frame.
    const onVisibility = (): void => {
      previous = 0;
      warm = 0;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });
</script>

<aside class="fps" aria-label="Misura della fluidità">
  <dl>
    <div><dt>Frequenza</dt><dd>{stats.hz} Hz</dd></div>
    <div><dt>Fotogramma medio</dt><dd>{ms(stats.mean)} ms</dd></div>
    <div><dt>Il più lungo</dt><dd>{ms(stats.worst)} ms</dd></div>
    <div><dt>Saltati</dt><dd>{skipped}</dd></div>
  </dl>
  <button type="button" class="b" onclick={() => reset++}>Azzera</button>
</aside>

<style>
  .fps {
    position: fixed;
    z-index: 40;
    right: var(--s3);
    bottom: var(--s3);
    display: grid;
    gap: var(--s2);
    width: 17em;
    padding: var(--s3);
    border-radius: var(--r-control);
    background: var(--sheet);
    font-variant-numeric: tabular-nums;
    box-shadow: 0 0 0 1px var(--line);
    font-size: max(0.9em, 13px);
    line-height: 1.5;
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: var(--s3);
  }
  dt {
    color: var(--soft);
  }
  dd {
    font-weight: 600;
  }
</style>
