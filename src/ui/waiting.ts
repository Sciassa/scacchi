/**
 * What a wait says. The first three seconds need no words beyond the
 * screen's own; then it is explained what is being waited for, and after
 * ten there is «Riprova». An error of Lichess that is being asked again by
 * itself is said at once, with how long is left.
 */
import type { Purpose } from '../lichess/http.svelte';

/** After this long a wait explains itself. */
export const EXPLAIN_AFTER = 3000;
/** After this long it offers to ask again. */
export const RETRY_AFTER = 10_000;

/** What the queue is busy with, in a few words, for whoever waits behind it. */
const BUSY_WITH: Readonly<Record<Purpose, string>> = {
  play: 'la partita',
  review: 'le tue partite',
  openings: 'le aperture',
  tablebase: 'i finali',
  eval: 'una valutazione',
  puzzles: 'i puzzle',
  watch: 'le trasmissioni',
  profile: 'un profilo',
};

export interface Wait {
  /** Milliseconds since the request was made. */
  readonly waited: number;
  /** What the request is for, and how to call what it brings («le trasmissioni», «il turno»). */
  readonly purpose: Purpose;
  readonly what: string;
  /** Lichess answered with an error and is about to be asked again: its status, and in how long. */
  readonly hiccup?: { readonly status: number; readonly left: number } | undefined;
  /** What is in flight right now, if anything. */
  readonly flight?: { readonly purpose: Purpose } | null | undefined;
}

export function waitingText(wait: Wait): { text: string; retry: boolean } {
  const retry = wait.waited >= RETRY_AFTER;
  if (wait.hiccup) {
    const seconds = Math.max(1, Math.ceil(wait.hiccup.left / 1000));
    return { text: `Lichess ha risposto con un errore (${wait.hiccup.status}): riprovo da solo tra ${seconds} ${seconds === 1 ? 'secondo' : 'secondi'}.`, retry };
  }
  if (wait.waited < EXPLAIN_AFTER) return { text: '', retry: false };
  // Another request is in flight, and Lichess takes one at a time: this one is waiting for its turn.
  if (wait.flight && wait.flight.purpose !== wait.purpose) {
    return { text: `Lichess sta ancora rispondendo a un’altra richiesta (${BUSY_WITH[wait.flight.purpose]}): gliene faccio una alla volta. Subito dopo chiedo ${wait.what}.`, retry };
  }
  return { text: `Lichess non ha ancora risposto: aspetto ${wait.what}.`, retry };
}
