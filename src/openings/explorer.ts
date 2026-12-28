/**
 * The opening explorer of Lichess, read and laid side by side: my games,
 * the players of my level, the masters. Nothing here judges a move: these
 * are counts of games, and comparisons of counts.
 */
export type Source = 'mine' | 'level' | 'masters';
export const SOURCES: readonly Source[] = ['mine', 'level', 'masters'];

export interface Tally {
  readonly white: number;
  readonly draws: number;
  readonly black: number;
}

export interface MoveStat extends Tally {
  readonly uci: string;
  readonly san: string;
}

export interface OpeningName {
  readonly eco: string;
  readonly name: string;
}

/** A game of mine that went through a position, as the explorer lists it. */
export interface RecentGame {
  readonly id: string;
  /** The move played from the position, when the explorer says it. */
  readonly uci: string | null;
  readonly winner: 'white' | 'black' | null;
  readonly white: { readonly name: string; readonly rating: number | null };
  readonly black: { readonly name: string; readonly rating: number | null };
  /** "2026-03", as Lichess gives it. */
  readonly month: string | null;
}

export interface Answer extends Tally {
  readonly moves: readonly MoveStat[];
  readonly opening: OpeningName | null;
  readonly recent: readonly RecentGame[];
}

export const total = (tally: Tally): number => tally.white + tally.draws + tally.black;

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

function readOpening(raw: unknown): OpeningName | null {
  if (!isRecord(raw)) return null;
  const name = text(raw.name);
  return name ? { eco: text(raw.eco) ?? '', name } : null;
}

function readSide(raw: unknown): { name: string; rating: number | null } {
  const side = isRecord(raw) ? raw : {};
  return { name: text(side.name) ?? '?', rating: typeof side.rating === 'number' ? side.rating : null };
}

/** An answer of any of the three endpoints. Null when it is not one. */
export function readAnswer(raw: unknown): Answer | null {
  if (!isRecord(raw) || !Array.isArray(raw.moves)) return null;
  const moves: MoveStat[] = [];
  for (const move of raw.moves) {
    if (!isRecord(move)) continue;
    const uci = text(move.uci);
    const san = text(move.san);
    if (!uci || !san) continue;
    moves.push({ uci, san, white: count(move.white), draws: count(move.draws), black: count(move.black) });
  }
  const recent: RecentGame[] = [];
  for (const game of Array.isArray(raw.recentGames) ? raw.recentGames : []) {
    if (!isRecord(game)) continue;
    const id = text(game.id);
    if (!id) continue;
    recent.push({
      id,
      uci: text(game.uci),
      winner: game.winner === 'white' || game.winner === 'black' ? game.winner : null,
      white: readSide(game.white),
      black: readSide(game.black),
      month: text(game.month),
    });
  }
  return { white: count(raw.white), draws: count(raw.draws), black: count(raw.black), moves, opening: readOpening(raw.opening), recent };
}

/* ---------- my level ---------- */

/** The rating groups of the explorer: each starts at its number and ends before the next. */
export const GROUPS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500] as const;

/** The group of my rating and the ones beside it. */
export function groupsAround(rating: number): number[] {
  let at = 0;
  for (let i = 0; i < GROUPS.length; i++) if (rating >= GROUPS[i]!) at = i;
  return GROUPS.slice(Math.max(0, at - 1), Math.min(GROUPS.length, at + 2));
}

/** "1200–1799", "2200 e oltre": the ratings a list of groups covers. */
export function spanOf(groups: readonly number[]): string {
  if (groups.length === 0) return '';
  const first = groups[0]!;
  const after = GROUPS[GROUPS.indexOf(groups[groups.length - 1] as (typeof GROUPS)[number]) + 1];
  if (after === undefined) return `${first} e oltre`;
  return first === 0 ? `fino a ${after - 1}` : `${first}–${after - 1}`;
}

/* ---------- the three columns, on the same rows ---------- */

export interface Row {
  readonly uci: string;
  readonly san: string;
  readonly mine: MoveStat | null;
  readonly level: MoveStat | null;
  readonly masters: MoveStat | null;
}

export type Answers = Readonly<Partial<Record<Source, Answer | null>>>;

export const ROWS_MAX = 12;

/**
 * The same move on the same row in the three columns. The order never
 * depends on which answer came first: the moves of my level by how much they
 * are played, then the masters' that are not among them, then mine alone.
 * So a column that fills later adds its numbers, and at most rows below.
 */
