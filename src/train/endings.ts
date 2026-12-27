/**
 * Perfect endings: what the tablebase of Lichess says, read. Up to seven
 * pieces it knows the result of every position and of every move.
 *
 * The one thing to get right: the `category` of a position is for who is to
 * move there. The category of a MOVE describes the position after it, so it
 * is seen by the opponent: it has to be turned round. A move marked `loss`
 * wins for who plays it. Checked in `endings.test.ts`.
 */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { Color, NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';

import type { StoredGame } from '../review/game';

/** What a position or a move comes to, for one side. */
export type Result =
  | 'win'
  | 'loss'
  | 'draw'
  /** Won on the board, drawn by the fifty-move rule. */
  | 'draw-won'
  /** Lost on the board, saved by the fifty-move rule. */
  | 'draw-lost'
  /** The tablebase cannot tell. */
  | 'unknown';

export const MAX_PIECES = 7;

const RESULT: Readonly<Record<string, Result>> = {
  win: 'win',
  'syzygy-win': 'win',
  'maybe-win': 'win',
  'cursed-win': 'draw-won',
  draw: 'draw',
  'blessed-loss': 'draw-lost',
  'maybe-loss': 'loss',
  'syzygy-loss': 'loss',
  loss: 'loss',
};
const TURNED: Readonly<Record<Result, Result>> = { win: 'loss', loss: 'win', draw: 'draw', 'draw-won': 'draw-lost', 'draw-lost': 'draw-won', unknown: 'unknown' };

/** A category of the tablebase, for who is to move in the position it describes. */
export const resultOf = (category: unknown): Result => (typeof category === 'string' ? (RESULT[category] ?? 'unknown') : 'unknown');
/** The same result, seen from the other side of the board. */
export const turned = (result: Result): Result => TURNED[result];

export interface TableMove {
  readonly uci: string;
  readonly san: string;
  readonly move: NormalMove;
  /** What the move comes to FOR WHO PLAYS IT: the category of Lichess, turned round. */
  readonly result: Result;
  /** Moves to mate after it, when the tablebase counts them. */
  readonly dtm: number | null;
  readonly checkmate: boolean;
}

export interface Table {
  /** For who is to move. */
  readonly result: Result;
  /** Moves to mate, for who is to move: positive if they mate. Null when not counted. */
  readonly dtm: number | null;
  readonly checkmate: boolean;
  readonly stalemate: boolean;
  /** In the order of the tablebase: the best first. */
  readonly moves: readonly TableMove[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Reads an answer of `tablebase.lichess.org/standard`. Null if it is not one. */
export function readTable(raw: unknown): Table | null {
  if (!isObject(raw) || typeof raw.category !== 'string' || !Array.isArray(raw.moves)) return null;
  const moves: TableMove[] = [];
  for (const entry of raw.moves) {
    if (!isObject(entry) || typeof entry.uci !== 'string' || typeof entry.san !== 'string') continue;
    const move = parseUci(entry.uci);
    if (!move || !('from' in move)) continue;
    moves.push({ uci: entry.uci, san: entry.san, move, result: turned(resultOf(entry.category)), dtm: typeof entry.dtm === 'number' ? entry.dtm : null, checkmate: entry.checkmate === true });
  }
  return { result: resultOf(raw.category), dtm: typeof raw.dtm === 'number' ? raw.dtm : null, checkmate: raw.checkmate === true, stalemate: raw.stalemate === true, moves };
}

/** The answer of the tablebase to play against: the first of its list, the best defence. */
export const bestReply = (table: Table): TableMove | null => table.moves[0] ?? null;

/** Each square a piece can go to, with what the move comes to. A promotion shows the best of its pieces. */
export function resultsFrom(table: Table, from: number): Map<number, Result> {
  const found = new Map<number, Result>();
  // The list is ordered best first: the first move to reach a square is the best that reaches it.
  for (const entry of table.moves) if (entry.move.from === from && !found.has(entry.move.to)) found.set(entry.move.to, entry.result);
  return found;
}

/** The entry of the tablebase for a move made on the board. */
export const entryFor = (table: Table, move: NormalMove): TableMove | null =>
  table.moves.find((entry) => entry.move.from === move.from && entry.move.to === move.to && (entry.move.promotion ?? null) === (move.promotion ?? null)) ?? null;

export const RESULT_NAME: Readonly<Record<Result, string>> = {
  win: 'vince',
  loss: 'perde',
  draw: 'patta',
  'draw-won': 'patta per le cinquanta mosse',
  'draw-lost': 'patta per le cinquanta mosse',
  unknown: 'non si sa',
};
/** The sign a square carries besides its colour. */
export const RESULT_SIGN: Readonly<Record<Result, string>> = { win: '+', loss: '−', draw: '=', 'draw-won': '=', 'draw-lost': '=', unknown: '' };
/** Three colours are enough: the two draws by the fifty-move rule read as draws. */
export const resultTone = (result: Result): 'win' | 'draw' | 'loss' | 'unknown' => (result === 'draw-won' || result === 'draw-lost' ? 'draw' : result);

/** "Il Bianco vince", "È patta": what the tablebase says of a position, in words. */
export function saysOf(table: Table, turn: Color): string {
  const side = turn === 'white' ? 'al Bianco' : 'al Nero';
  if (table.checkmate) return `Scacco matto: ${turn === 'white' ? 'vince il Nero' : 'vince il Bianco'}.`;
  if (table.stalemate) return 'Stallo: è patta.';
  // The tablebase counts half-moves to mate.
  const mate = table.dtm ? `: matto in ${Math.ceil(Math.abs(table.dtm) / 2)}` : '';
  switch (table.result) {
    case 'win':
      return `Tocca ${side}, e vince${mate}.`;
    case 'loss':
      return `Tocca ${side}, e perde${mate}.`;
    case 'draw':
      return `Tocca ${side}: è patta.`;
    case 'draw-won':
      return `Tocca ${side}: vincerebbe, ma è patta per la regola delle cinquanta mosse.`;
    case 'draw-lost':
      return `Tocca ${side}: perderebbe, ma si salva per la regola delle cinquanta mosse.`;
    default:
      return 'La tablebase non sa dire come finisce.';
  }
}

export interface Ending {
  readonly id: string;
  readonly name: string;
  readonly fen: string;
  /** The side the player takes. */
  readonly me: Color;
  /** A line under the name: what it is, never how to play it. */
  readonly about: string;
  /** Set for endings that came from a game. */
  readonly gameId?: string;
  readonly ply?: number;
}

/** Famous positions. The names are those of the books; the result comes from the tablebase, not from here. */
export const FAMOUS: readonly Ending[] = [
  { id: 'opposizione', name: 'L’opposizione', fen: '8/8/8/3k4/8/8/3PK3/8 w - - 0 1', me: 'white', about: 'Re e pedone contro re.' },
  { id: 'quadrato', name: 'La regola del quadrato', fen: '8/8/8/8/P4k2/8/8/K7 w - - 0 1', me: 'white', about: 'Un pedone che corre, un re che lo insegue.' },
  { id: 'lucena', name: 'Lucena', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', me: 'white', about: 'Torre e pedone in settima contro torre.' },
  { id: 'philidor', name: 'Philidor', fen: '3k4/R7/8/3PK3/8/8/8/1r6 b - - 0 1', me: 'black', about: 'Torre contro torre e pedone: tocca a chi difende.' },
  { id: 'donna-pedone', name: 'Donna contro pedone', fen: 'K7/1Q6/8/8/8/8/4pk2/8 w - - 0 1', me: 'white', about: 'Un pedone in settima, il re lontano.' },
];

const pieces = (fen: string): number => fen.split(' ')[0]!.replace(/[^a-zA-Z]/g, '').length;
/** How many moves must still follow for an ending to be worth playing again. */
const WORTH = 6;

/** The first position of a game with seven pieces or fewer, if it came with moves still to play and with my move. */
export function endingOf(game: StoredGame): Ending | null {
  const pos = Chess.default();
  for (let ply = 0; ply < game.sans.length; ply++) {
    const move = parseSan(pos, game.sans[ply]!);
    if (!move) return null;
    pos.play(move);
    const fen = makeFen(pos.toSetup());
    if (pieces(fen) > MAX_PIECES) continue;
    // From here on every position has seven or fewer: take the first where I am to move.
    if (pos.turn !== game.me) continue;
    if (game.sans.length - ply - 1 < WORTH) return null;
    const opponent = game[game.me === 'white' ? 'black' : 'white'].name;
    return { id: `g-${game.id}`, name: `Contro ${opponent}`, fen, me: game.me, about: `Dalla tua partita, alla mossa ${Math.floor((ply + 1) / 2) + 1}.`, gameId: game.id, ply: ply + 1 };
  }
  return null;
}

/** The endings of my games, newest first, one per game. */
export const endingsOf = (games: readonly StoredGame[]): Ending[] =>
  [...games]
    .sort((a, b) => b.at - a.at)
    .map(endingOf)
    .filter((ending): ending is Ending => ending !== null);

/** True if the position can be asked to the tablebase: legal, and small enough. */
export function askable(fen: string): boolean {
  const setup = parseFen(fen);
  return setup.isOk && Chess.fromSetup(setup.value).isOk && pieces(fen) <= MAX_PIECES;
}

const KEEPS: Readonly<Record<'win' | 'draw' | 'loss' | 'unknown', string>> = { win: 'tiene la vittoria', draw: 'tiene la patta', loss: 'non cambia: la posizione resta persa', unknown: '' };
const WAS: Readonly<Record<'win' | 'draw' | 'loss' | 'unknown', string>> = { win: 'la vittoria', draw: 'la patta', loss: 'la sconfitta', unknown: '' };
const BECOMES: Readonly<Record<'win' | 'draw' | 'loss' | 'unknown', string>> = { win: 'vittoria', draw: 'patta', loss: 'sconfitta', unknown: '' };

/**
 * What a move did, by comparing two answers of the tablebase: the result of
 * the position before it and the result of the move, both for who moved.
 * `san` is already written as it is shown.
 */
export function moveSays(before: Result, move: Result, san: string): string {
  const from = resultTone(before);
  const to = resultTone(move);
  if (from === 'unknown' || to === 'unknown') return `${san}: la tablebase non sa dire come finisce.`;
  const fifty = move === 'draw-won' || move === 'draw-lost' ? ' (per la regola delle cinquanta mosse)' : '';
  if (from === to) return `${san} ${KEEPS[to]}${fifty}.`;
  return `Con ${san} ${WAS[from]} diventa ${BECOMES[to]}${fifty}.`;
}
