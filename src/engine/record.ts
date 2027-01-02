/**
 * What the engine found in a game, and how it becomes the same analysis the
 * app already knows how to show: one entry per move, for White, with the
 * judgments of Lichess's own rules (`judge.ts`), exactly as Lichess would
 * have exported it. The labels the app shows are worked out from it when the
 * game is read (`review/reading.ts`), with the app's own scale. Pure: no
 * worker here.
 *
 * Positions are numbered from 0 (the start) to the number of moves; the move
 * at `ply` goes from position `ply` to position `ply + 1`.
 */
import { Chess, normalizeMove } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';

import type { Color, Entry, Hint, Phase, Praise, Side, StoredGame } from '../review/game';

import { advice, asCp, chancesLost, EXCELLENT_WITHIN, gameAccuracy, INITIAL_CP, phaseAccuracies, pointsLost, rounded, type Eval } from './judge';
import { chances, isFirst, positive, sameKey, worthThreeLines } from './labels';
import type { Found } from './uci';

/** Shown where a judgment is the engine's. */
export const ENGINE_NAME = 'Stockfish';
/**
 * Stockfish comes in two editions: the light one (about 1.8 MB, on a phone
 * and until the other is here) and the complete one (about 99 MB, on a
 * computer). A game is analysed by one of them from start to end.
 */
export type Edition = 'lite' | 'full';
/** The engine and how it is asked, by edition: a record made with anything else is made again. */
export const ENGINE_VERSIONS: Readonly<Record<Edition, string>> = { lite: 'stockfish-19-lite-single/1', full: 'stockfish-19-single/1' };
/** The light edition: what every analysis made before the complete one existed carries. */
export const ENGINE_VERSION = ENGINE_VERSIONS.lite;
/** Which edition made a record; null for a version this app does not know. */
export const editionOf = (version: string): Edition | null => (version === ENGINE_VERSIONS.full ? 'full' : version === ENGINE_VERSIONS.lite ? 'lite' : null);
export const FIRST_NODES = 200_000;
export const SECOND_NODES = 600_000;
/** `Info.LineMaxPlies` of lila: how much of a line is kept. */
const LINE_MAX = 12;
/**
 * The second pass looks again where a judgment could change: a move that
 * lost between these two shares of the winning chances is within reach of
 * one of the thresholds of Lichess (0.1, 0.2, 0.3). Measured on twelve games
 * Lichess had analysed: a third of the positions, and the same agreement as
 * looking again at every move that lost anything.
 */
export const NEAR: readonly [number, number] = [0.07, 0.33];
/**
 * The same for the scale of this app, in points of winning probability out
 * of 100: from a point and a half under its first threshold (5) to a point
 * and a half over its last (20). A move that gave up 19 or 21 points is an
 * Errore or an Errore grave by very little, and deserves the deeper look.
 */
export const NEAR_POINTS: readonly [number, number] = [3.5, 21.5];
/** For each side the heaviest errors are looked at again whatever they lost: they are what the review shows first. */
export const HEAVIEST = 3;

export interface Spot {
  readonly fen: string;
  readonly turn: Color;
  /** The move played from here, as chessops writes it (castling: the king onto its rook). */
  readonly played?: string;
  /** The rules say the game is over here: nothing for the engine to do. */
  readonly end: 'mate' | 'draw' | null;
}

/** Every position of the game, the last one included. Throws on an illegal move. */
export function spotsOf(sans: readonly string[]): Spot[] {
  const pos = Chess.fromSetup(parseFen(INITIAL_FEN).unwrap()).unwrap();
  const spots: Spot[] = [];
  for (const san of sans) {
    const move = parseSan(pos, san);
    if (!move) throw new Error(`Illegal move: ${san}`);
    spots.push({ fen: makeFen(pos.toSetup()), turn: pos.turn, played: makeUci(move), end: null });
    pos.play(move);
  }
  spots.push({ fen: makeFen(pos.toSetup()), turn: pos.turn, end: pos.isCheckmate() ? 'mate' : pos.isStalemate() || pos.isInsufficientMaterial() ? 'draw' : null });
  return spots;
}

