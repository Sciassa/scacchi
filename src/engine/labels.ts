/**
 * The labels Lichess does not give: La migliore, Grande mossa, Geniale.
 * Their rules are this app's own, written down by its user and kept narrow:
 * better to miss a true brilliancy than to hand out a false one.
 *
 *   La migliore   the move played is the engine's first choice.
 *   Grande mossa  the first choice, when the second choice loses at least
 *                 10 points of winning chances (on a scale of 100), and the
 *                 move is neither the only legal one nor an obvious one: a
 *                 recapture, the capture of something left to be taken, or
 *                 a piece that only steps away from a cheaper one attacking
 *                 it. A position that comes back earns it once (`record.ts`).
 *   Geniale       all of these:
 *                 - the first choice, or within 2 points of it;
 *                 - it offers a piece, not a pawn: after the move the piece
 *                   can be taken and, with every exchange on that square
 *                   played out, the mover is at least 1 point down, counting
 *                   what the move itself captured (1, 3, 3, 5, 9). The offer
 *                   counts even when declining it is better;
 *                 - the game was not won anyway: the second choice is under
 *                   97%. Unless the sacrifice leads to a forced mate;
 *                 - after the move the mover has at least 50%;
 *                 - it is not a way into a dead draw: when the position
 *                   after is level and the second choice was worth the
 *                   same, within 2 points, nothing was found.
 *
 * What is an offer and what is a recapture is read from the rules alone
 * (chessops); the percentages are Lichess's winning chances (`judge.ts`) of
 * the engine's evaluations. Nothing here explains why a move is good.
 */
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import type { NormalMove, Role, Square } from 'chessops/types';
import { makeUci, opposite, parseUci } from 'chessops/util';

import type { Color } from '../review/game';

import { povOf, winPercent, type Eval } from './judge';
import type { Found } from './uci';

export type Positive = 'best' | 'great' | 'brilliant';

/** Grande mossa: how much worse the second choice must be, in points of winning chances out of 100. */
export const GREAT_GAP = 10;
/** Geniale: how far from the first choice the move may be. */
export const BRILLIANT_WITHIN = 2;
/**
 * Geniale: the second choice must be under this, or the game was won anyway.
 * On the curve of Lichess 97% are about 9.4 pawns.
 */
export const WON_ANYWAY = 97;
/** Geniale: what the mover must still have after the move. */
export const BRILLIANT_KEEPS = 50;
/** Geniale: the least the offer must cost, in points of material. */
export const OFFER = 1;
/** Geniale: how near 50% the position after must be to count as level. */
export const LEVEL = 2;

const VALUE: Readonly<Record<Role, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
/** The order in which pieces take: the cheapest first, the king last. */
const ORDER: Readonly<Record<Role, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

function positionOf(fen: string): Chess | null {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const pos = Chess.fromSetup(setup.value);
  return pos.isErr ? null : pos.value;
}

function moveOf(pos: Chess, uci: string): NormalMove | null {
  const move = parseUci(uci);
  if (!move || !('from' in move)) return null;
  const normal = normalizeMove(pos, move) as NormalMove;
  return pos.isLegal(normal) ? normal : null;
}

/** Who takes first on a square: the cheapest piece that legally can, the king last. */
function taker(pos: Chess, square: Square): { from: Square; role: Role } | null {
  let found: { from: Square; role: Role } | null = null;
  for (const from of pos.board[pos.turn]) {
    const role = pos.board.getRole(from)!;
    if (found && ORDER[role] >= ORDER[found.role]) continue;
    if (pos.dests(from).has(square)) found = { from, role };
  }
  return found;
}

function take(pos: Chess, from: Square, role: Role, square: Square): Chess {
  const next = pos.clone();
  const promotes = role === 'pawn' && (square >> 3 === 0 || square >> 3 === 7);
  next.play({ from, to: square, ...(promotes ? { promotion: 'queen' as const } : {}) });
  return next;
}

/**
 * What the side to move wins, in points, by taking on `square` and playing
 * out every exchange there, each side taking with its cheapest piece and
 * free to stop when going on would cost it. 0 when nothing may take, or
 * when taking loses. Only legal captures: a pinned piece does not take.
 */