export function rowsOf(answers: Answers, max = ROWS_MAX): Row[] {
  const order: string[] = [];
  const sans: Record<string, string> = {};
  for (const source of ['level', 'masters', 'mine'] as const) {
    const moves = [...(answers[source]?.moves ?? [])].sort((a, b) => total(b) - total(a));
    for (const move of moves) {
      if (sans[move.uci] === undefined) order.push(move.uci);
      sans[move.uci] ??= move.san;
    }
  }
  const find = (source: Source, uci: string): MoveStat | null => answers[source]?.moves.find((move) => move.uci === uci) ?? null;
  // A move of mine is never cut away by the limit: it is why I am looking.
  const kept = order.filter((uci, i) => i < max || find('mine', uci) !== null);
  return kept.map((uci) => ({ uci, san: sans[uci]!, mine: find('mine', uci), level: find('level', uci), masters: find('masters', uci) }));
}

/** Under five games a percentage says more than it knows: the number is shown instead. */
export const PERCENT_MIN = 5;
export const showsPercent = (games: number): boolean => games >= PERCENT_MIN;

/** A share as a whole percentage. */
export const percent = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** How a move ended, for whoever has `color`: wins, draws, losses. */
export function outcomeFor(stat: Tally, color: 'white' | 'black'): { wins: number; draws: number; losses: number } {
  return color === 'white' ? { wins: stat.white, draws: stat.draws, losses: stat.black } : { wins: stat.black, draws: stat.draws, losses: stat.white };
}

/** A count as it is written in Italian: 1240, 12.400. The same in every browser. */
export function countText(n: number): string {
  const digits = String(Math.round(n));
  return digits.length < 5 ? digits : digits.replace(/\B(?=(\d{3})+$)/g, '.');
}

/** "1 partita", "12 partite", "12.400 partite". */
export function gamesText(games: number): string {
  return games === 1 ? '1 partita' : `${countText(games)} partite`;
}

/* ---------- where I leave the masters ---------- */

/** "Often": at least this many games of mine, and this share of my games from the position. */
export const OFTEN_GAMES = 3;
export const OFTEN_SHARE = 0.3;
/** "Almost never": under this share of the masters' games, when they have at least this many. */
export const RARE_SHARE = 0.02;
export const MASTERS_GAMES = 100;

export interface Detachment {
  readonly uci: string;
  readonly san: string;
  readonly mine: number;
  readonly mineOf: number;
  readonly masters: number;
  readonly mastersOf: number;
}

/** The move I play most from a position, when there are enough games to go on. */
export function mostPlayed(mine: Answer | null): MoveStat | null {
  let best: MoveStat | null = null;
  for (const move of mine?.moves ?? []) if (!best || total(move) > total(best)) best = move;
  return best && total(best) >= OFTEN_GAMES ? best : null;
}

/**
 * The move I play often here and the masters almost never: a comparison of
 * two counts, nothing more. Null when the counts do not say it.
 */
export function detachment(mine: Answer | null, masters: Answer | null): Detachment | null {
  if (!mine || !masters) return null;
  const move = mostPlayed(mine);
  const mineOf = total(mine);
  const mastersOf = total(masters);
  if (!move || total(move) / mineOf < OFTEN_SHARE || mastersOf < MASTERS_GAMES) return null;
  const theirs = masters.moves.find((m) => m.uci === move.uci);
  const played = theirs ? total(theirs) : 0;
  if (played / mastersOf >= RARE_SHARE) return null;
  return { uci: move.uci, san: move.san, mine: total(move), mineOf, masters: played, mastersOf };
}

/** The sentence under "Ti stacchi qui": only the four counts. */
export function detachmentSentence(found: Detachment, san: string): string {
  const times = (n: number): string => (n === 1 ? '1 volta' : `${countText(n)} volte`);
  const theirs = found.masters === 0 ? `I maestri mai, in ${gamesText(found.mastersOf)}.` : `I maestri ${times(found.masters)} su ${countText(found.mastersOf)}.`;
  return `Qui giochi ${san} ${times(found.mine)} su ${countText(found.mineOf)}. ${theirs}`;
}

/**
 * A count of games in a few characters, to stand beside a bar: "231",
 * "4.105", "51 mila", "112 mila", "1,4 milioni". The exact number stays in
 * the bar's own description.
 */
export function shortCount(games: number): string {
  const n = Math.max(0, Math.round(games));
  if (n < 1000) return String(n);
  if (n < 10_000) return `${Math.floor(n / 1000)}.${String(n % 1000).padStart(3, '0')}`;
  const thousands = Math.round(n / 1000);
  if (thousands < 1000) return `${thousands} mila`;
  const tenths = Math.round(n / 100_000);
  if (tenths === 10) return '1 milione';
  return `${tenths % 10 === 0 ? tenths / 10 : `${Math.floor(tenths / 10)},${tenths % 10}`} milioni`;
}

/**
 * How long the bar of an opening is, from 0 to 1, beside the most played one.
 * By the square root of the count: between the most played openings and the
 * others there are two orders of magnitude, and a bar as long as the count
 * would show a few long ones and a hundred dots. The number beside it says
 * the count itself.
 */
export function barShare(games: number, most: number): number {
  if (!(games > 0) || !(most > 0)) return 0;
  return Math.min(1, Math.sqrt(games / most));
}
