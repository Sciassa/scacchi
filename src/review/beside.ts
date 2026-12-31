/*
 * What stands beside the board on a move that is not an error: lines, never
 * the summary of the game. Which lines depends on what is said of the move:
 *
 * - Geniale: the offer accepted (the piece that moved is taken, and what the
 *   engine plays then), with the pieces given and taken counted on the board;
 * - Grande mossa: how it goes on, and the engine's second choice, the one
 *   the sentence of the move compares it with;
 * - Ottima, Buona: the first choice that was there, and how the game goes on;
 * - everything else (La migliore, Da manuale, the only move, a move nobody
 *   has judged yet): how it goes on.
 *
 * Every line is the engine's, or the analysis', asked one position at a time
 * and by nodes like everything else. Nothing here says why: a line is shown,
 * and what is said of it is a count of pieces anybody can redo.
 */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';

import { acceptance } from '../engine/labels';
import type { Color, Praise } from './game';
import { piecesInWords, swingAlong } from './material';
import type { Verdict } from './reading';

export type AsideId = 'accepted' | 'first' | 'second' | 'after';

/** The move looked at: the positions around it, in FEN, and the move in SAN and in UCI. */
export interface Looked {
  readonly ply: number;
  readonly fenBefore: string;
  readonly fen: string;
  readonly san: string;
  readonly uci: string;
}

/** A line to ask the engine for. */
export interface Ask {
  readonly id: AsideId;
  /** The position the engine is asked about. */
  readonly ask: string;
  /** Where the line shown starts, the ply of its first move, and the moves already known that open it. */
  readonly fen: string;
  readonly ply: number;
  readonly lead: readonly string[];
}

/** A line to show: a name, whose it is, and its moves in SAN from `fen`. */
export interface Aside {
  readonly id: AsideId;
  readonly name: string;
  readonly by: string;
  readonly fen: string;
  readonly ply: number;
  readonly sans: readonly string[];
  /** One thing counted on the board along the line. */
  readonly note?: string;
}

/** How many moves of a line are shown. */
export const ASIDE_MOVES = 6;

/** The position after a move in SAN; null when the move cannot be played there. */
export function positionAfter(fen: string, san: string): string | null {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const made = Chess.fromSetup(setup.value);
  if (made.isErr) return null;
  const move = parseSan(made.value, san);
  if (!move) return null;
  made.value.play(move);
  return makeFen(made.value.toSetup());
}

/** A better move is already known from the analysis: its line needs no engine. */
export interface Known {
  readonly line: readonly string[];
  readonly by: string;
}

/**
 * What to ask for a move that is not an error, in the order in which it is
 * shown. A mate asks nothing: the game ends there. `better` is the better
 * move the analysis already gives, when it gives one.
 */
export function asksFor(verdict: Verdict | null, move: Looked, praise: Praise | null = null, better: Known | null = null): Ask[] {
  if (verdict === 'mate' || verdict === 'blunder' || verdict === 'mistake' || verdict === 'inacc') return [];
  const after: Ask = { id: 'after', ask: move.fen, fen: move.fen, ply: move.ply + 1, lead: [] };
  if (verdict === 'brilliant') {
    const taken = acceptance(move.fenBefore, move.uci);
    const then = taken ? positionAfter(move.fen, taken) : null;
    return taken && then ? [{ id: 'accepted', ask: then, fen: move.fen, ply: move.ply + 1, lead: [taken] }, after] : [after];
  }
  if (verdict === 'great') {
    const then = praise?.second ? positionAfter(move.fenBefore, praise.second) : null;
    return praise?.second && then ? [after, { id: 'second', ask: then, fen: move.fenBefore, ply: move.ply, lead: [praise.second] }] : [after];
  }
  if ((verdict === 'excellent' || verdict === 'good') && !better) return [{ id: 'first', ask: move.fenBefore, fen: move.fenBefore, ply: move.ply, lead: [] }, after];
  return [after];
}

const NAMES: Readonly<Record<AsideId, readonly [mine: string, theirs: string]>> = {
  accepted: ['Se accetta l’offerta', 'Se accetti l’offerta'],
  first: ['La prima scelta', 'La prima scelta'],
  second: ['La seconda scelta', 'La seconda scelta'],
  after: ['Come continua', 'Come continua'],
};
export const nameOf = (id: AsideId, mine: boolean): string => NAMES[id][mine ? 0 : 1];

/**
 * What the offer costs and brings along the line in which it is taken, for
 * who made it: the pieces counted before the move and where the line comes
 * to rest. Nothing when the count cannot be made, or changes nothing.
 */
export function offerInWords(move: Looked, line: readonly string[], mover: Color, mine: boolean): string {
  const mate = line.at(-1)?.endsWith('#') ?? false;
  const swing = swingAlong(move.fenBefore, [move.san, ...line], mover);
  const gave = swing ? piecesInWords(swing.lost) : '';
  const took = swing ? piecesInWords(swing.won) : '';
  const parts: string[] = [];
  if (gave && took) parts.push(mine ? `Dai ${gave} e prendi ${took}` : `Dà ${gave} e prende ${took}`);
  else if (gave) parts.push(mine ? `Dai ${gave}` : `Dà ${gave}`);
  if (mate) parts.push(parts.length > 0 ? 'poi è scacco matto' : 'Finisce con lo scacco matto');
  return parts.length > 0 ? `${parts.join(', ')}.` : '';
}

/**
 * The line to show for what was asked, from the engine's answer (`found`:
 * its line in SAN from the position asked about). Null when there is nothing
 * to show: no answer, or a first choice that is the move played.
 */
export function asideOf(ask: Ask, found: readonly string[], move: Looked, mover: Color, mine: boolean): Aside | null {
  const sans = [...ask.lead, ...found].slice(0, ASIDE_MOVES);
  if (sans.length === 0) return null;
  // Asked again here, the engine puts the move played first: there is no other first choice to show.
  if (ask.id === 'first' && sans[0] === move.san) return null;
  const note = ask.id === 'accepted' ? offerInWords(move, [...ask.lead, ...found], mover, mine) : '';
  return { id: ask.id, name: nameOf(ask.id, mine), by: 'Stockfish', fen: ask.fen, ply: ask.ply, sans, ...(note ? { note } : {}) };
}

/** The better move the analysis already gave, as a line to show. */
export const knownFirst = (better: Known, move: Looked, mine: boolean): Aside => ({ id: 'first', name: nameOf('first', mine), by: better.by, fen: move.fenBefore, ply: move.ply, sans: better.line.slice(0, ASIDE_MOVES) });

/**
 * The lines in the order asked, without one that only repeats another: when
 * the engine's own answer is to take the piece offered, «Come continua» is
 * the offer accepted, and it is shown once.
 */
export function arrange(asides: readonly Aside[]): Aside[] {
  const accepted = asides.find((aside) => aside.id === 'accepted');
  return asides.filter((aside) => !(aside.id === 'after' && accepted && aside.sans[0] === accepted.sans[0]));
}