export function exchange(pos: Chess, square: Square): number {
  const target = pos.board.get(square);
  if (!target || target.color === pos.turn) return 0;
  const first = taker(pos, square);
  if (!first) return 0;
  return Math.max(0, VALUE[target.role] - exchange(take(pos, first.from, first.role, square), square));
}

/**
 * How many points the mover is down after `uci`, if the piece that moved is
 * taken and every exchange on its square is played out, counting what the
 * move itself captured. 0 or less: no offer. Pawns and kings offer nothing,
 * and neither does a piece that is simply exchanged: taken by one worth as
 * much or more, which is then taken back. What is lost further on in such
 * an exchange is not the piece that was offered.
 */
export function offered(fen: string, uci: string): number {
  const pos = positionOf(fen);
  const move = pos && moveOf(pos, uci);
  if (!pos || !move) return 0;
  const piece = pos.board.get(move.from);
  if (!piece || piece.role === 'pawn' || piece.role === 'king') return 0;
  const taken = pos.board.get(move.to);
  const captured = taken && taken.color !== piece.color ? VALUE[taken.role] : 0;
  const after = pos.clone();
  after.play(move);
  const first = taker(after, move.to);
  if (!first) return 0;
  if (ORDER[first.role] >= VALUE[piece.role] && exchange(take(after, first.from, first.role, move.to), move.to) > 0) return 0;
  return exchange(after, move.to) - captured;
}

/**
 * How the offer of `uci` is accepted: the capture of the piece that has just moved, by the
 * cheapest piece that legally can, in SAN. Null when the move is not legal or nothing may take.
 */
export function acceptance(fen: string, uci: string): string | null {
  const pos = positionOf(fen);
  const move = pos && moveOf(pos, uci);
  if (!pos || !move) return null;
  pos.play(move);
  const first = taker(pos, move.to);
  if (!first) return null;
  const promotes = first.role === 'pawn' && (move.to >> 3 === 0 || move.to >> 3 === 7);
  return makeSan(pos, { from: first.from, to: move.to, ...(promotes ? { promotion: 'queen' as const } : {}) });
}

/** True when `uci` takes back, on the same square, the piece that has just taken there. */
export function recaptures(previousFen: string, previousUci: string, uci: string): boolean {
  const before = positionOf(previousFen);
  const previous = before && moveOf(before, previousUci);
  const move = parseUci(uci);
  if (!before || !previous || !move || !('from' in move)) return false;
  const mover = before.board.get(previous.from);
  const taken = before.board.get(previous.to);
  const wasCapture = (taken !== undefined && taken.color !== mover?.color) || (mover?.role === 'pawn' && previous.to === before.epSquare);
  return wasCapture && move.to === previous.to;
}

/**
 * True when `uci` simply takes something and comes out ahead once every
 * exchange on that square is played out: a piece left to be taken. Like a
 * recapture, it is a move anyone sees.
 */
export function winsMaterial(fen: string, uci: string): boolean {
  const pos = positionOf(fen);
  const move = pos && moveOf(pos, uci);
  if (!pos || !move) return false;
  const mover = pos.board.get(move.from);
  const taken = pos.board.get(move.to);
  if (!mover || !taken || taken.color === mover.color) return false;
  const after = pos.clone();
  after.play(move);
  return VALUE[taken.role] - exchange(after, move.to) >= 1;
}

/**
 * True when `uci` only takes a piece away from a cheaper one that attacks
 * it: a bishop a pawn has just hit, a rook under a knight. The move takes
 * nothing; that the piece had to go is plain to see.
 */
export function escapes(fen: string, uci: string): boolean {
  const pos = positionOf(fen);
  const move = pos && moveOf(pos, uci);
  if (!pos || !move) return false;
  const mover = pos.board.get(move.from);
  if (!mover || mover.role === 'pawn' || mover.role === 'king') return false;
  if (pos.board.get(move.to) !== undefined) return false;
  for (const from of pos.kingAttackers(move.from, opposite(pos.turn), pos.board.occupied)) {
    if (ORDER[pos.board.getRole(from)!] < VALUE[mover.role]) return true;
  }
  return false;
}

