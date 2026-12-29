<script lang="ts" module>
  /** When each «Riprova» was last pressed, by name: it outlives the button, which a new attempt may take away and bring back. */
  const pressed: Record<string, number> = {};
  /** A press is seen for at least this long, even when the answer comes at once and is the same as before. */
  const SEEN = 800;
</script>

<script lang="ts">
  /*
   * «Riprova», for whatever was asked to Lichess and did not come. In the
   * minute Lichess asks for after too many requests nothing can be asked:
   * the button then says how long is left, instead of being pressed in vain.
   * And a press always shows: «Riprovo…» stays for a moment even when Lichess
   * says no again at once, so that the button never looks dead.
   */
  import { traffic } from '../lichess/http.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    onclick: () => void;
    /** The attempt is on its way. */
    busy?: boolean;
    /** The main action of the screen. */
    main?: boolean;
    /** Which «Riprova» this is, where two can be on the screen together. */
    name?: string;
    /** Text and icon only, for a place where a button with a background would weigh too much. */
    quiet?: boolean;
    /** Quiet, and inside a sentence: underlined like a link, as tall as the line. */
    inline?: boolean;
    label?: string;
  }
  let { onclick, busy = false, main = false, name = 'one', quiet = false, inline = false, label = 'Riprova' }: Props = $props();

  let now = $state(Date.now());
  const left = $derived(Math.max(0, traffic.pausedUntil - now));
  $effect(() => {
    if (traffic.pausedUntil <= Date.now()) return;
    now = Date.now();
    const tick = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(tick);
  });

  /** Still showing the last press: of this button, or of the one it has taken the place of. */
  let trying = $state(false);
  $effect(() => {
    const rest = (pressed[name] ?? 0) + SEEN - Date.now();
    if (rest <= 0) return;
    trying = true;
    const done = setTimeout(() => (trying = false), rest);
    return () => clearTimeout(done);
  });
  function press(): void {
    pressed[name] = Date.now();
    trying = true;
    setTimeout(() => (trying = false), SEEN);
    onclick();
  }
  const clock = (ms: number): string => {
    const seconds = Math.ceil(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
</script>

<button type="button" class={[quiet || inline ? 'quiet again' : main ? 'b primary main' : 'b', 'retry', { inline }]} disabled={busy || trying || left > 0} onclick={press}>
  <Icon name="arrow-clockwise" />{#if busy || trying}Riprovo…{:else if left > 0}<span>Riprova tra {#each clock(left) as c, i (i)}<span class={{ d: c !== ':' }}>{c}</span>{/each}</span>{:else}{label}{/if}
</button>

<style>
  /*
   * The time left changes every second. The digits stay the plain ones of the rest of the app
   * (the tabular zero of this face is slashed), each in a place of one width, so that nothing beside it moves.
   */
  .d {
    display: inline-block;
    width: 0.64em;
    text-align: center;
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
