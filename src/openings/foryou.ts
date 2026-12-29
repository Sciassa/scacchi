/**
 * "Per te": which openings my own games point at. Three plain rules, each
 * a count over my games that can be checked by hand, and each said with its
 * numbers. Nothing here judges how I play, and with fewer than three games
 * nothing is concluded: only the count is said.
 */
import type { Color } from 'chessops/types';

import { moveNumber, toItalian } from '../board/notation';
import { percent } from './explorer';

/** Below this many games no conclusion is drawn. */
export const FEW = 3;
/** «Rendi meno» is said only from this many games with the opening, and as many without… */
export const WEAK_GAMES = 5;
/** …and from this many points of distance, out of a hundred. Below, only the count is said. */
export const WEAK_GAP = 10;
/** At most this many openings for each rule. */
export const EACH = 3;
/** A move is "popular at my level" from this share of the games. */
export const POPULAR = 0.1;

/** What of a game matters here. */
export interface Played {
  readonly id: string;
  readonly at: number;
  readonly me: Color;
  /** Who won; nothing for a draw. */
  readonly winner?: Color | undefined;
  /** The family Lichess names for it (the part of its name before the colon). */
  readonly family: string;
  readonly sans: readonly string[];
}

export interface Record3 {
  readonly games: number;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
}

export interface Mine extends Record3 {
  readonly family: string;
  /** The side that chooses this opening. */
  readonly side: Color;
  /** The games, the most recent first. */
  readonly ids: readonly string[];
  /** The ones I played with the side that chooses this opening, and the others. */
  readonly chosen: Record3;
  readonly met: Record3;
}

const none = (): { games: number; wins: number; draws: number; losses: number } => ({ games: 0, wins: 0, draws: 0, losses: 0 });

function add(to: { games: number; wins: number; draws: number; losses: number }, game: Played): void {
  to.games++;
  if (game.winner === undefined) to.draws++;
  else if (game.winner === game.me) to.wins++;
  else to.losses++;
}

/** My games by opening. `sideOf` says whose choice an opening is; a family the catalogue does not know is left out. */
export function tally(games: readonly Played[], sideOf: (family: string) => Color | null): Map<string, Mine> {
  const out = new Map<string, { family: string; side: Color; ids: string[]; all: ReturnType<typeof none>; chosen: ReturnType<typeof none>; met: ReturnType<typeof none> }>();
  for (const game of [...games].sort((a, b) => b.at - a.at)) {
    const side = sideOf(game.family);
    if (side === null) continue;
    let row = out.get(game.family);
    if (!row) out.set(game.family, (row = { family: game.family, side, ids: [], all: none(), chosen: none(), met: none() }));
    row.ids.push(game.id);
    add(row.all, game);
    add(side === game.me ? row.chosen : row.met, game);
  }
  return new Map([...out].map(([family, row]) => [family, { family, side: row.side, ids: row.ids, ...row.all, chosen: row.chosen, met: row.met }]));
}

/** Points made, out of a hundred: a win is one, a draw is half. */
export const points = (record: Record3): number => (record.games === 0 ? 0 : percent(record.wins + record.draws / 2, record.games));

const wld = (record: Record3): string => {
  const parts: string[] = [];
  if (record.wins > 0) parts.push(record.wins === 1 ? '1 vinta' : `${record.wins} vinte`);
  if (record.draws > 0) parts.push(record.draws === 1 ? '1 patta' : `${record.draws} patte`);
  if (record.losses > 0) parts.push(record.losses === 1 ? '1 persa' : `${record.losses} perse`);
  return parts.join(', ');
};

const gamesWord = (n: number): string => (n === 1 ? '1 partita' : `${n} partite`);

/** My games with an opening, in words. Under three: the count, and nothing more. */
export function mineSentence(record: Record3 | undefined): string {
  if (!record || record.games === 0) return 'Nelle tue partite non c’è ancora.';
  // Never «…: 2. Troppo poche»: under a line of moves a count followed by a full stop reads as a move number.
  if (record.games < FEW) return record.games === 1 ? 'Nelle tue partite c’è 1 volta: troppo poco per dire come ti va.' : `Nelle tue partite c’è ${record.games} volte: troppo poche per dire come ti va.`;
  return `Nelle tue partite c’è ${record.games} volte: ${wld(record)}.`;
}

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

export type Why = 'weak' | 'against' | 'near';

export interface Pick {
  readonly family: string;
  readonly why: Why;
  /** The side of mine the reason is about: the card opens from there. */
  readonly color: Color;
  /** The reason, with its numbers. */
  readonly text: string;
}

/**
 * Rule 1. The openings I choose often and score worse with: at least five
 * games of mine with the side that chooses them, as many without, and at
 * least ten points fewer there than in all my other games together. The
 * widest gap first. Below that nothing is concluded: the card says the count.
 */
