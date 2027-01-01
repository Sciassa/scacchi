/**
 * The game on the board in Gioca, whoever is on the other side. Two drivers
 * fill the same `Game`: the demo (a recorded example against an opponent
 * that answers by itself, no network) and Lichess (`live.svelte.ts`). The
 * screens only know this file, and do not notice the difference.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import type { Color, NormalMove, Role, Square } from 'chessops/types';
import { opposite } from 'chessops/util';

import type { MoveKind } from '../board/kinds';
import { targetsFrom } from '../board/legal';
import { DEMO_GAME } from '../demo/game';
import { clearNotice, notify } from '../ui/notice.svelte';
import { createClock, flagged, pressClock, startClock, stopClock, timeLeft, type Clock } from './clock';
import { demoReply } from './demoOpponent';
import { lostPieces } from './material';
import type { Drawable } from './moves';
import { choicesFor, controlById, DEFAULT_CHOICES, sanitizeChoices, type Choices, type TimeControl } from './options';
import type { Ending } from './outcome';

export type { Ending, EndReason } from './outcome';

export interface Player {
  readonly name: string;
  /** Null for the computer and for who has no rating. */
  readonly rating: number | null;
  readonly provisional?: boolean;
  /** The level of the computer of Lichess, when that is who plays. */
  readonly ai?: number;
}

/** Who has an offer on the table. */
export type Side = 'mine' | 'theirs';

export interface ChatLine {
  readonly from: string;
  readonly text: string;
  /** Written by me, from here. */
  readonly mine?: boolean;
}

/** What Lichess lets a message be long. */
export const CHAT_MAX = 140;

export interface Premove {
  readonly from: Square;
  /** The square clicked: for castling, where the king lands. */
  readonly to: Square;
}

export interface Game {
  /** Different for every game, the demo included: tells a new game from the one before. */
  readonly serial: number;
  /** The id on Lichess. Null for the demo. */
  readonly id: string | null;
  /** The side of the person at the screen. */
  readonly me: Color;
  readonly players: Readonly<Record<Color, Player>>;
  readonly control: TimeControl;
  readonly rated: boolean;
  /** Moves so far, in English SAN. */
  readonly sans: readonly string[];
  readonly fen: string;
  readonly turn: Color;
  readonly lastMove: { readonly from: Square; readonly to: Square } | undefined;
  readonly clock: Clock;
  /** The pieces each side has lost. */
  readonly lost: Readonly<Record<Color, readonly Role[]>>;
  readonly ending: Ending | null;
  readonly draw: Side | null;
  readonly takeback: Side | null;
  /**
   * Before both sides have moved the clocks stand still, and who is to move
   * must do it by this instant (`performance.now()`) or the game is called off.
   */
  readonly firstMoveBy: number | null;
  /** The opponent left: from this instant the win can be claimed. */
  readonly claimAt: number | null;
  /** The rules of chess allow a draw to be claimed now. */
  readonly drawable: Drawable | null;
  readonly chat: readonly ChatLine[];
  /** Chat lines not yet looked at. */
  readonly unread: number;
  /** The connection to Lichess is lost and is being tried again. */
  readonly offline: boolean;
  /** Rating points won or lost, once Lichess has said. */
  readonly ratingDiff: number | null;
  /** The move chosen during the opponent's turn. */
  readonly premove: Premove | null;
  /** Username of the opponent on Lichess, for a rematch. */
  readonly opponentId: string | null;
  /** What Lichess says of the game itself, kept to review it afterwards. Null for the demo. */
  readonly began: number | null;
  readonly speed: string | null;
  /** The status of Lichess, as it wrote it: `started`, `mate`, `resign`… */
  readonly status: string | null;
}

/** What the board must do to follow the game. */
export type BoardEvent =
  /** One more move: play it, with its effect. */
  | { readonly type: 'move'; readonly move: NormalMove; readonly kind: MoveKind }
  /** The position changed in some other way: show it as it is. */
  | { readonly type: 'sync' };

/** What a game can be asked to do. The demo and Lichess both answer to this. */
export interface Driver {
  /** The current position. Treat it as read-only. */
  position(): Chess;
  /** The player's move. Returns how it ended, or null when it cannot be played. */
  move(move: NormalMove): MoveKind | null;
  resign(): void;
  /** Calls the game off before it has really started. */
  abort(): void;
  offerDraw(): void;
  answerDraw(accept: boolean): void;
  proposeTakeback(): void;
  answerTakeback(accept: boolean): void;
  claimVictory(): void;
  /** Claims the draw the rules allow: three times the same position, or fifty moves. */
  claimDraw(): void;
  /**
   * Writes to the opponent. Resolves to nothing when Lichess took the message,
   * to the reason when it did not. Only a game on Lichess has it.
   */
  say?(text: string): Promise<string>;
  /** The game is over and the player goes back to the choices. */
  leave(): void;
}

