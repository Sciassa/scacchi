/**
 * A puzzle of Lichess, read. `game.pgn` holds `initialPly + 1` moves: the
 * last one is the opponent's, the move that creates the chance, and it is
 * played on the board. After it the solver is to move and `solution[0]` is
 * the solver's first move; then the opponent's answer and the solver's move
 * alternate. (The CSV database of puzzles is different; this is the API.)
 * Checked on real puzzles in `puzzles.test.ts`.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { Color, NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';

import type { MoveKind } from '../board/kinds';

export interface Puzzle {
  readonly id: string;
  readonly rating: number;
  readonly themes: readonly string[];
  /** The position before the opponent's last move, and that move. */
  readonly fen: string;
  readonly lead: NormalMove;
  /** The position to solve: after the lead, with the solver to move. */
  readonly start: string;
  readonly me: Color;
  /** UCI moves: mine at even places, the opponent's answers at odd ones. */
  readonly solution: readonly string[];
  /** The game it comes from, on Lichess. */
  readonly gameId: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Reads one puzzle as the API gives it. Null if anything in it does not hold together. */
export function readPuzzle(raw: unknown): Puzzle | null {
  if (!isObject(raw) || !isObject(raw.game) || !isObject(raw.puzzle)) return null;
  const { game, puzzle } = raw;
  if (typeof puzzle.id !== 'string' || typeof game.pgn !== 'string' || !Array.isArray(puzzle.solution)) return null;
  const sans = game.pgn.split(/\s+/).filter(Boolean);
  if (sans.length === 0 || typeof puzzle.initialPly !== 'number' || sans.length !== puzzle.initialPly + 1) return null;
  const pos = Chess.default();
  let fen = '';
  let lead: NormalMove | null = null;
  for (const [i, san] of sans.entries()) {
    const move = parseSan(pos, san);
    if (!move || !('from' in move)) return null;
    if (i === sans.length - 1) {
      fen = makeFen(pos.toSetup());
      lead = move;
    }
    pos.play(move);
  }
  if (!lead) return null;
  const solution = puzzle.solution.filter((move): move is string => typeof move === 'string');
  // The solver always has the last word.
  if (solution.length === 0 || solution.length % 2 === 0 || solution.length !== puzzle.solution.length) return null;
  // Every move of the solution is legal where it is played.
  const check = pos.clone();
  for (const uci of solution) {
    const move = parseUci(uci);
    if (!move || !('from' in move) || !check.isLegal(move)) return null;
    check.play(move);
  }
  return {
    id: puzzle.id,
    rating: typeof puzzle.rating === 'number' ? puzzle.rating : 0,
    themes: Array.isArray(puzzle.themes) ? puzzle.themes.filter((theme): theme is string => typeof theme === 'string') : [],
    fen,
    lead,
    start: makeFen(pos.toSetup()),
    me: pos.turn,
    solution,
    gameId: typeof game.id === 'string' ? game.id : '',
  };
}

/** A batch as `GET /api/puzzle/batch/{angle}` gives it: the puzzles and the player's puzzle rating. */
export function readBatch(raw: unknown): { puzzles: Puzzle[]; rating: number | null } {
  const body = isObject(raw) ? raw : {};
  const puzzles = (Array.isArray(body.puzzles) ? body.puzzles : []).map(readPuzzle).filter((puzzle): puzzle is Puzzle => puzzle !== null);
  const glicko = isObject(body.glicko) ? body.glicko : {};
  return { puzzles, rating: typeof glicko.rating === 'number' ? Math.round(glicko.rating) : null };
}

const same = (a: NormalMove, b: NormalMove): boolean => a.from === b.from && a.to === b.to && (a.promotion ?? null) === (b.promotion ?? null);

/**
 * Is this the move? The move of the solution is; so is any other move that
 * gives mate at once, because the rules say there is nothing better.
 */
export function checkMove(pos: Chess, move: NormalMove, expected: string): 'solution' | 'mate' | 'other' {
  const wanted = parseUci(expected);
  if (wanted && 'from' in wanted && same(move, wanted)) return 'solution';
  if (!pos.isLegal(move)) return 'other';
  const after = pos.clone();
  after.play(move);
  return after.isCheckmate() ? 'mate' : 'other';
}

/** How far above my puzzle rating a puzzle must be for "Grande mossa". */
export const GREAT_ABOVE = 200;

/**
 * The label a solved puzzle earns. Each has a condition that can be read in
 * the data of Lichess: its theme `sacrifice`, its rating against mine, a
 * mate on the board. None is an opinion of ours.
 */
export function labelFor(puzzle: Pick<Puzzle, 'themes' | 'rating'>, solved: { firstTry: boolean; mate: boolean; myRating: number | null }): MoveKind | null {
  if (solved.firstTry && puzzle.themes.includes('sacrifice')) return 'brilliant';
  if (solved.firstTry && solved.myRating !== null && puzzle.rating >= solved.myRating + GREAT_ABOVE) return 'great';
  if (solved.mate) return 'mate';
  return null;
}
