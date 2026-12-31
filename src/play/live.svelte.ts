/**
 * A game on Lichess. The list of moves the server sends is the truth: at
 * every state the position is rebuilt from it and compared with ours. If
 * they agree the board is left alone; if there is one move more it is
 * played; in every other case the board is put right.
 *
 * Our own move is shown at once and sent; Lichess confirms it afterwards.
 * Nothing here ever plays a move the player did not make.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import type { Color, NormalMove } from 'chessops/types';
import { makeUci } from 'chessops/util';

import type { MoveKind } from '../board/kinds';
import { playSound } from '../board/sound';
import { auth, refreshAccount } from '../lichess/auth.svelte';
import { LichessError, pauseLeft, request } from '../lichess/http.svelte';
import { openStream, type LiveStream } from '../lichess/stream';
import { whyNot } from '../lichess/why';
import { isLow } from '../ui/light';
import { clearNotice, notify } from '../ui/notice.svelte';
import { pressClock, startClock, timeLeft, type Clock } from './clock';
import { lostPieces } from './material';
import { relate, replay, splitMoves, wireUci, type Line } from './moves';
import { controlOf } from './options';
import { endingOf } from './outcome';
import { CHAT_MAX, firePremove, freshGame, play, setDriver, tellBoard, telling, type BoardEvent, type Driver, type Game, type Player, type Side } from './session.svelte';

interface Pending {
  /** As sent to Lichess. */
  readonly wire: string;
  /** As it appears in our line. */
  readonly canon: string;
  /** Its place in the game, counting from 1. */
  readonly ply: number;
  /** The request failed without an answer: Lichess may or may not have it. */
  lost: boolean;
  /** Lichess said no, with this reason. To be believed only after a fresh look at the game. */
  refused: string | null;
}

type Raw = Record<string, unknown>;
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const obj = (value: unknown): Raw => (value && typeof value === 'object' ? (value as Raw) : {});

let id: string | null = null;
let stream: LiveStream | null = null;
let pos = Chess.default();
let line: string[] = [];
let pending: Pending | null = null;
let lowTimer: ReturnType<typeof setTimeout> | undefined;
let warnedLow = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let finished: (() => void) | undefined;
let wakeLock: { release: () => Promise<void> } | null = null;

/** Called when a game of Lichess ends, with nothing: the lobby tidies up. */
export function onGameOver(fn: () => void): void {
  finished = fn;
}

/** The id of the game being played here, if any. */
export const liveGameId = (): string | null => (play.game?.id && !play.game.ending ? play.game.id : null);

function player(raw: Raw, mine: boolean): Player {
  if (typeof raw.aiLevel === 'number') return { name: `Computer, livello ${raw.aiLevel}`, rating: null, ai: raw.aiLevel };
  const name = str(raw.name) || (mine ? (auth.me?.username ?? 'tu') : 'Anonimo');
  return { name, rating: typeof raw.rating === 'number' ? raw.rating : null, provisional: raw.provisional === true };
}

/* ---------- keeping the screen awake, and the tab from closing ---------- */

const beforeUnload = (e: BeforeUnloadEvent): void => {
  if (liveGameId()) e.preventDefault();
};

async function stayAwake(): Promise<void> {
  if (wakeLock || !liveGameId() || document.visibilityState !== 'visible') return;
  try {
    const lock = await (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<typeof wakeLock & EventTarget> } }).wakeLock?.request('screen');
    if (!lock) return;
    wakeLock = lock;
    lock.addEventListener('release', () => {
      if (wakeLock === lock) wakeLock = null;
    });
    if (!liveGameId()) letSleep();
  } catch {
    // Not allowed right now (battery saver, tab in the background): the game goes on.
  }
}

function letSleep(): void {
  void wakeLock?.release().catch(() => {});
  wakeLock = null;
}

function guard(on: boolean): void {
  if (on) {
    addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', stayAwake);
    void stayAwake();
  } else {
    removeEventListener('beforeunload', beforeUnload);
    document.removeEventListener('visibilitychange', stayAwake);
    letSleep();
  }
}

