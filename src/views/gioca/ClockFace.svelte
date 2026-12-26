<script lang="ts">
  /*
   * A clock in very large, wide type. Every character stands in a cell of
   * fixed width, so the digits never shift when the time changes; no slashed
   * zeros. It is read aloud only when asked: a timer is not a live region.
   */
  import { formatClock, speakClock } from '../../play/clock';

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

  const DIGIT = 0.7;
  const COLON = 0.34;
  const text = $derived(formatClock(ms));
  const chars = $derived([...text]);
  /** Width of the whole clock in em, to size it on the room it has. */
  const em = $derived(chars.reduce((sum, c) => sum + (c === ':' ? COLON : DIGIT), 0.1));
</script>

<p class={['clock wide', { active, low }]} role="timer" aria-label="{label}: {speakClock(ms)}" style:--em={em}>
  {#each chars as char, i (i)}
    <span class={{ colon: char === ':' }} aria-hidden="true">{char}</span>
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
    width: 0.7em;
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
