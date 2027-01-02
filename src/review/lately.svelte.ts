/**
 * The sentence of `lately.ts`, kept for the screen before a game. It reads
 * the games this browser holds already and nothing else: no request, no
 * engine. It is worked out a game at a time, so that the page never waits
 * for it, and again whenever games reach the archive.
 *
 * It is help about my play: nothing is read and nothing is kept while
 * `assistance` closes the review of games.
 */
import { allowed } from '../play/assistance.svelte';

import { allGames, onGamesStored } from './archive.svelte';
import type { StoredGame } from './game';
import { flawsOf, lastJudged, nameFlaw, type Flaw, type Lately } from './lately';

export const recent: { flaw: Lately | null } = $state({ flaw: null });

/** The flaws of a game do not change until who judged it says more about it. */
let known: Record<string, { as: string; flaws: ReadonlySet<Flaw> }> = {};
const stamp = (game: StoredGame): string => `${game.analysis?.length ?? 0}:${game.by ?? ''}:${Object.keys(game.hints ?? {}).length}`;

let looking: Promise<void> | null = null;
let again = false;

async function look(): Promise<void> {
  if (!allowed('review')) return void (recent.flaw = null);
  const last = lastJudged(await allGames().catch(() => []));
  const each: { id: string; flaws: ReadonlySet<Flaw> }[] = [];
  const next: typeof known = {};
  for (const game of last) {
    const as = stamp(game);
    let held = known[game.id];
    if (held?.as !== as) {
      // One game, then the page breathes.
      await new Promise((resolve) => setTimeout(resolve));
      held = { as, flaws: flawsOf(game) };
    }
    next[game.id] = held;
    each.push({ id: game.id, flaws: held.flaws });
  }
  // Only the games looked at are remembered.
  known = next;
  recent.flaw = allowed('review') ? nameFlaw(each) : null;
}

/** Works the sentence out again. Safe to call often: one reading at a time, and one more if asked meanwhile. */
export function lookLately(): Promise<void> {
  if (looking) {
    again = true;
    return looking;
  }
  looking = look()
    .catch(() => {})
    .finally(() => {
      looking = null;
      if (again) {
        again = false;
        void lookLately();
      }
    });
  return looking;
}

onGamesStored(() => void lookLately());