export function weakOnes(mine: ReadonlyMap<string, Mine>): Pick[] {
  const all = [...mine.values()];
  const total = all.reduce((sum, row) => ({ games: sum.games + row.games, wins: sum.wins + row.wins, draws: sum.draws + row.draws, losses: sum.losses + row.losses }), none());
  const picks: { pick: Pick; gap: number; games: number }[] = [];
  for (const row of all) {
    const here = row.chosen;
    if (here.games < WEAK_GAMES) continue;
    const rest: Record3 = { games: total.games - here.games, wins: total.wins - here.wins, draws: total.draws - here.draws, losses: total.losses - here.losses };
    if (rest.games < WEAK_GAMES) continue;
    const gap = points(rest) - points(here);
    if (gap < WEAK_GAP) continue;
    picks.push({
      gap,
      games: here.games,
      pick: { family: row.family, why: 'weak', color: row.side, text: `La scegli spesso e rendi meno: ${gamesWord(here.games)}, ${wld(here)}, il ${points(here)}% dei punti. Nelle altre tue ${rest.games} partite: il ${points(rest)}%.` },
    });
  }
  return picks
    .sort((a, b) => b.gap - a.gap || b.games - a.games)
    .slice(0, EACH)
    .map((entry) => entry.pick);
}

/**
 * Rule 2. The openings the others play against me and I never studied: at
 * least three games where the choice was the opponent's, and nothing of mine
 * on the shelf about them. The most met first.
 */
export function againstOnes(mine: ReadonlyMap<string, Mine>, studied: (family: string) => boolean): Pick[] {
  return [...mine.values()]
    .filter((row) => row.met.games >= FEW && !studied(row.family))
    .sort((a, b) => b.met.games - a.met.games || (a.family < b.family ? -1 : 1))
    .slice(0, EACH)
    .map((row) => ({ family: row.family, why: 'against' as const, color: other(row.side), text: `Te l’hanno giocata contro in ${gamesWord(row.met.games)}: ${wld(row.met)}. Non l’hai ancora studiata.` }));
}

/** A place I reach often where it is my move: where to ask what my level plays. */
export interface Crossroads {
  /** The opening of mine that passes there. */
  readonly family: string;
  readonly color: Color;
  /** The moves that lead there, in UCI and in English notation. */
  readonly ucis: readonly string[];
  readonly sans: readonly string[];
  /** How many games of mine began with these moves. */
  readonly games: number;
  /** What I played from there, in English notation, with how many times. */
  readonly played: Readonly<Record<string, number>>;
}

/** What my level plays from a crossroads, as the explorer counts it. */
export interface LevelMove {
  /** In English notation, as the explorer writes it. */
  readonly san: string;
  readonly games: number;
  /** The family the move leads to, if the catalogue names one there. */
  readonly family: string | null;
}

/**
 * Rule 3. Openings popular at my level that begin like something I already
 * play: from a place I reach in at least three games, a move that at least
 * one game in ten at my level plays, that leads to a named opening, and that
 * I have never played there.
 */
export function nearOnes(places: readonly { at: Crossroads; total: number; moves: readonly LevelMove[]; italian: (family: string) => string; said: string }[]): Pick[] {
  const picks: { pick: Pick; share: number }[] = [];
  const seen = new Set<string>();
  for (const { at, total, moves, italian, said } of places) {
    if (at.games < FEW || total <= 0) continue;
    for (const move of moves) {
      const share = move.games / total;
      if (share < POPULAR || move.family === null || move.family === at.family || (at.played[move.san] ?? 0) > 0 || seen.has(move.family)) continue;
      seen.add(move.family);
      picks.push({
        share,
        pick: {
          family: move.family,
          why: 'near',
          color: at.color,
          text: `Comincia come la tua ${italian(at.family)}: dopo ${said}, al tuo livello il ${percent(move.games, total)}% gioca ${moveNumber(at.sans.length + 1)}${toItalian(move.san)}. Tu sei arrivato lì in ${gamesWord(at.games)} e non l’hai mai giocata.`,
        },
      });
    }
  }
  return picks
    .sort((a, b) => b.share - a.share)
    .slice(0, EACH)
    .map((entry) => entry.pick);
}

/** The places to ask about: for the openings I choose most, the position before the move that makes them. */
export function crossroads(games: readonly Played[], mine: ReadonlyMap<string, Mine>, rootOf: (family: string) => { ucis: readonly string[]; sans: readonly string[]; side: Color } | null, max = EACH): Crossroads[] {
  const out: Crossroads[] = [];
  const asked = new Set<string>();
  const chosen = [...mine.values()].filter((row) => row.chosen.games >= FEW).sort((a, b) => b.chosen.games - a.chosen.games);
  for (const row of chosen) {
    const root = rootOf(row.family);
    if (!root || root.ucis.length < 2) continue;
    const sans = root.sans.slice(0, -1);
    const key = sans.join(' ');
    if (asked.has(key)) continue;
    asked.add(key);
    const through = games.filter((game) => game.me === root.side && sans.every((san, at) => game.sans[at] === san));
    const played: Record<string, number> = {};
    for (const game of through) {
      const next = game.sans[sans.length];
      if (next !== undefined) played[next] = (played[next] ?? 0) + 1;
    }
    out.push({ family: row.family, color: root.side, ucis: root.ucis.slice(0, -1), sans, games: through.length, played });
    if (out.length >= max) break;
  }
  return out;
}
