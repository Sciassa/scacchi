/**
 * Fair play, in one place. Whatever could help during a game (the analysis
 * of Lichess, the opening explorer, the tablebase, an evaluation, the engine
 * that analyses finished games, and here also the trial effects that judge a
 * move) asks this module before every use, not only before showing a button:
 * the queue of requests itself calls it before a request waits and again
 * before it leaves, and the engine before it creates a worker and before
 * every position. See the fair-play skill.
 *
 *   live game, rated or casual      nothing
 *   state unknown (no network...)   nothing: the strictest rule
 *   correspondence only             everything but tablebase, evaluations and the engine
 *   looking for a game              everything but the engine
 *   no game                         everything
 *
 * One thing is open in every row: the public page of a player (`profile`),
 * which is account data and says nothing about a position.
 *
 * With a correspondence game going on the tablebase, the evaluations and the
 * engine are closed for every position, not only for those of that game: the
 * app does not follow each move of every game, and cannot tell them apart
 * safely.
 *
 * The engine is the one thing that lives in this browser and not on Lichess:
 * closing a door is not enough, its workers must stop existing. Whoever runs
 * them leaves here the way to end them (`onEngineStop`), and it is called at
 * once when a game starts, when the state becomes unknown and before a
 * search for an opponent begins.
 *
 * A game counts wherever it was started: here, in another tab or on the
 * Lichess site. The stream of events tells us about all of them.
 *
 * Lichess allows one stream of events for a token, so of several tabs only
 * one holds it. The others do not know by themselves: they are told by the
 * one that holds it (`share.svelte.ts`), and until it has spoken they stay
 * closed. The same holds for the demo opened in a browser where an account
 * is saved: a game of that account, in another tab or on the site, closes
 * the demo too.
 */
import { dropForbidden, setGate, type Purpose } from '../lichess/http.svelte';

export type Aid = Exclude<Purpose, 'play'> | 'effects' | 'engine';

export interface Watch {
  /** False until Lichess has told us which games are in progress. */
  readonly known: boolean;
  /** Real-time games in progress. */
  readonly live: readonly string[];
  readonly correspondence: readonly string[];
  /** A game is being looked for, or a challenge is out: one may start at any moment. */
  readonly seeking?: boolean;
}

const NOT_IN_CORRESPONDENCE: readonly Aid[] = ['tablebase', 'eval', 'effects', 'engine'];

/**
 * What counts: what this tab knows by itself, while it knows; otherwise what
 * the tab that holds the stream says, if it has spoken. A search of either
 * tab keeps the engine closed.
 */
export function effective(own: Watch, told: Watch | null): Watch {
  if (own.known || !told) return own;
  return { ...told, seeking: Boolean(told.seeking) || Boolean(own.seeking) };
}

export function allowedWith(aid: Aid, watch: Watch): boolean {
  // The public page of a player (ratings, how many games, the score between two) is not help:
  // Lichess shows it beside every game. It says nothing about a position, and is always open.
  if (aid === 'profile') return true;
  if (!watch.known || watch.live.length > 0) return false;
  if (aid === 'engine' && watch.seeking) return false;
  if (watch.correspondence.length > 0) return !NOT_IN_CORRESPONDENCE.includes(aid);
  return true;
}

/** With nobody logged in there is no game to protect: everything is known. */
export const watch: { known: boolean; live: string[]; correspondence: string[]; seeking: boolean } = $state({
  known: true,
  live: [],
  correspondence: [],
  seeking: false,
});

/** What the tab that holds the stream of events says, while this one does not hold it. */
const told: { watch: Watch | null } = $state({ watch: null });
const current = (): Watch => effective(watch, told.watch);

let stopEngine: () => void = () => {};
/** Whoever runs the engine says how to end every worker of it, now. */
export function onEngineStop(stop: () => void): void {
  stopEngine = stop;
}

export const allowed = (aid: Aid): boolean => allowedWith(aid, current());

/** The queue asks here before every request that is not for playing. */
export function connectGate(): void {
  setGate((purpose) => purpose === 'play' || allowed(purpose));
}
connectGate();

/** Why the other sections are closed, in words: empty when they are open. */
export function closedBecause(): '' | 'game' | 'unknown' {
  const now = current();
  if (now.live.length > 0) return 'game';
  return now.known ? '' : 'unknown';
}

/** True while any real-time game of the account is going on. */
export const liveGameOn = (): boolean => !current().known || current().live.length > 0;

/**
 * The tab that holds the stream has spoken, or (null) there is none to
 * listen to any more. Whatever it says is believed at once: a game there
 * stops what was on its way here, and the engine.
 */
export function follow(next: Watch | null): void {
  told.watch = next;
  const now = current();
  if (!now.known || now.live.length > 0 || now.correspondence.length > 0 || now.seeking) {
    dropForbidden();
    stopEngine();
  }
}

/** What this tab knows by itself, to tell the others. */
export const ownWatch = (): Watch => ({ known: watch.known, live: [...watch.live], correspondence: [...watch.correspondence], seeking: watch.seeking });

export function gameStarted(id: string, speed: string): void {
  const list = speed === 'correspondence' ? watch.correspondence : watch.live;
  if (!list.includes(id)) list.push(id);
  // What was already on its way to Lichess stops here, and so does the engine.
  dropForbidden();
  stopEngine();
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
  if (!known) {
    dropForbidden();
    stopEngine();
  }
}

/**
 * A search for an opponent, or a challenge, is about to leave: the engine
 * ends before the request does. `false` when nothing is being looked for
 * any more; if a game came of it, `gameStarted` has already closed the rest.
 */
export function setSeeking(seeking: boolean): void {
  watch.seeking = seeking;
  if (seeking) stopEngine();
}