/* ---------- the stream ---------- */

function connect(): void {
  stream?.close();
  const mine = id;
  if (!mine) return;
  const offline = (value: boolean): void => {
    const game = play.game;
    if (id === mine && game?.id === mine && game.offline !== value) play.game = { ...game, offline: value };
  };
  stream = openStream(`/api/board/game/stream/${mine}`, {
    open: () => offline(false),
    message: (value) => {
      if (id === mine) onMessage(obj(value));
    },
    down: () => offline(true),
    // Lichess closes the stream when the game is over. Closed before that, it is opened again.
    end: () => id === mine && !play.game?.ending,
    refused: (status) => {
      if (id !== mine) return;
      const game = play.game;
      if (game?.id === mine && !game.ending) {
        play.game = { ...game, ending: { winner: null, reason: 'closed' }, offline: false };
        over();
      } else if (!game) {
        // Refused before the game was ever seen: without a word the screen would just go back to the choices.
        id = null;
        finished?.();
        notify(status === 0 ? 'La partita non si può aprire adesso.' : `${whyNot(new LichessError('refused', status), 'aprire la partita')} La trovi su Lichess.`, 8000);
      }
    },
  });
}

function onMessage(message: Raw): void {
  switch (message.type) {
    case 'gameFull':
      return onFull(message);
    case 'gameState':
      return onState(message, false);
    case 'chatLine': {
      const game = play.game;
      if (!game || game.id !== id || message.room !== 'player') return;
      const from = str(message.username);
      // Lichess itself speaks in the chat ("Takeback sent"...): that is not the opponent.
      if (!from || from === 'lichess' || from.toLowerCase() === auth.me?.id) return;
      const text = str(message.text).slice(0, 400);
      play.game = { ...game, chat: [...game.chat.slice(-49), { from, text }], unread: game.unread + 1 };
      return;
    }
    case 'opponentGone': {
      const game = play.game;
      if (!game || game.id !== id) return;
      const claimAt = message.gone === true ? performance.now() + num(message.claimWinInSeconds) * 1000 : null;
      play.game = { ...game, claimAt };
      return;
    }
  }
}

function onFull(full: Raw): void {
  const white = obj(full.white);
  const black = obj(full.black);
  const clock = obj(full.clock);
  const state = obj(full.state);
  if (typeof clock.initial !== 'number') {
    // Correspondence and games without a clock have no screen here yet.
    notify('Questa partita non ha un orologio: per ora si gioca solo sul sito di Lichess.');
    closeGame();
    finished?.();
    return;
  }
  const me: Color = str(black.id) && str(black.id) === auth.me?.id ? 'black' : 'white';
  const fresh = play.game?.id !== id;
  if (fresh) {
    const initial = num(clock.initial);
    pos = Chess.default();
    line = [];
    pending = null;
    warnedLow = false;
    setDriver(driver);
    play.game = freshGame({
      id,
      me,
      players: { white: player(white, me === 'white'), black: player(black, me === 'black') },
      control: controlOf(initial, num(clock.increment), str(full.speed)),
      rated: full.rated === true,
      clock: { remaining: { white: initial, black: initial }, initial, increment: num(clock.increment), running: null, at: performance.now() },
      opponentId: str(obj(me === 'white' ? black : white).id) || null,
      began: typeof full.createdAt === 'number' ? full.createdAt : Date.now(),
      speed: str(full.speed) || null,
    });
    guard(true);
  }
  onState(state, true, fresh);
}

function offer(mine: unknown, theirs: unknown): Side | null {
  return mine === true ? 'mine' : theirs === true ? 'theirs' : null;
}

function clockFrom(state: Raw, turn: Color, plies: number, ended: boolean, base: Clock, at: number): Clock {
  return {
    remaining: { white: num(state.wtime), black: num(state.btime) },
    initial: base.initial,
    increment: num(state.winc),
    // The clocks start only when both sides have made their first move.
    running: !ended && plies >= 2 ? turn : null,
    at,
  };
}