/** A move of the engine (`e1g1`) as chessops writes it (`e1h1`), or null if it cannot be played. */
export function sameMove(fen: string, uci: string): string | null {
  const setup = parseFen(fen);
  const move = parseUci(uci);
  if (setup.isErr || !move) return null;
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) return null;
  const normal = normalizeMove(pos.value, move);
  return pos.value.isLegal(normal) ? makeUci(normal) : null;
}

/** A line of the engine in English SAN, as far as it can be played. */
export function sanLine(fen: string, ucis: readonly string[], max = LINE_MAX): string[] {
  const setup = parseFen(fen);
  if (setup.isErr) return [];
  const made = Chess.fromSetup(setup.value);
  if (made.isErr) return [];
  const pos = made.value;
  const sans: string[] = [];
  for (const uci of ucis.slice(0, max)) {
    const move = parseUci(uci);
    if (!move) break;
    const normal = normalizeMove(pos, move);
    if (!pos.isLegal(normal)) break;
    sans.push(makeSanAndPlay(pos, normal));
  }
  return sans;
}

export interface EngineRecord {
  /** The id of the game. */
  readonly id: string;
  readonly at: number;
  readonly version: string;
  /** The moves it was made for: a record never speaks of another line. */
  readonly moves: string;
  /** One per position: the first pass. Null where it has not arrived, and at the end of the game. */
  readonly first: readonly (Found | null)[];
  /** The second pass, only for the positions in `again`. */
  readonly second: readonly (Found | null)[];
  /** The positions the second pass looks at; null until the first is over. */
  readonly again: readonly number[] | null;
  /** True when the judgments are final: both passes are over. */
  readonly done: boolean;
  /** The positions where three lines are asked for, for the positive labels; missing until the passes before are over. */
  readonly wide?: readonly number[] | null;
  /** The searches with three lines, for the positions in `wide`. */
  readonly third?: readonly (Found | null)[];
  /** True when the positive labels are final too: nothing is left to do. */
  readonly labelled?: boolean;
}

export function emptyRecord(id: string, sans: readonly string[], at: number, edition: Edition = 'lite'): EngineRecord {
  const empty = Array.from({ length: sans.length + 1 }, () => null);
  return { id, at, version: ENGINE_VERSIONS[edition], moves: sans.join(' '), first: empty, second: [...empty], again: null, done: false };
}

/** A record read from the archive, if it is still good for this game: made by either edition, for these moves. */
export function usable(record: EngineRecord | undefined, sans: readonly string[]): record is EngineRecord {
  return record !== undefined && editionOf(record.version) !== null && record.moves === sans.join(' ') && record.first.length === sans.length + 1;
}

/** True when an engine has already found something for this record: from here on it is that engine's. */
export const begun = (record: EngineRecord): boolean => record.first.some((found) => found !== null);

/**
 * The record a game is analysed with now. One engine from start to end: a
 * record with work in it goes on with the edition that began it, and if that
 * was the complete one and it is not there any more, the game starts again
 * with the light one. An empty record takes the edition in use.
 */
export function recordFor(record: EngineRecord, sans: readonly string[], now: Edition, at: number): EngineRecord {
  const made = editionOf(record.version) ?? 'lite';
  if (made === now) return record;
  if (!begun(record)) return emptyRecord(record.id, sans, record.at, now);
  return made === 'full' ? emptyRecord(record.id, sans, at, 'lite') : record;
}

/** The positions the engine has to look at: all but a game that is over. */
export const asked = (spots: readonly Spot[]): number[] => spots.flatMap((spot, at) => (spot.end ? [] : [at]));

/** How many positions the first pass has done, and how many there are. */
export function progressOf(record: EngineRecord, spots: readonly Spot[]): { done: number; total: number } {
  const all = asked(spots);
  return { done: all.filter((at) => record.first[at]).length, total: all.length };
}

/** What is known of a position: the second pass when `refined`, else the first. */
const seen = (record: EngineRecord, at: number, refined: boolean): Found | null => (refined ? record.second[at] : null) ?? record.first[at] ?? null;

