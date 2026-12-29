/**
 * What a move costs or wins in material, counted on the board along a line
 * of the engine. Only the rules of the game are used: the line is played
 * out as far as its last position in which nothing is left to be taken with
 * profit (every exchange on every square played out: `exchange`), and the
 * pieces there are counted against the pieces before the move.
 *
 * Better nothing than a wrong explanation: no answer when the line never
 * comes to rest, when a pawn promotes on the way, or when the count is not
 * a plain one.
 */
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { Role } from 'chessops/types';

import { exchange } from '../engine/labels';
import { WORTH } from '../play/material';

import type { Color } from './game';

/** The same values the game shows beside the pieces taken (`play/material.ts`). */
export const VALUE: Readonly<Record<Role, number>> = WORTH;
const ROLES: readonly Exclude<Role, 'king'>[] = ['queen', 'rook', 'bishop', 'knight', 'pawn'];

type Count = Record<Exclude<Role, 'king'>, number>;
const countOf = (pos: Chess, color: Color): Count => {
  const count: Count = { queen: 0, rook: 0, bishop: 0, knight: 0, pawn: 0 };
  for (const role of ROLES) count[role] = pos.board[role].intersect(pos.board[color]).size();
  return count;
};

/** The points of material of `color` on the board: 1, 3, 3, 5, 9. */
export const pointsOf = (pos: Chess, color: Color): number => ROLES.reduce((sum, role) => sum + VALUE[role] * pos.board[role].intersect(pos.board[color]).size(), 0);

/** True when the side to move can take something and come out ahead. */
export function pending(pos: Chess): boolean {
  const theirs = pos.board[pos.turn === 'white' ? 'black' : 'white'];
  for (const square of theirs) if (exchange(pos, square) > 0) return true;
  return false;
}

export interface Swing {
  /** What `me` has less than before, and what the other side has less, heaviest first. */
  readonly lost: readonly Role[];
  readonly won: readonly Role[];
  /** Points: what was won less what was lost. */
  readonly net: number;
}

/**
 * What changes in material for `me` from the position `fen` to the last
 * quiet position along `sans` (a line in SAN from that position). Null when
 * the line cannot be played, never comes to rest, or a pawn promotes.
 */
export function swingAlong(fen: string, sans: readonly string[], me: Color): Swing | null {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const made = Chess.fromSetup(setup.value);
  if (made.isErr) return null;
  const pos = made.value;
  const before = { mine: countOf(pos, me), theirs: countOf(pos, me === 'white' ? 'black' : 'white') };
  let rest: { mine: Count; theirs: Count } | null = null;
  for (const san of sans) {
    const move = parseSan(pos, san);
    if (!move) break;
    if ('promotion' in move && move.promotion) return null;
    pos.play(move);
    if (!pending(pos)) rest = { mine: countOf(pos, me), theirs: countOf(pos, me === 'white' ? 'black' : 'white') };
  }
  if (!rest) return null;
  const gone = (was: Count, is: Count): Role[] => ROLES.flatMap((role) => Array.from({ length: Math.max(0, was[role] - is[role]) }, () => role));
  const lost = gone(before.mine, rest.mine);
  const won = gone(before.theirs, rest.theirs);
  const worth = (roles: readonly Role[]): number => roles.reduce((sum, role) => sum + VALUE[role], 0);
  return { lost, won, net: worth(won) - worth(lost) };
}

const ONE: Readonly<Record<Role, string>> = { queen: 'la donna', rook: 'una torre', bishop: 'un alfiere', knight: 'un cavallo', pawn: 'un pedone', king: '' };
const MANY: Readonly<Record<Role, string>> = { queen: 'donne', rook: 'torri', bishop: 'alfieri', knight: 'cavalli', pawn: 'pedoni', king: '' };
const NUMBERS = ['', '', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto'];

/** "una torre", "un cavallo e un pedone", "due pedoni": pieces, heaviest first. Empty for none, or for more than three kinds of things to say. */
export function piecesInWords(roles: readonly Role[]): string {
  const parts: string[] = [];
  for (const role of ROLES) {
    const count = roles.filter((other) => other === role).length;
    if (count === 1) parts.push(ONE[role]);
    else if (count > 1) parts.push(`${NUMBERS[count] ?? count} ${MANY[role]}`);
  }
  if (parts.length === 0 || parts.length > 2) return '';
  return parts.join(' e ');
}

/** "un cavallo per un pedone": what went, and what came for it. */
const trade = (gone: readonly Role[], got: readonly Role[]): string => {
  const first = piecesInWords(gone);
  if (!first) return '';
  if (got.length === 0) return first;
  const second = piecesInWords(got);
  return second ? `${first} per ${second}` : '';
};

/**
 * The one consequence that can be said of an error, for who made it.
 *
 * - `loses`: the move played, followed by the engine's answer (`reply`, the
 *   line from the position after the move), leaves the mover at least a
 *   point of material down on before the move, and at least a point worse
 *   than the better move would have.
 * - `gains`: otherwise, when the line of the better move (`best`, from the
 *   position before the move) wins at least a point, and at least a point
 *   more than the move played.
 *
 * Both lines must come to rest, or nothing is said; and nothing is said
 * when the move before was a capture (`afterCapture`): taking back is not
 * winning, and not taking back is not what the count would call it.
 */
export function consequenceOf(fen: string, played: string, reply: readonly string[], best: readonly string[], mover: Color, afterCapture = false): { loses?: string; gains?: string } {
  // In the middle of an exchange the count before the move is not a count to compare with.
  if (afterCapture) return {};
  const mine = swingAlong(fen, [played, ...reply], mover);
  const better = swingAlong(fen, best, mover);
  if (!mine || !better) return {};
  if (mine.net <= -1 && mine.net <= better.net - 1) {
    const text = trade(mine.lost, mine.won);
    if (text) return { loses: text };
  }
  if (better.net >= 1 && better.net >= mine.net + 1) {
    const text = trade(better.won, better.lost);
    if (text) return { gains: text };
  }
  return {};
}
