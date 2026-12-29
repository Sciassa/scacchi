/**
 * My favourite clocks: four at most, shown large at the top of Gioca. They
 * are kept in this browser for each account (and for the demo, apart), and
 * travel in the file of "I miei dati".
 */
import { ownerName } from '../lichess/who.svelte';
import { DEFAULT_FAVOURITES, sanitizeFavourites, toggleFavourite } from './options';

const STORE = 'scacchi:preferiti';

function load(): Record<string, string[]> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).map(([owner, list]) => [owner, sanitizeFavourites(list)]));
  } catch {
    return {};
  }
}

/** Every owner's list, as it is in storage. An owner who never chose has the list of the first visit: 10+0. */
const book = $state<{ all: Record<string, string[]> }>({ all: load() });

function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(book.all));
  } catch {
    // No storage: the favourites last as long as the page.
  }
}

/** The favourites of who is using the app now, in the order they were added. */
export const favouritesNow = (): readonly string[] => book.all[ownerName()] ?? DEFAULT_FAVOURITES;

/** Adds a clock to the favourites, or takes it away. False when there was no room for one more. */
export function starClock(id: string): boolean {
  const before = favouritesNow();
  const after = toggleFavourite(before, id);
  if (after.length === before.length) return false;
  book.all = { ...book.all, [ownerName()]: after };
  save();
  return true;
}

/** Takes the favourites of a file: those I do not have, while there is room. Nothing is taken away. Returns how many came in. */
export function takeFavourites(theirs: readonly string[]): number {
  let list = [...favouritesNow()];
  let taken = 0;
  for (const id of sanitizeFavourites(theirs)) {
    if (list.includes(id)) continue;
    const next = toggleFavourite(list, id);
    if (next.length === list.length) break;
    list = next;
    taken++;
  }
  if (taken > 0) {
    book.all = { ...book.all, [ownerName()]: list };
    save();
  }
  return taken;
}