/** The evaluation of a position for White: the engine's, or what the rules say of a drawn end. */
function evalAt(record: EngineRecord, spots: readonly Spot[], at: number, refined: boolean): Eval | null {
  const spot = spots[at];
  if (!spot || spot.end === 'mate') return null;
  if (spot.end === 'draw') return { cp: 0 };
  return seen(record, at, refined)?.eval ?? null;
}

/**
 * The analysis as far as the first pass has arrived without a gap, in the
 * shape Lichess exports: the evaluation after each move and, for a move the
 * rules of Lichess judge, what the engine played instead and its line.
 * One entry short when the last move mates, as with Lichess.
 */
export function entriesOf(record: EngineRecord, spots: readonly Spot[], refined: boolean): Entry[] {
  const entries: Entry[] = [];
  for (let ply = 0; ply + 1 < spots.length; ply++) {
    const from = spots[ply]!;
    const before = seen(record, ply, refined);
    const after = evalAt(record, spots, ply + 1, refined);
    if (!before || !after) break;
    const value: Entry = 'mate' in after ? { mate: after.mate } : { cp: after.cp };
    // Lichess judges only a move that was not its own first choice (`Info.hasVariation`).
    const name = sameMove(from.fen, before.best) === from.played ? null : advice(before.eval, after, from.turn);
    const line = name ? sanLine(from.fen, before.line) : [];
    entries.push(name && line.length > 0 ? { ...value, judgment: name, best: before.best, line } : value);
  }
  return entries;
}

/** True when the first pass has every position. */
export const firstOver = (record: EngineRecord, spots: readonly Spot[]): boolean => asked(spots).every((at) => record.first[at]);

/**
 * The positions worth a second, deeper look, in the order of the game:
 * before and after every move whose judgment is near a threshold, and the
 * heaviest errors of each side.
 */
export function againOf(record: EngineRecord, spots: readonly Spot[]): number[] {
  const again = new Set<number>();
  const take = (ply: number): void => {
    again.add(ply);
    if (!spots[ply + 1]!.end) again.add(ply + 1);
  };
  const errors: { ply: number; turn: Color; lost: number }[] = [];
  for (let ply = 0; ply + 1 < spots.length; ply++) {
    const from = spots[ply]!;
    const before = record.first[ply];
    const after = evalAt(record, spots, ply + 1, false);
    if (!before || !after || sameMove(from.fen, before.best) === from.played) continue;
    const lost = chancesLost(before.eval, after, from.turn);
    if (lost === null) {
      // With a mate on one side there is no distance to measure: only whether the rules judge it.
      if (advice(before.eval, after, from.turn) !== null) take(ply);
      continue;
    }
    const points = pointsLost(before.eval, after, from.turn);
    if ((lost >= NEAR[0] && lost <= NEAR[1]) || (points >= NEAR_POINTS[0] && points <= NEAR_POINTS[1])) take(ply);
    else if (lost > NEAR[1]) errors.push({ ply, turn: from.turn, lost });
  }
  for (const color of ['white', 'black'] as const) {
    const mine = errors.filter((error) => error.turn === color).sort((a, b) => b.lost - a.lost);
    for (const error of mine.slice(0, HEAVIEST)) take(error.ply);
  }
  return [...again].sort((a, b) => a - b);
}

const previousOf = (spots: readonly Spot[], ply: number): { fen: string; played: string } | undefined => (ply > 0 ? { fen: spots[ply - 1]!.fen, played: spots[ply - 1]!.played! } : undefined);

/**
 * The positions where three lines are worth asking for (`worthThreeLines`):
 * the moves that could be Geniale, of either side, and the first choices of
 * `side` that could be Grande mossa. A move that mates has its own label.
 */
export function wideOf(record: EngineRecord, spots: readonly Spot[], side: Color | null): number[] {
  const wide: number[] = [];
  for (let ply = 0; ply + 1 < spots.length; ply++) {
    const from = spots[ply]!;
    const before = seen(record, ply, true);
    if (!before || !from.played || spots[ply + 1]!.end === 'mate') continue;
    const after = evalAt(record, spots, ply + 1, true);
    const lost = after ? chancesLost(before.eval, after, from.turn) : null;
    if (worthThreeLines({ fen: from.fen, played: from.played, turn: from.turn, previous: previousOf(spots, ply) }, before.best, lost, side)) wide.push(ply);
  }
  return wide;
}