/** A move that needs no finding: it takes back, takes what was left to be taken, or steps away from a cheaper attacker. */
const obvious = (move: Pick<Played, 'fen' | 'played' | 'previous'>): boolean =>
  (move.previous !== undefined && recaptures(move.previous.fen, move.previous.played, move.played)) || winsMaterial(move.fen, move.played) || escapes(move.fen, move.played);

/** How many legal moves there are in a position. */
export function choices(fen: string): number {
  const pos = positionOf(fen);
  if (!pos) return 0;
  let count = 0;
  for (const [, dests] of pos.allDests()) count += dests.size();
  return count;
}

/** The engine's move (`e1g1`) as the game writes it (`e1h1`). */
function written(fen: string, uci: string): string | null {
  const pos = positionOf(fen);
  const move = pos && moveOf(pos, uci);
  return move ? makeUci(move) : null;
}

export interface Played {
  readonly fen: string;
  readonly turn: Color;
  /** The move played, as chessops writes it. */
  readonly played: string;
  /** What the engine found before the move: with its second choice, when three lines were asked for. */
  readonly before: Found;
  /** The evaluation after the move, for White. */
  readonly after: Eval;
  /** The position and the move just before, to know a recapture. */
  readonly previous?: { readonly fen: string; readonly played: string } | undefined;
}

/** The winning chances of the mover, from 0 to 100. */
export const chances = (value: Eval, mover: Color): number => winPercent(povOf(value, mover));

/** True when the move played is the engine's first choice. */
export const isFirst = (move: Pick<Played, 'fen' | 'played' | 'before'>): boolean => written(move.fen, move.before.best) === move.played;

/** The label a move has earned, or null. A move the rules of Lichess judge never gets here. */
export function positive(move: Played): Positive | null {
  if (choices(move.fen) <= 1) return null;
  const isBest = isFirst(move);
  const top = chances(move.before.eval, move.turn);
  const mine = chances(move.after, move.turn);
  const second = move.before.others?.[0] ? chances(move.before.others[0].eval, move.turn) : null;

  if (second !== null && (isBest || top - mine <= BRILLIANT_WITHIN) && mine >= BRILLIANT_KEEPS && offered(move.fen, move.played) >= OFFER) {
    const after = povOf(move.after, move.turn);
    const mates = 'mate' in after && after.mate > 0;
    // Giving the piece changed nothing: the game is level after it, and was with the second choice too.
    const deadDraw = Math.abs(mine - 50) <= LEVEL && top - second <= BRILLIANT_WITHIN;
    if ((second < WON_ANYWAY || mates) && !deadDraw) return 'brilliant';
  }
  if (!isBest) return null;
  if (second !== null && top - second >= GREAT_GAP && !obvious(move)) return 'great';
  return 'best';
}

/** What tells one position from another, whatever the move number: pieces, turn, castling rights, en passant. */
export const sameKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/**
 * True when three lines are worth asking for before this move: it could be
 * Geniale (it offers a piece and is the first choice or near it) or, for
 * the moves of `side`, Grande mossa (the first choice, with a choice to
 * make). `lost` is the share of winning chances the first pass saw go, or
 * null when it could not be measured.
 */
export function worthThreeLines(move: Pick<Played, 'fen' | 'played' | 'turn' | 'previous'>, first: string, lost: number | null, side: Color | null): boolean {
  if (choices(move.fen) <= 1) return false;
  const isBest = written(move.fen, first) === move.played;
  // Twice the distance Geniale allows (2 points are 0.04 of the chances): the deeper look may bring it nearer.
  if ((isBest || (lost !== null && lost <= (2 * BRILLIANT_WITHIN) / 50)) && offered(move.fen, move.played) >= OFFER) return true;
  if (!isBest || (side !== null && move.turn !== side)) return false;
  return !obvious(move);
}

/**
 * Another move than the one given as best, in «Trova la mossa» and in my
 * errors: it is as good when the engine puts it within the same 2 points
 * that Geniale allows. `best` and `mine` are the evaluations, for White, of
 * the position before the move and of the one after it.
 */
export const asGood = (best: Eval, mine: Eval, mover: Color): boolean => chances(best, mover) - chances(mine, mover) <= BRILLIANT_WITHIN;
