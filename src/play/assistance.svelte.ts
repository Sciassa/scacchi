/**
 * Fair play, in one place. Whatever could help during a game (the analysis
 * of Lichess, the opening explorer, the tablebase, an evaluation, and here
 * also the trial effects that judge a move) asks this module before every
 * use, not only before showing a button: the queue of requests itself calls
 * it before a request waits and again before it leaves. See the fair-play
 * skill.
 *
 *   live game, rated or casual      nothing
 *   state unknown (no network...)   nothing: the strictest rule
 *   correspondence only             everything but tablebase and evaluations
 *   no game                         everything
 *
 * With a correspondence game going on the tablebase and the evaluations are
 * closed for every position, not only for those of that game: the app does
 * not follow each move of every game, and cannot tell them apart safely.
 *
 * A game counts wherever it was started: here, in another tab or on the
 * Lichess site. The stream of events tells us about all of them.
 */
import { dropForbidden, setGate, type Purpose } from '../lichess/http.svelte';

export type Aid = Exclude<Purpose, 'play'> | 'effects';

export interface Watch {
  /** False until Lichess has told us which games are in progress. */
  readonly known: boolean;
  /** Real-time games in progress. */
  readonly live: readonly string[];
  readonly correspondence: readonly string[];
}

const NOT_IN_CORRESPONDENCE: readonly Aid[] = ['tablebase', 'eval', 'effects'];

export function allowedWith(aid: Aid, watch: Watch): boolean {
  if (!watch.known || watch.live.length > 0) return false;
  if (watch.correspondence.length > 0) return !NOT_IN_CORRESPONDENCE.includes(aid);
  return true;
}

/** With nobody logged in there is no game to protect: everything is known. */
export const watch: { known: boolean; live: string[]; correspondence: string[] } = $state({
  known: true,
  live: [],
  correspondence: [],
});

export const allowed = (aid: Aid): boolean => allowedWith(aid, watch);

/** The queue asks here before every request that is not for playing. */
export function connectGate(): void {
  setGate((purpose) => purpose === 'play' || allowed(purpose));
}
connectGate();

/** Why the other sections are closed, in words: empty when they are open. */
export function closedBecause(): '' | 'game' | 'unknown' {
  if (watch.live.length > 0) return 'game';
  return watch.known ? '' : 'unknown';
}

/** True while any real-time game of the account is going on. */
export const liveGameOn = (): boolean => !watch.known || watch.live.length > 0;

export function gameStarted(id: string, speed: string): void {
  const list = speed === 'correspondence' ? watch.correspondence : watch.live;
  if (!list.includes(id)) list.push(id);
  // What was already on its way to Lichess stops here.
  dropForbidden();
}

export function gameFinished(id: string): void {
  watch.live = watch.live.filter((g) => g !== id);
  watch.correspondence = watch.correspondence.filter((g) => g !== id);
}

/**
 * `known` follows the stream of events: while it is live Lichess tells us of
 * every game. When it opens, the games in progress are sent again, so the
 * lists start empty.
 */
export function setKnown(known: boolean, fresh = false): void {
  watch.known = known;
  if (fresh) {
    watch.live = [];
    watch.correspondence = [];
  }
  if (!known) dropForbidden();
}
