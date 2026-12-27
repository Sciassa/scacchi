<script lang="ts">
  /*
   * «Riprova», for whatever was asked to Lichess and did not come. In the
   * minute Lichess asks for after too many requests nothing can be asked:
   * the button then says how long is left, instead of being pressed in vain.
   */
  import { traffic } from '../lichess/http.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    onclick: () => void;
    /** The attempt is on its way. */
    busy?: boolean;
    /** Text and icon only, for a place where a button with a background would weigh too much. */
    quiet?: boolean;
    /** Quiet, and inside a sentence: underlined like a link, as tall as the line. */
    inline?: boolean;
    label?: string;
  }
  let { onclick, busy = false, quiet = false, inline = false, label = 'Riprova' }: Props = $props();

  let now = $state(Date.now());
  const left = $derived(Math.max(0, traffic.pausedUntil - now));
  $effect(() => {
    if (traffic.pausedUntil <= Date.now()) return;
    now = Date.now();
    const tick = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(tick);
  });
  const clock = (ms: number): string => {
    const seconds = Math.ceil(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
</script>

<button type="button" class={[quiet || inline ? 'quiet again' : 'b', 'retry', { inline }]} disabled={busy || left > 0} {onclick}>
  <Icon name="arrow-clockwise" />{busy ? 'Riprovo…' : left > 0 ? `Riprova tra ${clock(left)}` : label}
</button>

<style>
  /* The time left changes every second: digits of one width, so that nothing beside it moves. */
  .retry {
    font-variant-numeric: tabular-nums;
  }
  .again {
    color: var(--ink);
  }
  .inline {
    min-height: 0;
    margin-left: 0.4em;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  /* What a waiting button says is to be read: it is not dimmed like one that has nothing to say. */
  .retry:disabled {
    opacity: 1;
    color: var(--soft);
    cursor: default;
  }
</style>
