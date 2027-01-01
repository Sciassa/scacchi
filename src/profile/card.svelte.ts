/**
 * The page of a player, open above the app: who is asked about, and what
 * Lichess answered. One player at a time; closing it withdraws what was
 * still being asked.
 *
 * Three requests, one after the other like everything else: the account,
 * how its rating went, and the score between the two of us. They are public
 * account data, the same Lichess shows beside a game, so they may be asked
 * during one (`profile` in `assistance`): they say nothing about a position.
 * A move never waits for them: it takes the queue from a read in flight.
 */
import { LichessError, request } from '../lichess/http.svelte';
import { who } from '../lichess/who.svelte';
import { whyNot } from '../lichess/why';

import { mainHistory, readCross, readHistory, readProfile, type Cross, type History, type Profile } from './profile';

interface Card {
  /** Whose page is open; null when none is. */
  name: string | null;
  /** The speed whose history is shown first, when it has one. */
  prefer: string;
  state: 'asking' | 'ready' | 'failed';
  /** When the page was asked for, as `Date.now()`. */
  since: number;
  profile: Profile | null;
  history: History | null;
  cross: Cross | null;
  /** True while the history and the score are still on their way. */
  more: boolean;
  why: string;
}

export const card: Card = $state({ name: null, prefer: 'rapid', state: 'asking', since: 0, profile: null, history: null, cross: null, more: false, why: '' });

let asking: AbortController | null = null;

export const isMe = (name: string): boolean => name.toLowerCase() === who().id.toLowerCase() || name.toLowerCase() === who().username.toLowerCase();

async function load(name: string, signal: AbortSignal): Promise<void> {
  const here = (): boolean => !signal.aborted && card.name === name;
  const ask = (path: string): Promise<unknown> => request(path, { purpose: 'profile', signal });
  try {
    const profile = readProfile(await ask(`/api/user/${encodeURIComponent(name)}`));
    if (!here()) return;
    if (!profile) throw new LichessError('refused', 404);
    card.profile = profile;
    card.state = 'ready';
    card.more = true;
  } catch (error) {
    if (!here()) return;
    card.state = 'failed';
    card.why = error instanceof LichessError && error.kind === 'refused' && error.status === 404 ? `Lichess non conosce nessun giocatore che si chiami «${name}».` : whyNot(error, 'leggere il profilo');
    return;
  }
  // What follows only adds to the page: if it does not come, the page stays as it is.
  try {
    const history = mainHistory(readHistory(await ask(`/api/user/${encodeURIComponent(name)}/rating-history`)), card.prefer);
    if (here()) card.history = history;
  } catch {
    // No line of the rating: the numbers are there.
  }
  if (here() && !isMe(name)) {
    try {
      const cross = readCross(await ask(`/api/crosstable/${encodeURIComponent(who().id)}/${encodeURIComponent(name)}`), who().id, card.profile?.id ?? name);
      if (here()) card.cross = cross;
    } catch {
      // No score between the two: nothing is said of it.
    }
  }
  if (here()) card.more = false;
}

/** Opens the page of a player. `prefer` is the speed of the game it was opened from. */
export function openProfile(name: string, prefer = 'rapid'): void {
  asking?.abort();
  asking = new AbortController();
  Object.assign(card, { name, prefer, state: 'asking', since: Date.now(), profile: null, history: null, cross: null, more: false, why: '' });
  void load(name, asking.signal);
}

/** Asks again, after a failure or a long wait. */
export function askProfileAgain(): void {
  if (card.name) openProfile(card.name, card.prefer);
}

export function closeProfile(): void {
  asking?.abort();
  asking = null;
  card.name = null;
}