/**
 * The moves of which the engine may still say something more (Geniale,
 * Grande mossa, La migliore) than what the numbers say now: until the
 * labels are given, a screen says of these that the engine is looking, and
 * not a word it would have to take back. They are the moves it has not
 * reached yet, its first choices, and those worth three lines. None once
 * the labels are there: then every move has its word for good.
 */
export function awaitedOf(record: EngineRecord, spots: readonly Spot[], side: Color | null): number[] {
  if (record.labelled) return [];
  const awaited: number[] = [];
  for (let ply = 0; ply + 1 < spots.length; ply++) {
    const from = spots[ply]!;
    if (!from.played || spots[ply + 1]!.end === 'mate') continue;
    const before = seen(record, ply, true);
    if (!before) {
      awaited.push(ply);
      continue;
    }
    const after = evalAt(record, spots, ply + 1, true);
    const lost = after ? chancesLost(before.eval, after, from.turn) : null;
    const move = { fen: from.fen, played: from.played, turn: from.turn, previous: previousOf(spots, ply) };
    if (isFirst({ ...move, before }) || worthThreeLines(move, before.best, lost, side)) awaited.push(ply);
  }
  return awaited;
}

/**
 * The positive labels of a game, by move (from 0), each with what is needed
 * to say why. `judged` says which moves already carry a judgment, of Lichess
 * or of its rules: those get none. Grande mossa and Geniale are given once
 * for a position: when it comes back, the same move is only the best.
 */
export function labelsOf(record: EngineRecord, spots: readonly Spot[], judged: (ply: number) => boolean): Record<number, Praise> {
  const labels: Record<number, Praise> = {};
  const praised = new Set<string>();
  for (let ply = 0; ply + 1 < spots.length; ply++) {
    const from = spots[ply]!;
    if (!from.played || judged(ply) || spots[ply + 1]!.end === 'mate') continue;
    const before = record.third?.[ply] ?? seen(record, ply, true);
    const after = evalAt(record, spots, ply + 1, true);
    if (!before || !after) continue;
    const move = { fen: from.fen, turn: from.turn, played: from.played, before, after, previous: previousOf(spots, ply) };
    let kind = positive(move);
    // A position that comes back (a perpetual, a repetition) is found once: the second time the move is only the best.
    if (kind === 'great' || kind === 'brilliant') {
      const key = `${sameKey(from.fen)} ${from.played}`;
      if (praised.has(key)) kind = isFirst(move) ? 'best' : null;
      praised.add(key);
    }
    if (!kind) continue;
    const other = before.others?.[0];
    const second = other ? sanLine(from.fen, other.line, 1)[0] : undefined;
    const gap = other ? Math.round(chances(before.eval, from.turn) - chances(other.eval, from.turn)) : undefined;
    labels[ply] = { kind, first: isFirst(move), ...(second !== undefined && gap !== undefined ? { second, gap } : {}) };
  }
  return labels;
}

const evalOfEntry = (entry: Entry | undefined): Eval | null => (!entry ? null : entry.mate !== undefined ? { mate: entry.mate } : entry.cp !== undefined ? { cp: entry.cp } : null);

/**
 * What the engine would have played, for the moves of which the analysis
 * says nothing better: only where the move gave up more than 2 points on
 * the evaluations of that analysis, the engine's first choice was another
 * move, and the engine too puts the move played more than 2 points under
 * its own. These are never judgments: they are what «Meglio …» can name.
 */
