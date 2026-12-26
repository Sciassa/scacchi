/**
 * Fair play, in one place. Whatever could help during a game (the engine,
 * the opening explorer, the tablebase, and here also the trial effects that
 * judge a move) asks this module before every use, not only before showing
 * a button. See the fair-play skill.
 *
 *   live game, rated or casual      nothing
 *   correspondence only             openings only
 *   state unknown (no network...)   nothing: the strictest rule
 *   no game                         everything
 *
 * A game counts wherever it was started: here, in another tab or on the
 * Lichess site. The stream of events tells us about all of them.
 */
export type Aid = 'engine' | 'explorer' | 'tablebase' | 'effects';

export interface Watch {
  /** False until Lichess has told us which games are in progress. */
  readonly known: boolean;
  /** Real-time games in progress. */
  readonly live: readonly string[];
  readonly correspondence: readonly string[];
}

export function allowedWith(aid: Aid, watch: Watch): boolean {
  if (!watch.known || watch.live.length > 0) return false;
  if (watch.correspondence.length > 0) return aid === 'explorer';
  return true;
}

/** With nobody logged in there is no game to protect: everything is known. */
export const watch: { known: boolean; live: string[]; correspondence: string[] } = $state({
  known: true,
  live: [],
  correspondence: [],
});

export const allowed = (aid: Aid): boolean => allowedWith(aid, watch);

/** True while any real-time game of the account is going on. */
export const liveGameOn = (): boolean => !watch.known || watch.live.length > 0;

export function gameStarted(id: string, speed: string): void {
  const list = speed === 'correspondence' ? watch.correspondence : watch.live;
  if (!list.includes(id)) list.push(id);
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
}