function onState(state: Raw, full: boolean, fresh = false): void {
  const game = play.game;
  if (!game || game.id !== id) return;
  const server = replay(splitMoves(str(state.moves)));
  if (!server) return;
  const now = performance.now();

  const relation = relate(line, server.canon);
  let keepOurs = false;
  if (pending) {
    const arrived = server.canon[pending.ply - 1] === pending.canon && relate(server.canon.slice(0, pending.ply), line.slice(0, pending.ply)) === 'same';
    if (arrived) pending = null;
    else if (full && pending.refused !== null) {
      // Lichess said no, and a fresh look confirms the move is not there:
      // the piece goes back, and the player is told.
      notify(`Lichess non ha accettato la mossa: ${WHY[pending.refused] ?? 'non è più possibile'}.`, 6000);
      pending = null;
    } else if (relation === 'one-less' && state.status === 'started') {
      // Lichess does not have our move. If the request was lost on the way
      // and this is a fresh look at the game, it is sent again: once.
      keepOurs = true;
      if (full && pending.lost) post(pending);
    } else pending = null;
  }

  let event: BoardEvent | null = null;
  let theirMove = false;
  if (!keepOurs) {
    if (fresh || relation === 'different' || relation === 'one-less') event = { type: 'sync' };
    else if (relation === 'one-more') {
      const kind: MoveKind = server.pos.isCheckmate() ? 'mate' : 'good';
      event = { type: 'move', move: server.last!, kind };
      theirMove = server.pos.turn === game.me;
      if (server.pos.isCheck() && kind !== 'mate') playSound('check');
    }
    pos = server.pos;
    line = [...server.canon];
  }

  const agreed = game.draw !== null;
  const ending = endingOf(str(state.status), state.winner, { insufficient: server.pos.isInsufficientMaterial(), agreed });
  const mine = game.me === 'white';
  const expiration = obj(state.expiration);
  const next: Game = {
    ...game,
    ...(keepOurs ? {} : shape(server, clockFrom(state, server.pos.turn, server.canon.length, ending !== null, game.clock, now))),
    ending,
    status: str(state.status) || game.status,
    draw: ending ? null : offer(mine ? state.wdraw : state.bdraw, mine ? state.bdraw : state.wdraw),
    takeback: ending ? null : offer(mine ? state.wtakeback : state.btakeback, mine ? state.btakeback : state.wtakeback),
    firstMoveBy: !ending && typeof expiration.millisToMove === 'number' ? now + num(expiration.millisToMove) - num(expiration.idleMillis) : null,
    claimAt: ending ? null : game.claimAt,
    drawable: ending ? null : server.drawable,
    // A wish made for a position that is no longer there is void.
    premove: ending || event?.type === 'sync' ? null : game.premove,
    offline: false,
  };
  play.game = next;

  if (event) tellBoard(event);
  if (ending && !game.ending) over();
  else if (!ending) {
    watchLowTime();
    if (theirMove) firePremove();
  }
}

/** The part of a game that follows from the line of moves. */
function shape(of: Line, clock: Clock): Pick<Game, 'sans' | 'fen' | 'turn' | 'lastMove' | 'lost' | 'clock'> {
  return {
    sans: [...of.sans],
    fen: of.fen,
    turn: of.pos.turn,
    lastMove: of.last && { from: of.last.from, to: of.last.to },
    lost: { white: lostPieces(of.pos.board, 'white'), black: lostPieces(of.pos.board, 'black') },
    clock,
  };
}

/** One warning, once, when a tenth of the player's time is left. */
function watchLowTime(): void {
  clearTimeout(lowTimer);
  const game = play.game;
  if (!game || game.ending || warnedLow || game.clock.running !== game.me) return;
  const left = timeLeft(game.clock, game.me, performance.now());
  const threshold = game.clock.initial * 0.1;
  const warn = (): void => {
    const current = play.game;
    if (!current || current.ending || warnedLow || current.id !== id) return;
    if (isLow(timeLeft(current.clock, current.me, performance.now()), current.clock.initial)) {
      warnedLow = true;
      playSound('low');
    }
  };
  if (left <= threshold) warn();
  else lowTimer = setTimeout(warn, left - threshold + 20);
}