const STORE = 'scacchi:gioca';

function loadChoices(): Choices {
  try {
    return sanitizeChoices(JSON.parse(localStorage.getItem(STORE) ?? 'null'));
  } catch {
    return { ...DEFAULT_CHOICES };
  }
}

/** The game, and the choices of the screen before it, which outlive it. */
export const play: { game: Game | null } & Choices = $state({ game: null, ...loadChoices() });

/**
 * What is being told to Lichess about the game right now («Propongo la patta…»), empty when
 * nothing is: a button of the game that has been pressed says so until Lichess answers.
 */
export const telling = $state({ text: '' });

/** Remembers the choices for the next visit. */
export function rememberChoices(): void {
  try {
    const { control, opponent, other, rated, level, friend, owner } = play;
    localStorage.setItem(STORE, JSON.stringify({ control, opponent, other, rated, level, friend, owner }));
  } catch {
    // No storage: the choices last as long as the page.
  }
}

/** An account is here: the friend another account named is not shown to it. */
export function ownChoices(account: string): void {
  if (play.owner === account) return;
  Object.assign(play, choicesFor(play, account));
  rememberChoices();
}

let driver: Driver | null = null;
let listener: ((event: BoardEvent) => void) | undefined;

export function setDriver(next: Driver | null): void {
  driver = next;
}

/** The screen showing the game asks to be told what the board must do. */
export function onBoard(fn: (event: BoardEvent) => void): () => void {
  listener = fn;
  return () => {
    if (listener === fn) listener = undefined;
  };
}

export function tellBoard(event: BoardEvent): void {
  listener?.(event);
}

/** A game with nothing on the table: what both drivers start from. */
let serial = 0;

export function freshGame(game: Pick<Game, 'id' | 'me' | 'players' | 'control' | 'rated' | 'clock'> & Partial<Game>): Game {
  return {
    serial: ++serial,
    sans: [],
    fen: makeFen(Chess.default().toSetup()),
    turn: 'white',
    lastMove: undefined,
    lost: { white: [], black: [] },
    ending: null,
    draw: null,
    takeback: null,
    firstMoveBy: null,
    claimAt: null,
    drawable: null,
    chat: [],
    unread: 0,
    offline: false,
    ratingDiff: null,
    premove: null,
    opponentId: null,
    began: null,
    speed: null,
    status: null,
    ...game,
  };
}

/* ---------- what the screen asks ---------- */

/** The player's move. Returns how it ended, or null when it cannot be played. */
export function playMine(move: NormalMove): MoveKind | null {
  return driver?.move(move) ?? null;
}

export const resign = (): void => driver?.resign();
export const abortGame = (): void => driver?.abort();
export const offerDraw = (): void => driver?.offerDraw();
export const answerDraw = (accept: boolean): void => driver?.answerDraw(accept);
export const proposeTakeback = (): void => driver?.proposeTakeback();
export const answerTakeback = (accept: boolean): void => driver?.answerTakeback(accept);
export const claimVictory = (): void => driver?.claimVictory();
export const claimDraw = (): void => driver?.claimDraw();

/** Back to the choice of time and opponent. */
export function leaveGame(): void {
  clearNotice();
  driver?.leave();
  driver = null;
  play.game = null;
}

/** Writes to the opponent; resolves to the reason when the message did not leave. */
export const sayInChat = (text: string): Promise<string> => driver?.say?.(text) ?? Promise.resolve('Qui non c’è nessuno a cui scrivere.');

/** The chat was opened: nothing is unread any more. */
export function readChat(): void {
  if (play.game?.unread) play.game = { ...play.game, unread: 0 };
}

/**
 * A move chosen while the opponent thinks. One at a time; null takes it back.
 * It is only a wish: whether it can be played is decided when the turn comes.
 */
export function setPremove(premove: Premove | null): void {
  const game = play.game;
  if (!game || game.ending || (premove && game.turn === game.me)) return;
  if (game.premove || premove) play.game = { ...game, premove };
}

