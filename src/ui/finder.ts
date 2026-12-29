/**
 * What Ctrl+K finds beyond the sections: my games, who I played and the
 * openings I played, all from the games already in this browser. Pure:
 * it only lists and names; nothing here judges a game or an opening.
 */
import { italianOf } from '../openings/italian';
import type { GameSummary, Result } from '../review/game';

export interface Found {
  readonly kind: 'game' | 'opponent' | 'opening';
  /** The id of a game (for an opening: the most recent game with it), or the name of an opponent. */
  readonly ref: string;
  readonly title: string;
  readonly group: string;
  /** Words it is found by without showing them: the name of an opening as Lichess writes it. */
  readonly also?: string;
}

const RESULT: Readonly<Record<Result, string>> = { win: 'vinta', loss: 'persa', draw: 'patta', none: 'annullata' };
const games = (n: number): string => (n === 1 ? '1 partita' : `${n} partite`);
const dayOf = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

/** A name that can be challenged: an account of Lichess, not its computer and not somebody without a name. */
export const isAccount = (name: string): boolean => /^[a-zA-Z0-9_-]{2,30}$/.test(name) && name !== 'Anonimo';

/** My games, newest first. */
export function foundGames(list: readonly GameSummary[]): Found[] {
  return [...list]
    .sort((a, b) => b.at - a.at)
    .map((game) => ({
      kind: 'game' as const,
      ref: game.id,
      title: [game.opponent, RESULT[game.result], game.opening ? italianOf(game.opening) : ''].filter(Boolean).join(' · '),
      group: `Partita · ${dayOf.format(game.at)}`,
      ...(game.opening ? { also: game.opening } : {}),
    }));
}

/** Who I played, the one I met most often first. */
export function foundOpponents(list: readonly GameSummary[]): Found[] {
  const met = new Map<string, { name: string; count: number; last: number }>();
  for (const game of list) {
    if (!isAccount(game.opponent)) continue;
    const key = game.opponent.toLowerCase();
    const entry = met.get(key) ?? { name: game.opponent, count: 0, last: 0 };
    entry.count++;
    entry.last = Math.max(entry.last, game.at);
    met.set(key, entry);
  }
  return [...met.values()]
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .map((entry) => ({ kind: 'opponent' as const, ref: entry.name, title: `Sfida ${entry.name}`, group: `Avversario · ${games(entry.count)}` }));
}

/** The openings of my games, said in Italian and found by the name Lichess gives them too, the one I played most first. */
export function foundOpenings(list: readonly GameSummary[]): Found[] {
  const played = new Map<string, { count: number; last: GameSummary }>();
  for (const game of list) {
    if (!game.opening) continue;
    const entry = played.get(game.opening);
    if (!entry) played.set(game.opening, { count: 1, last: game });
    else {
      entry.count++;
      if (game.at > entry.last.at) entry.last = game;
    }
  }
  return [...played.entries()]
    .sort(([, a], [, b]) => b.count - a.count || b.last.at - a.last.at)
    .map(([name, entry]) => ({ kind: 'opening' as const, ref: entry.last.id, title: italianOf(name), group: `Apertura · ${games(entry.count)}`, also: name }));
}
