/**
 * The free board: a position and the moves made from it, for both sides, by
 * the rules alone. Nothing here judges a move.
 *
 * A line is a starting position and the moves that follow. Going back and
 * making another move cuts what came after: there is one line, the one on
 * the board.
 */
import { Chess, normalizeMove } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { parsePgn, startingPosition } from 'chessops/pgn';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';

export interface Line {
  /** The position the moves start from, in FEN. */
  readonly start: string;
  /** UCI, as chessops writes them (castling: the king onto its rook). */
  readonly ucis: readonly string[];
}

export interface FreeStep {
  readonly fenBefore: string;
  readonly fen: string;
  readonly move: NormalMove;
  readonly san: string;
}

export const EMPTY: Line = { start: INITIAL_FEN, ucis: [] };

function positionOf(fen: string): Chess | null {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const pos = Chess.fromSetup(setup.value);
  return pos.isErr ? null : pos.value;
}

/** The moves of a line, replayed: it stops at the first one the rules do not allow. */
export function stepsOf(line: Line): FreeStep[] {
  const pos = positionOf(line.start);
  if (!pos) return [];
  const steps: FreeStep[] = [];
  for (const uci of line.ucis) {
    const parsed = parseUci(uci);
    if (!parsed || !('from' in parsed)) break;
    const move = normalizeMove(pos, parsed) as NormalMove;
    if (!pos.isLegal(move)) break;
    const fenBefore = makeFen(pos.toSetup());
    const san = makeSanAndPlay(pos, move);
    steps.push({ fenBefore, fen: makeFen(pos.toSetup()), move, san });
  }
  return steps;
}

/**
 * A move made with `at` moves on the board. The move the line already has
 * there only goes on; any other cuts what followed and takes its place.
 */
export function played(line: Line, at: number, move: NormalMove): { line: Line; at: number } {
  const uci = makeUci(move);
  if (line.ucis[at] === uci) return { line, at: at + 1 };
  return { line: { start: line.start, ucis: [...line.ucis.slice(0, at), uci] }, at: at + 1 };
}

/** What the rules say of a position where the game is over; empty otherwise. */
export function overAt(fen: string): string {
  const pos = positionOf(fen);
  if (!pos) return '';
  if (pos.isCheckmate()) return 'Scacco matto.';
  if (pos.isStalemate()) return 'Stallo: patta.';
  return pos.isInsufficientMaterial() ? 'Patta: nessuno può dare matto.' : '';
}

/* ---------- a position or a game, pasted ---------- */

const ITALIAN: Readonly<Record<string, string>> = { C: 'N', A: 'B', T: 'R', D: 'Q', R: 'K' };
/** A piece letter only Italian uses, where a move begins or a pawn promotes. */
const ITALIAN_MOVE = /(?:^|[\s.…])[CATD][a-h1-8x]|=[CATD]\b/;

/** Italian SAN to the English one of a PGN: «Cf3» is Nf3, «Re2» the king to e2, «e8=D» a queen. */
export function fromItalian(text: string): string {
  return text.replace(/(^|[\s.…])([CATDR])(?=[a-h1-8x])/g, (_, before: string, piece: string) => `${before}${ITALIAN[piece]}`).replace(/=([CATD])\b/g, (_, piece: string) => `=${ITALIAN[piece]}`);
}

export type Read = { readonly line: Line; readonly moves: number } | { readonly error: string };

/**
 * A position (FEN) or a game (PGN, or just its moves, in Italian or English
 * notation) as a line. A game is read as far as its moves are legal, and
 * says where it stopped.
 */
export function read(text: string): Read {
  const clean = text.trim();
  if (!clean) return { error: 'Qui non c’è niente da leggere.' };
  // A FEN: fields divided by spaces, the first with seven slashes.
  if (/^[1-8pnbrqkPNBRQK/]+(\s|$)/.test(clean) && clean.split('/').length === 8) {
    const fen = clean.split(/\s+/).length >= 2 ? clean : `${clean} w - - 0 1`;
    if (!positionOf(fen)) return { error: 'Questa posizione non è possibile secondo le regole.' };
    return { line: { start: makeFen(positionOf(fen)!.toSetup()), ucis: [] }, moves: 0 };
  }
  const game = parsePgn(ITALIAN_MOVE.test(clean) ? fromItalian(clean) : clean)[0];
  if (!game) return { error: 'Non riconosco né una posizione né una partita.' };
  const started = startingPosition(game.headers);
  if (started.isErr) return { error: 'La posizione di partenza di questa partita non è possibile secondo le regole.' };
  const pos = started.value as Chess;
  const start = makeFen(pos.toSetup());
  const ucis: string[] = [];
  let stopped = '';
  for (const node of game.moves.mainline()) {
    const move = parseSan(pos, node.san);
    if (!move || !('from' in move)) {
      stopped = node.san;
      break;
    }
    ucis.push(makeUci(move));
    pos.play(move);
  }
  if (ucis.length === 0) return { error: stopped ? `Non riconosco la prima mossa: «${stopped}».` : 'Non riconosco né una posizione né una partita.' };
  return { line: { start, ucis }, moves: ucis.length };
}

/** The line as a PGN any program reads: English notation, as the format wants. */
export function pgnOf(line: Line): string {
  const steps = stepsOf(line);
  const first = line.start.split(' ');
  let number = Number(first[5]) || 1;
  let white = first[1] !== 'b';
  const words: string[] = [];
  steps.forEach((step, i) => {
    if (white) words.push(`${number}.`);
    else if (i === 0) words.push(`${number}...`);
    words.push(step.san);
    if (!white) number++;
    white = !white;
  });
  const moves = words.join(' ') || '*';
  return line.start === INITIAL_FEN ? moves : `[SetUp "1"]\n[FEN "${line.start}"]\n\n${moves}`;
}

/** The ply of the first move of a line, counted from the start of a game: 0 when White begins move 1. */
export function firstPly(start: string): number {
  const fields = start.split(' ');
  return ((Number(fields[5]) || 1) - 1) * 2 + (fields[1] === 'b' ? 1 : 0);
}

/* ---------- what is kept between two visits ---------- */

export interface Kept {
  readonly line: Line;
  readonly at: number;
  readonly orientation: 'white' | 'black';
  readonly engine: boolean;
}

export const FRESH: Kept = { line: EMPTY, at: 0, orientation: 'white', engine: true };

/** What was saved, if it still makes sense: a line that replays, a place inside it. */
export function sanitize(raw: unknown): Kept {
  if (typeof raw !== 'object' || raw === null) return FRESH;
  const value = raw as Record<string, unknown>;
  const given = value.line as Record<string, unknown> | undefined;
  if (!given || typeof given.start !== 'string' || !Array.isArray(given.ucis) || !positionOf(given.start)) return FRESH;
  const wanted: Line = { start: given.start, ucis: given.ucis.filter((uci): uci is string => typeof uci === 'string') };
  const ucis = wanted.ucis.slice(0, stepsOf(wanted).length);
  const at = typeof value.at === 'number' && Number.isInteger(value.at) ? Math.max(0, Math.min(ucis.length, value.at)) : ucis.length;
  return { line: { start: wanted.start, ucis }, at, orientation: value.orientation === 'black' ? 'black' : 'white', engine: value.engine !== false };
}
