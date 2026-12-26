/**
 * The game on the board in Gioca. For now it is always the demo game: the
 * recorded example, taken up at move nine, against an opponent that answers
 * by itself. The real games of Lichess will fill the same `Game` in phase 1,
 * and the screen will not notice the difference.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import type { Color, NormalMove, Role, Square } from 'chessops/types';
import { opposite } from 'chessops/util';

import type { MoveKind } from '../board/kinds';
import { DEMO_GAME } from '../demo/game';
import { notify } from '../ui/notice.svelte';
import { createClock, flagged, pressClock, startClock, stopClock, timeLeft, type Clock } from './clock';
import { demoReply } from './demoOpponent';
import { lostPieces } from './material';
import { DEFAULT_OPPONENT, DEFAULT_TIME_CONTROL, TIME_CONTROLS, type Opponent, type TimeControl } from './options';

export interface Player {
  readonly name: string;
  readonly rating: number;
}

export type EndReason = 'mate' | 'resign' | 'time' | 'stalemate' | 'draw';

export interface Ending {
  /** Null: nobody won. */
  readonly winner: Color | null;
  readonly reason: EndReason;
}

export interface Game {
  /** The side of the person at the screen. */
  readonly me: Color;
  readonly players: Readonly<Record<Color, Player>>;
  readonly control: TimeControl;
  /** Moves so far, in English SAN. */
  readonly sans: readonly string[];
  readonly fen: string;
  readonly turn: Color;
  readonly lastMove: { readonly from: Square; readonly to: Square } | undefined;
  /** Null for correspondence games, which count days and not seconds. */
  readonly clock: Clock | null;
  /** The pieces each side has lost. */
  readonly lost: Readonly<Record<Color, readonly Role[]>>;
  readonly ending: Ending | null;
}

export const play: {
  game: Game | null;
  /** The choices of the screen before the game. They outlive it. */
  control: string;
  opponent: Opponent['id'];
} = $state({ game: null, control: DEFAULT_TIME_CONTROL, opponent: DEFAULT_OPPONENT });

/** How many plies of the recorded game are already on the board when the demo starts. */
const DEMO_START = 16;
const SCRIPT = DEMO_GAME.moves.map((m) => m.san);

let pos = Chess.default();
let replyTimer: ReturnType<typeof setTimeout> | undefined;
let flagTimer: ReturnType<typeof setTimeout> | undefined;
let listener: ((move: NormalMove, kind: MoveKind) => void) | undefined;

/** The screen showing the game asks to be told when the opponent moves, to animate it. */
export function onOpponentMove(fn: (move: NormalMove, kind: MoveKind) => void): () => void {
  listener = fn;
  return () => {
    if (listener === fn) listener = undefined;
  };
}

function clearTimers(): void {
  clearTimeout(replyTimer);
  clearTimeout(flagTimer);
}

function watchFlag(): void {
  clearTimeout(flagTimer);
  const game = play.game;
  if (!game?.clock?.running || game.ending) return;
  const side = game.clock.running;
  flagTimer = setTimeout(() => {
    const current = play.game;
    if (!current?.clock || current.ending) return;
    if (flagged(current.clock, performance.now()) === side) end({ winner: opposite(side), reason: 'time' });
    else watchFlag();
  }, timeLeft(game.clock, side, performance.now()) + 5);
}

function end(ending: Ending): void {
  const game = play.game;
  if (!game || game.ending) return;
  clearTimers();
  play.game = { ...game, ending, clock: game.clock ? stopClock(game.clock, performance.now()) : null };
}

/** Plays a move on the position and brings the game up to date. Returns how the move ended. */
function apply(move: NormalMove): MoveKind {
  const game = play.game!;
  const now = performance.now();
  const san = makeSanAndPlay(pos, move);
  const mate = pos.isCheckmate();
  play.game = {
    ...game,
    sans: [...game.sans, san],
    fen: makeFen(pos.toSetup()),
    turn: pos.turn,
    lastMove: { from: move.from, to: move.to },
    clock: game.clock ? pressClock(game.clock, now) : null,
    lost: { white: lostPieces(pos.board, 'white'), black: lostPieces(pos.board, 'black') },
  };
  if (mate) end({ winner: opposite(pos.turn), reason: 'mate' });
  else if (pos.isStalemate()) end({ winner: null, reason: 'stalemate' });
  else if (pos.isInsufficientMaterial()) end({ winner: null, reason: 'draw' });
  else watchFlag();
  return mate ? 'mate' : 'good';
}

function scheduleReply(): void {
  clearTimeout(replyTimer);
  replyTimer = setTimeout(
    () => {
      const game = play.game;
      if (!game || game.ending || game.turn === game.me) return;
      const move = demoReply(pos, game.sans, SCRIPT);
      if (!move) return;
      const kind = apply(move);
      listener?.(move, kind);
    },
    900 + Math.random() * 900,
  );
}

/** Starts the example game with the chosen time. No account, no network. */
export function startDemoGame(): void {
  clearTimers();
  const control = TIME_CONTROLS.find((c) => c.id === play.control) ?? TIME_CONTROLS[1]!;
  pos = Chess.default();
  const sans: string[] = [];
  let last: NormalMove | undefined;
  for (const san of SCRIPT.slice(0, DEMO_START)) {
    last = parseSan(pos, san) as NormalMove;
    sans.push(makeSanAndPlay(pos, last));
  }

  let clock: Clock | null = null;
  if (control.minutes !== undefined) {
    const initial = control.minutes * 60_000;
    const part = (share: number): number => Math.round((initial * share) / 1000) * 1000;
    // Eight moves have been played: the clocks are no longer full.
    clock = startClock(
      createClock(initial, (control.increment ?? 0) * 1000, { white: part(0.823), black: part(0.686) }),
      pos.turn,
      performance.now(),
    );
  }

  play.game = {
    me: 'white',
    players: { white: { name: 'tu', rating: 1512 }, black: { name: 'avversario', rating: 1540 } },
    control,
    sans,
    fen: makeFen(pos.toSetup()),
    turn: pos.turn,
    lastMove: last && { from: last.from, to: last.to },
    clock,
    lost: { white: lostPieces(pos.board, 'white'), black: lostPieces(pos.board, 'black') },
    ending: null,
  };
  watchFlag();
}

/** The player's move. Returns how it ended, or null when it cannot be played. */
export function playMine(move: NormalMove): MoveKind | null {
  const game = play.game;
  if (!game || game.ending || game.turn !== game.me || !pos.isLegal(move)) return null;
  const kind = apply(move);
  if (!play.game?.ending) scheduleReply();
  return kind;
}

export function resign(): void {
  const game = play.game;
  if (game && !game.ending) end({ winner: opposite(game.me), reason: 'resign' });
}

/** The demo opponent never agrees to a draw: it says so, and the game goes on. */
export function offerDraw(): void {
  if (play.game && !play.game.ending) notify('L’avversario della demo rifiuta la patta: la partita continua.');
}

/** Back to the choice of time and opponent. */
export function leaveGame(): void {
  clearTimers();
  play.game = null;
}
