/**
 * A game to try an opening in: it starts from the end of its line, against
 * Stockfish playing far below its strength, in this browser. No clock, no
 * score, nothing kept: it is not a game of Lichess and never reaches the
 * archive. It can be left at any moment.
 *
 * It is the engine, so it is under `assistance` like every other use of it:
 * asked before the engine is opened and before every move, and the engine is
 * one of the pool's, closed with all the others the moment a real game
 * starts. The strength is asked for by nodes and by Stockfish's own «Skill
 * Level», never by time.
 */
import { mapOf } from './plain';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';

import { openEngine } from '../engine/pool';
import type { Evaluator } from '../engine/run';
import { allowed } from '../play/assistance.svelte';
import type { Color } from './lines';
import { positionAt } from './route';

export const LEVELS = [
  { id: 'one', name: 'Principiante', skill: 0, nodes: 1_000 },
  { id: 'two', name: 'Facile', skill: 3, nodes: 5_000 },
  { id: 'three', name: 'Medio', skill: 7, nodes: 20_000 },
] as const;
export type LevelId = (typeof LEVELS)[number]['id'];

/** With this many moves of mine the opening has been tried. */
export const TRIED_ENOUGH = 5;

interface Trial {
  /** Whose side I play, and the line it starts from. */
  readonly color: Color;
  readonly start: readonly string[];
  level: LevelId;
  /** The moves played after the line, in SAN and as the board plays them. */
  sans: string[];
  moves: NormalMove[];
  fen: string;
  /** Stockfish is choosing its move. */
  thinking: boolean;
  /** How the game ended, by the rules; empty while it goes on. */
  over: string;
  /** The engine may not exist now, or did not start: the game waits. */
  closed: boolean;
}

let run = $state<Trial | null>(null);
let engine: Evaluator | null = null;
/** Changes when the game is another: an answer that arrives late belongs to the one before. */
let serial = 0;
/** The positions seen, to know the third time. */
let seen = mapOf<string, number>();

export const trial = {
  get run(): Trial | null {
    return run;
  },
};

const keyOf = (color: Color, start: readonly string[]): string => `${color} ${start.join(' ')}`;
const placeOf = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/** The position of the game now. */
function position(now: Trial): Chess {
  const { pos } = positionAt(now.start);
  for (const move of now.moves) pos.play(move);
  return pos;
}

/** What the rules say when the game is over; empty while it goes on. */
function overAt(pos: Chess, color: Color, times: number): string {
  if (pos.isCheckmate()) return pos.turn === color ? 'Scacco matto: ha vinto Stockfish.' : 'Scacco matto: hai vinto.';
  if (pos.isStalemate()) return 'Stallo: patta.';
  if (pos.isInsufficientMaterial()) return 'Patta: nessuno può più dare matto.';
  if (times >= 3) return 'Patta: tre volte la stessa posizione.';
  if (pos.halfmoves >= 100) return 'Patta: cinquanta mosse senza catture né spinte di pedone.';
  return '';
}

/** Whose move it is: mine, Stockfish's, or nobody's when the game is over. */
export function trialTurn(): 'mine' | 'theirs' | null {
  if (!run || run.over) return null;
  return (run.fen.split(' ')[1] === 'w' ? 'white' : 'black') === run.color ? 'mine' : 'theirs';
}

/** How many moves of mine have been played. */
export const myMoves = (): number => (run ? run.moves.filter((_, i) => ((run!.start.length + i) % 2 === 0 ? 'white' : 'black') === run!.color).length : 0);

function put(now: Trial, move: NormalMove): void {
  const pos = position(now);
  now.sans.push(makeSan(pos, move));
  pos.play(move);
  now.moves.push(move);
  now.fen = makeFen(pos.toSetup());
  const place = placeOf(now.fen);
  const times = (seen.get(place) ?? 0) + 1;
  seen.set(place, times);
  now.over = overAt(pos, now.color, times);
}

function rest(): void {
  engine?.close();
  engine = null;
}

/** Stockfish chooses its move, if it is its turn and an engine may exist. */
async function answer(): Promise<void> {
  const now = run;
  if (!now || now.thinking || trialTurn() !== 'theirs') return;
  if (!allowed('engine')) {
    now.closed = true;
    return;
  }
  const mine = serial;
  now.thinking = true;
  now.closed = false;
  const level = LEVELS.find((entry) => entry.id === now.level) ?? LEVELS[0];
  // The light edition is enough for an opponent that is asked to play badly, and it starts at once.
  engine ??= await openEngine('lite', 'probe');
  if (mine !== serial || !run) return;
  const fen = run.fen;
  engine?.set?.('Skill Level', level.skill);
  const found = engine ? await engine.evaluate(fen, fen.split(' ')[1] === 'b' ? 'black' : 'white', level.nodes, 1) : null;
  if (mine !== serial || !run) return;
  run.thinking = false;
  const move = found ? parseUci(found.best) : undefined;
  if (!found || !move || !('from' in move) || !position(run).isLegal(move)) {
    // Closed under it (a game has started), or it did not start: the game stays where it is.
    rest();
    run.closed = true;
    return;
  }
  put(run, move);
}

/** Starts a game from the end of a line, or finds again the one that was going on. */
export function beginTrial(color: Color, start: readonly string[], level: LevelId): void {
  if (run && keyOf(run.color, run.start) === keyOf(color, start)) {
    // Found again after the screen was taken away: if Stockfish was to move, it is asked again.
    if (!run.thinking) void answer();
    return;
  }
  serial++;
  rest();
  const { pos, fen } = positionAt(start);
  seen = mapOf([[placeOf(fen), 1]]);
  run = { color, start: [...start], level, sans: [], moves: [], fen, thinking: false, over: overAt(pos, color, 1), closed: false };
  void answer();
}

/** The same opening, from its line again. */
export function restartTrial(): void {
  if (!run) return;
  const { color, start, level } = run;
  run = null;
  beginTrial(color, start, level);
}

/** A stronger or weaker opponent, from its next move. */
export function setLevel(level: LevelId): void {
  if (run) run.level = level;
}

/** My move: played if it is my turn and it is legal. */
export function playTrial(move: NormalMove): boolean {
  if (!run || trialTurn() !== 'mine' || !position(run).isLegal(move)) return false;
  put(run, move);
  void answer();
  return true;
}

/** Asked again after the engine was closed: «Riprendi». */
export function resumeTrial(): void {
  void answer();
}

export function leaveTrial(): void {
  serial++;
  rest();
  run = null;
}
