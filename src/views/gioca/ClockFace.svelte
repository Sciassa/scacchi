<script lang="ts">
  /*
   * A clock in very large, wide type. Every character stands in a cell of
   * fixed width, so the digits never shift when the time changes; no slashed
   * zeros. It is read aloud only when asked: a timer is not a live region.
   */
  import { formatLiveClock, speakClock } from '../../play/clock';

  interface Props {
    /** Milliseconds left. */
    ms: number;
    /** Whose clock it is, for screen readers. */
    label: string;
    /** True while this side is to move. */
    active: boolean;
    /** True below a tenth of the starting time. */
    low: boolean;
  }

  let { ms, label, active, low }: Props = $props();

  // The widest digit of the wide face, the zero, is 0.77em: every cell holds it with room to spare.
  const DIGIT = 0.8;
  const COLON = 0.34;
  const text = $derived(formatLiveClock(ms));
  const chars = $derived([...text]);
  const narrow = (c: string): boolean => c === ':' || c === '.';
  /** Width of the whole clock in em, to size it on the room it has. */
  const em = $derived(chars.reduce((sum, c) => sum + (narrow(c) ? COLON : DIGIT), 0.1));
</script>

<p class={['clock wide', { active, low }]} role="timer" aria-label="{label}: {speakClock(ms)}" style:--em={em}>
  {#each chars as char, i (i)}
    <span class={{ colon: narrow(char) }} aria-hidden="true">{char}</span>
  {/each}
</p>

<style>
  .clock {
    margin-left: -0.05em;
    color: var(--soft);
    font-size: min(8.4rem, 100cqw / var(--em));
    font-weight: 640;
    line-height: 0.86;
    letter-spacing: 0;
    white-space: nowrap;
  }
  .clock.active {
    color: var(--ink);
  }
  span {
    display: inline-block;
    width: 0.8em;
    text-align: center;
  }
  span.colon {
    width: 0.34em;
  }
  /*
   * Short of time: the digits turn amber, waiting or running, at every size.
   * The amber column behind them is kept weak enough for AA (lowGlow).
   */
  .clock.low {
    color: var(--amber-text);
  }
  :global(.narrow-layout) .clock {
    font-size: 4.2rem;
  }
</style>