/**
 * The opponent has moved: the premove is tried, once. It is played only if
 * it is legal now; a pawn reaching the last rank becomes a queen.
 */
export function firePremove(): void {
  const game = play.game;
  const wish = game?.premove;
  if (!game || !wish || !driver) return;
  play.game = { ...game, premove: null };
  if (game.ending || game.turn !== game.me) return;
  const target = targetsFrom(driver.position(), wish.from).find((t) => t.square === wish.to);
  if (!target) return;
  const move: NormalMove = target.promotion ? { ...target.move, promotion: 'queen' } : target.move;
  const kind = driver.move(move);
  if (kind) tellBoard({ type: 'move', move, kind });
}

/* ---------- the demo ---------- */

/** How many plies of the recorded game are already on the board when the demo starts. */
const DEMO_START = 16;
const SCRIPT = DEMO_GAME.moves;

let pos = Chess.default();
let replyTimer: ReturnType<typeof setTimeout> | undefined;
let flagTimer: ReturnType<typeof setTimeout> | undefined;

function clearTimers(): void {
  clearTimeout(replyTimer);
  clearTimeout(flagTimer);
}

function watchFlag(): void {
  clearTimeout(flagTimer);
  const game = play.game;
  if (!game?.clock.running || game.ending) return;
  const side = game.clock.running;
  flagTimer = setTimeout(() => {
    const current = play.game;
    if (!current || current.ending) return;
    if (flagged(current.clock, performance.now()) === side) end({ winner: opposite(side), reason: 'time' });
    else watchFlag();
  }, timeLeft(game.clock, side, performance.now()) + 5);
}

function end(ending: Ending): void {
  const game = play.game;
  if (!game || game.ending) return;
  clearTimers();
  // What was said during the game no longer holds.
  clearNotice();
  play.game = { ...game, ending, premove: null, clock: stopClock(game.clock, performance.now()) };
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
    clock: pressClock(game.clock, now),
    lost: { white: lostPieces(pos.board, 'white'), black: lostPieces(pos.board, 'black') },
  };
  if (mate) end({ winner: opposite(pos.turn), reason: 'mate' });
  else if (pos.isStalemate()) end({ winner: null, reason: 'stalemate' });
  else if (pos.isInsufficientMaterial()) end({ winner: null, reason: 'insufficient' });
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
      tellBoard({ type: 'move', move, kind });
      firePremove();
    },
    900 + Math.random() * 900,
  );
}

const demo: Driver = {
  position: () => pos,
  move(move) {
    const game = play.game;
    if (!game || game.ending || game.turn !== game.me || !pos.isLegal(move)) return null;
    const kind = apply(move);
    if (!play.game?.ending) scheduleReply();
    return kind;
  },
  resign() {
    const game = play.game;
    if (game && !game.ending) end({ winner: opposite(game.me), reason: 'resign' });
  },
  abort() {},
  /** The demo opponent never agrees to a draw: it says so, and the game goes on. */
  offerDraw() {
    if (play.game && !play.game.ending) notify('L’avversario della demo rifiuta la patta: la partita continua.');
  },
  answerDraw() {},
  proposeTakeback() {},
  answerTakeback() {},
  claimVictory() {},
  claimDraw() {},
  leave: clearTimers,
};

/** Starts the example game with the chosen time. No account, no network. */
export function startDemoGame(): void {
  clearTimers();
  driver = demo;
  const control = controlById(play.control);
  pos = Chess.default();
  const sans: string[] = [];
  let last: NormalMove | undefined;
  for (const san of SCRIPT.slice(0, DEMO_START)) {
    last = parseSan(pos, san) as NormalMove;
    sans.push(makeSanAndPlay(pos, last));
  }

  const initial = control.minutes * 60_000;
  const part = (share: number): number => Math.round((initial * share) / 1000) * 1000;
  // Eight moves have been played: the clocks are no longer full.
  const clock = startClock(
    createClock(initial, control.increment * 1000, { white: part(0.823), black: part(0.686) }),
    pos.turn,
    performance.now(),
  );

  play.game = freshGame({
    id: null,
    me: 'white',
    players: { white: { name: 'tu', rating: 1512 }, black: { name: 'avversario', rating: 1540 } },
    control,
    rated: false,
    sans,
    fen: makeFen(pos.toSetup()),
    turn: pos.turn,
    lastMove: last && { from: last.from, to: last.to },
    clock,
    lost: { white: lostPieces(pos.board, 'white'), black: lostPieces(pos.board, 'black') },
  });
  watchFlag();
}