function over(): void {
  clearTimeout(lowTimer);
  clearTimeout(retryTimer);
  pending = null;
  guard(false);
  clearNotice();
  playSound('end');
  // Ratings change after a rated game: read them again, when the queue is free.
  void refreshAccount();
  finished?.();
}

/* ---------- our moves ---------- */

function post(move: Pending): void {
  move.lost = false;
  const game = id;
  request(`/api/board/game/${game}/move/${move.wire}`, { method: 'POST', priority: 'move', timeout: 8000 }).catch((error: unknown) => {
    if (pending !== move || id !== game || !(error instanceof LichessError)) return;
    if (error.kind === 'refused') {
      // A no is not always a no: when an answer gets lost the browser sends
      // the request again by itself, and Lichess refuses a move it has
      // already played. So the game is looked at again, and decides.
      move.refused = error.reason;
      connect();
      return;
    }
    if (error.kind === 'auth') return;
    // No answer. The move may have arrived all the same: look at the game
    // again before doing anything, and send it again only if it is missing.
    move.lost = true;
    if (error.kind === 'rate') {
      notify('Troppe richieste: Lichess chiede un minuto di pausa. La mossa parte appena possibile.', 9000);
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        if (pending === move && id === game) connect();
      }, pauseLeft() + 100);
    } else connect();
  });
}

const WHY: Readonly<Record<string, string>> = {
  'Not your turn, or game already over': 'non è il tuo turno, o la partita è già finita',
};

/**
 * Tells Lichess something about the game. While the answer is on its way the screen says what
 * is being told (`telling`); if it does not arrive, or is a no, a notice says why.
 *
 * @param doing what is being done, for the screen: «Propongo la patta…».
 * @param verb the same as an infinitive, for the sentence of a failure: «proporre la patta».
 */
function act(path: string, refusal: string, doing: string, verb: string): void {
  const game = id;
  if (!game || telling.text) return;
  // In the minute after a 429 what belongs to a game waits in the queue and leaves afterwards.
  const text = (telling.text = pauseLeft() > 0 ? `${doing} Parte appena finisce la pausa chiesta da Lichess.` : doing);
  request(`/api/board/game/${game}/${path}`, { method: 'POST', priority: 'game' })
    .catch((error: unknown) => {
      if (!(error instanceof LichessError) || error.kind === 'auth' || id !== game) return;
      notify(
        error.kind === 'rate'
          ? 'Troppe richieste: Lichess chiede un minuto di pausa. Riprova tra poco.'
          : error.kind === 'network'
            ? 'Non riesco a raggiungere Lichess: riprova tra un momento.'
            : error.kind === 'refused' && (error.status === 403 || error.status >= 500)
              ? whyNot(error, verb)
              : refusal,
        6000,
      );
    })
    .finally(() => {
      if (telling.text === text) telling.text = '';
    });
}

/**
 * A message for the opponent. It is shown when Lichess has taken it, and the copy the stream
 * sends back is left out (`onMessage`), so it is there once. In the minute after a 429 it does
 * not wait in silence: it says so, and the words stay in the field.
 */
async function say(text: string): Promise<string> {
  const game = id;
  const clean = text.trim().slice(0, CHAT_MAX);
  if (!game || !clean) return '';
  if (pauseLeft() > 0) return 'Troppe richieste: Lichess chiede un minuto di pausa. Il messaggio resta qui: mandalo tra poco.';
  try {
    await request(`/api/board/game/${game}/chat`, { method: 'POST', priority: 'game', form: { room: 'player', text: clean } });
  } catch (error) {
    if (!(error instanceof LichessError)) return 'Il messaggio non è partito.';
    if (error.kind === 'refused' && error.status === 400) return 'Lichess non ha accettato il messaggio: la chat di questa partita è chiusa.';
    return whyNot(error, 'mandare il messaggio');
  }
  const now = play.game;
  if (now && now.id === game) play.game = { ...now, chat: [...now.chat.slice(-49), { from: auth.me?.username ?? 'tu', text: clean, mine: true }] };
  return '';
}