export function hintsOf(record: EngineRecord, spots: readonly Spot[], analysis: readonly Entry[]): Record<number, Hint> {
  const hints: Record<number, Hint> = {};
  for (let ply = 0; ply + 1 < spots.length && ply < analysis.length; ply++) {
    const from = spots[ply]!;
    const entry = analysis[ply]!;
    if (entry.best || !from.played) continue;
    const found = seen(record, ply, true);
    if (!found || sameMove(from.fen, found.best) === from.played) continue;
    const before = ply === 0 ? { cp: INITIAL_CP } : evalOfEntry(analysis[ply - 1]);
    const after = evalOfEntry(entry);
    if (!before || !after || pointsLost(before, after, from.turn) <= EXCELLENT_WITHIN) continue;
    const reached = evalAt(record, spots, ply + 1, true);
    if (!reached || pointsLost(found.eval, reached, from.turn) <= EXCELLENT_WITHIN) continue;
    const line = sanLine(from.fen, found.line);
    if (line.length > 0) hints[ply] = { best: found.best, line };
  }
  return hints;
}

type Stats = Pick<Side, 'accuracy' | 'phases' | 'inaccuracy' | 'mistake' | 'blunder'>;

/** What Lichess says of each side of an analysed game, with its formulas, from these entries. */
function statsOf(game: StoredGame, record: EngineRecord, spots: readonly Spot[], entries: readonly Entry[], refined: boolean): Record<Color, Stats> {
  const start = evalAt(record, spots, 0, refined);
  const cps: (number | null)[] = [start ? asCp(start) : null, ...entries.map((entry) => (entry.mate !== undefined ? asCp({ mate: entry.mate }) : (entry.cp ?? null)))];
  const accuracy = gameAccuracy('white', cps);
  const phases = phaseAccuracies(game.division, cps);
  const side = (color: Color): Stats => {
    const mine = entries.filter((_, ply) => (ply % 2 === 0) === (color === 'white'));
    const count = (name: string): number => mine.filter((entry) => entry.judgment === name).length;
    const byPhase = Object.fromEntries(Object.entries(phases[color]).map(([phase, value]) => [phase, rounded(value)])) as Partial<Record<Phase, number>>;
    const value = accuracy[color];
    return {
      ...(value === null ? {} : { accuracy: rounded(value) }),
      ...(Object.keys(byPhase).length > 0 ? { phases: byPhase } : {}),
      inaccuracy: count('Inaccuracy'),
      mistake: count('Mistake'),
      blunder: count('Blunder'),
    };
  };
  return { white: side('white'), black: side('black') };
}

/**
 * The game with what the engine has found, as far as it has arrived. A game
 * Lichess has analysed keeps its analysis as it is, its judgments always
 * prevail, and the engine only adds the positive labels. `refined` takes the
 * second pass where there is one.
 */
export function withEngine(game: StoredGame, record: EngineRecord, refined: boolean = record.done): StoredGame {
  if (!usable(record, game.sans)) return game;
  const spots = spotsOf(game.sans);
  if (game.analysis && !game.by) {
    if (!record.labelled) return game;
    return { ...game, labels: labelsOf(record, spots, (ply) => game.analysis![ply]?.judgment !== undefined), hints: hintsOf(record, spots, game.analysis) };
  }
  const entries = entriesOf(record, spots, refined);
  if (entries.length === 0) return game;
  const whole = entries.length === spots.length - (spots.at(-1)!.end === 'mate' ? 2 : 1);
  const hints = hintsOf(record, spots, entries);
  if (!whole) return { ...game, analysis: entries, by: 'stockfish', partial: true, hints };
  const stats = statsOf(game, record, spots, entries, refined);
  const labels = record.labelled ? { labels: labelsOf(record, spots, (ply) => entries[ply]?.judgment !== undefined) } : {};
  return { ...game, analysis: entries, by: 'stockfish', white: { ...game.white, ...stats.white }, black: { ...game.black, ...stats.black }, hints, ...labels };
}

/**
 * True when the engine still has something to find in a finished game: its
 * analysis, if Lichess has not made one, or the positive labels.
 */
export const needsEngine = (game: StoredGame): boolean => game.sans.length >= 2 && (game.analysis === undefined || game.labels === undefined);

/** True when the analysis covers the whole game: Lichess's always does, the engine's once the first pass is over. */
export const wholeGame = (game: StoredGame): boolean => game.analysis !== undefined && !game.partial;
