<script lang="ts">
  /*
   * A wait that explains itself (`waiting.ts`): placed under the words a
   * screen says while it asks Lichess for something. Nothing for the first
   * three seconds; then what is being waited for; after ten, «Riprova».
   */
  import { hiccups, inFlight, type Purpose } from '../lichess/http.svelte';
  import Retry from './Retry.svelte';
  import { waitingText } from './waiting';

  interface Props {
    purpose: Purpose;
    /** How to call what is being asked: «le trasmissioni», «il turno». */
    what: string;
    /** When the request was made, as `Date.now()`; when absent, the moment this appeared. */
    since?: number;
    /** Asks again; without it there is no «Riprova». */
    onretry?: (() => void) | undefined;
    /** Which «Riprova» this is, where two can be on the screen together. */
    name?: string;
  }
  let { purpose, what, since = 0, onretry, name = 'waiting' }: Props = $props();

  const born = Date.now();
  let now = $state(Date.now());
  // The queue is not reactive: what is in flight is looked at with the clock.
  let flight = $state.raw(inFlight());
  $effect(() => {
    const tick = setInterval(() => {
      now = Date.now();
      flight = inFlight();
    }, 500);
    return () => clearInterval(tick);
  });

  const hiccup = $derived(hiccups[purpose]);
  // An error that has just arrived is counted from now, not from the last tick: «tra 2 secondi», never 3.
  $effect(() => {
    if (hiccup) now = Date.now();
  });
  const said = $derived(
    waitingText({
      waited: now - (since > 0 ? since : born),
      purpose,
      what,
      hiccup: hiccup ? { status: hiccup.status, left: hiccup.again - now } : undefined,
      flight,
    }),
  );
</script>

{#if said.text}
  <p class="waiting soft" role="status" data-waiting={hiccup ? 'again' : 'long'}>{said.text}</p>
{/if}
{#if said.retry && onretry}
  <Retry onclick={onretry} {name} quiet />
{/if}

<style>
  .waiting {
    max-width: 34rem;
    margin-top: var(--s2);
    text-wrap: pretty;
  }
</style>