const driver: Driver = {
  position: () => pos,
  move(move: NormalMove) {
    const game = play.game;
    if (!game || game.id !== id || game.ending || game.turn !== game.me || pending || !pos.isLegal(move)) return null;
    const wire = wireUci(pos, move);
    const san = makeSanAndPlay(pos, move);
    line.push(makeUci(move));
    const now = performance.now();
    const mate = pos.isCheckmate();
    // Our clock stops now, as it does on Lichess when the move arrives.
    const clock = line.length < 2 ? game.clock : game.clock.running ? pressClock(game.clock, now) : startClock(game.clock, pos.turn, now);
    pending = { wire, canon: line.at(-1)!, ply: line.length, lost: false, refused: null };
    play.game = {
      ...game,
      sans: [...game.sans, san],
      fen: makeFen(pos.toSetup()),
      turn: pos.turn,
      lastMove: { from: move.from, to: move.to },
      lost: { white: lostPieces(pos.board, 'white'), black: lostPieces(pos.board, 'black') },
      clock,
      firstMoveBy: null,
      premove: null,
    };
    clearTimeout(lowTimer);
    if (pos.isCheck() && !mate) playSound('check');
    post(pending);
    return mate ? 'mate' : 'good';
  },
  resign: () => act('resign', 'Lichess non ha accettato l’abbandono: la partita è già finita.', 'Abbandono: lo dico a Lichess…', 'abbandonare'),
  abort: () => act('abort', 'Non si può più annullare: la partita è cominciata.', 'Annullo la partita: lo dico a Lichess…', 'annullare la partita'),
  offerDraw: () => act('draw/yes', 'Lichess non ha accettato la proposta di patta.', 'Propongo la patta…', 'proporre la patta'),
  answerDraw: (accept) => act(`draw/${accept ? 'yes' : 'no'}`, 'La proposta di patta non c’è più.', accept ? 'Accetto la patta…' : 'Rifiuto la patta…', accept ? 'accettare la patta' : 'rifiutare la patta'),
  proposeTakeback: () => act('takeback/yes', 'Lichess non ha accettato la richiesta di riprendere la mossa.', 'Chiedo di riprendere la mossa…', 'chiedere di riprendere la mossa'),
  answerTakeback: (accept) => act(`takeback/${accept ? 'yes' : 'no'}`, 'La richiesta di riprendere la mossa non c’è più.', accept ? 'Accetto di far riprendere la mossa…' : 'Rifiuto di far riprendere la mossa…', 'rispondere alla richiesta'),
  claimVictory: () => act('claim-victory', 'Non si può ancora reclamare la vittoria: l’avversario è tornato.', 'Reclamo la vittoria…', 'reclamare la vittoria'),
  claimDraw: () => act('claim-draw', 'Lichess non riconosce la patta in questa posizione.', 'Reclamo la patta…', 'reclamare la patta'),
  say,
  leave: closeGame,
};

/** Follows a game of the account: the one just found, or one already going on. */
export function openGame(gameId: string): void {
  if (id === gameId && stream) return;
  closeGame();
  id = gameId;
  connect();
}

/** Stops following the game. It goes on, on Lichess. */
export function closeGame(): void {
  stream?.close();
  stream = null;
  id = null;
  pending = null;
  telling.text = '';
  clearTimeout(lowTimer);
  clearTimeout(retryTimer);
  guard(false);
}

/** Lichess tells how many rating points the game moved. */
export function setRatingDiff(gameId: string, diff: number): void {
  const game = play.game;
  if (game?.id === gameId) play.game = { ...game, ratingDiff: diff };
}
