/**
 * A round of a broadcast: its games as Lichess gives them, first all
 * together (`/api/broadcast/-/-/{round}`) and then one PGN at a time as
 * they move (`/api/stream/broadcast/round/{round}.pgn`). `chessops` replays
 * the moves; nothing else is worked out here.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import type { Game, PgnNodeData } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import type { NormalMove, Square } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';

export type Result = '*' | '1-0' | '0-1' | '½-½';

export interface Player {
  readonly name: string;
  readonly title?: string;
  readonly rating?: number;
  /** Federation, three letters. */
  readonly fed?: string;
  /** Seconds left on the clock, as last written by Lichess. */
  readonly clock?: number;
}

/** What Lichess's own analysis says of the last position: only when it comes with the data. */
export interface Eval {
  /** Centipawns, White's point of view. */
  readonly cp?: number;
  /** Mate in so many moves; negative when Black mates. */
  readonly mate?: number;
}

export interface WallGame {
  readonly id: string;
  readonly white: Player;
  readonly black: Player;
  readonly fen: string;
  /** The last move in UCI: only the two squares are used. */
  readonly lastMove?: string;
  readonly result: Result;
  /** How many half-moves have been played; -1 when only the position is known. */
  readonly ply: number;
  /** The moves so far, when the PGN has arrived. */
  readonly sans: readonly string[];
  /** The same moves in UCI as Lichess writes them (castling: the king onto its rook). */
  readonly ucis: readonly string[];
  readonly opening?: string;
  readonly eval?: Eval;
  readonly url?: string;
}

export interface RoundInfo {
  readonly roundId: string;
  readonly roundName: string;
  readonly tourName: string;
  readonly ongoing: boolean;
  readonly finished: boolean;
  readonly url: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const num = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

const RESULTS: Readonly<Record<string, Result>> = { '1-0': '1-0', '0-1': '0-1', '½-½': '½-½', '1/2-1/2': '½-½' };
export const resultOf = (text: string | undefined): Result => RESULTS[text ?? ''] ?? '*';

function playerOf(raw: unknown): Player {
  const p = isObject(raw) ? raw : {};
  const title = str(p.title);
  const rating = num(p.rating);
  const fed = str(p.fed);
  const clock = num(p.clock);
  return {
    name: str(p.name) ?? '?',
    ...(title ? { title } : {}),
    ...(rating !== undefined ? { rating } : {}),
    ...(fed ? { fed } : {}),
    // Centiseconds in the round, seconds here.
    ...(clock !== undefined ? { clock: Math.max(0, Math.floor(clock / 100)) } : {}),
  };
}

const plyOfFen = (fen: string): number => {
  const [, turn, , , , full] = fen.split(' ');
  const n = Number(full);
  return Number.isFinite(n) && n > 0 ? (n - 1) * 2 + (turn === 'b' ? 1 : 0) : -1;
};

/** The round as it is asked the first time: every game with its position, players and clocks. */
export function readRound(raw: unknown): { info: RoundInfo; games: WallGame[] } | null {
  if (!isObject(raw) || !isObject(raw.round) || !Array.isArray(raw.games)) return null;
  const round = raw.round;
  const roundId = str(round.id);
  if (!roundId) return null;
  const tour = isObject(raw.tour) ? raw.tour : {};
  const url = str(round.url) ?? '';
  const games: WallGame[] = [];
  for (const entry of raw.games) {
    if (!isObject(entry)) continue;
    const id = str(entry.id);
    const players = Array.isArray(entry.players) ? entry.players : [];
    if (!id) continue;
    const fen = str(entry.fen) ?? makeFen(Chess.default().toSetup());
    const lastMove = str(entry.lastMove);
    games.push({
      id,
      white: playerOf(players[0]),
      black: playerOf(players[1]),
      fen,
      ...(lastMove ? { lastMove } : {}),
      result: resultOf(str(entry.status)),
      ply: plyOfFen(fen),
      sans: [],
      ucis: [],
      ...(url ? { url: `${url}/${id}` } : {}),
    });
  }
  return {
    info: { roundId, roundName: str(round.name) ?? '', tourName: str(tour.name) ?? '', ongoing: round.ongoing === true, finished: round.finished === true || num(round.finishedAt) !== undefined, url },
    games,
  };
}

/** "1:01:27" or "12:05" in seconds. */
function secondsOf(clock: string): number | undefined {
  const parts = clock.split(':').map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return undefined;
  return Math.floor(parts.reduce((total, part) => total * 60 + part, 0));
}

const CLOCK = /\[%clk\s+([\d:.]+)\]/;
const EVAL = /\[%eval\s+(#?)(-?\d+(?:\.\d+)?)/;

/** A game as its PGN tells it: the moves are replayed, clocks and evaluation are read from the comments Lichess wrote. */
export function readGame(game: Game<PgnNodeData>): WallGame | null {
  const h = game.headers;
  const url = h.get('GameURL') ?? '';
  const id = url.split('/').pop() ?? '';
  if (!id) return null;
  const pos = Chess.default();
  const sans: string[] = [];
  const ucis: string[] = [];
  const clocks: [number | undefined, number | undefined] = [undefined, undefined];
  let last: Eval | undefined;
  for (const node of game.moves.mainline()) {
    const move = parseSan(pos, node.san);
    if (!move) break;
    const comment = (node.comments ?? []).join(' ');
    const clock = CLOCK.exec(comment)?.[1];
    if (clock !== undefined) clocks[sans.length % 2] = secondsOf(clock);
    const ev = EVAL.exec(comment);
    last = ev ? (ev[1] === '#' ? { mate: Number(ev[2]) } : { cp: Math.round(Number(ev[2]) * 100) }) : undefined;
    ucis.push(makeUci(move));
    sans.push(node.san);
    pos.play(move);
  }
  const side = (color: 'White' | 'Black', clock: number | undefined): Player => {
    const title = str(h.get(`${color}Title`));
    const rating = Number(h.get(`${color}Elo`));
    return {
      name: str(h.get(color)) ?? '?',
      ...(title ? { title } : {}),
      ...(Number.isFinite(rating) && rating > 0 ? { rating } : {}),
      ...(clock !== undefined ? { clock } : {}),
    };
  };
  const opening = str(h.get('Opening'));
  const lastMove = ucis.at(-1);
  return {
    id,
    white: side('White', clocks[0]),
    black: side('Black', clocks[1]),
    fen: makeFen(pos.toSetup()),
    ...(lastMove ? { lastMove } : {}),
    result: resultOf(h.get('Result')),
    ply: sans.length,
    sans,
    ucis,
    ...(opening && opening !== '?' ? { opening } : {}),
    ...(last ? { eval: last } : {}),
    ...(url ? { url } : {}),
  };
}

/**
 * What the PGN adds to what was known: the PGN is newer, but the round knew
 * things it does not carry (the federation, a clock not yet written in a comment).
 */
export function merge(known: WallGame | undefined, next: WallGame): WallGame {
  if (!known) return next;
  const side = (old: Player, fresh: Player): Player => ({ ...old, ...fresh });
  return { ...next, white: side(known.white, next.white), black: side(known.black, next.black), ...(next.url ? {} : known.url ? { url: known.url } : {}) };
}

/** Exactly one move further than what is shown: the only case in which a piece is moved instead of the position being set. */
export const oneMoveOn = (shown: WallGame | undefined, next: WallGame): boolean =>
  shown !== undefined && shown.ply >= 0 && next.ply === shown.ply + 1 && next.ucis.length === next.ply && (shown.ucis.length === 0 || next.ucis.slice(0, -1).join(' ') === shown.ucis.join(' '));

const samePlayer = (a: Player, b: Player): boolean => a.name === b.name && a.title === b.title && a.rating === b.rating && a.fed === b.fed && a.clock === b.clock;

/** Nothing to draw again: the same moves, clocks, result and evaluation. */
export const sameGame = (a: WallGame | undefined, b: WallGame): boolean =>
  a !== undefined &&
  a.fen === b.fen &&
  a.ply === b.ply &&
  a.result === b.result &&
  a.lastMove === b.lastMove &&
  a.sans.length === b.sans.length &&
  a.opening === b.opening &&
  a.eval?.cp === b.eval?.cp &&
  a.eval?.mate === b.eval?.mate &&
  samePlayer(a.white, b.white) &&
  samePlayer(a.black, b.black);

export interface Seen {
  readonly fen: string;
  readonly move?: NormalMove;
  /** The rules say it: the side to move is mated. */
  readonly mate: boolean;
}

/** The position of a game after so many of its moves, with the last one to mark. */
export function seenAt(ucis: readonly string[], ply: number): Seen {
  const pos = Chess.default();
  let move: NormalMove | undefined;
  for (const uci of ucis.slice(0, Math.max(0, ply))) {
    const parsed = parseUci(uci);
    if (!parsed || !('from' in parsed) || !pos.isLegal(parsed)) break;
    pos.play(parsed);
    move = parsed;
  }
  return { fen: makeFen(pos.toSetup()), ...(move ? { move } : {}), mate: pos.isCheckmate() };
}

/** The two squares of a move written in UCI, to mark it. */
export function squaresOf(uci: string | undefined): { from: Square; to: Square } | undefined {
  const move = uci ? parseUci(uci) : undefined;
  return move && 'from' in move ? { from: move.from, to: move.to } : undefined;
}

/** "1:01:27", "12:05", "0:09". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** "Carlsen, Magnus" is how broadcasts write names: the family name alone for a small board, the name first for a large one. */
export const familyName = (name: string): string => name.split(',')[0]!.trim() || name;
export function fullName(name: string): string {
  const [family, given] = name.split(',').map((part) => part.trim());
  return given ? `${given} ${family}` : name;
}

/** What each side scored: "1", "0", "½"; nothing while the game goes on. */
export const scoreOf = (result: Result, color: 'white' | 'black'): string => (result === '*' ? '' : result === '½-½' ? '½' : (result === '1-0') === (color === 'white') ? '1' : '0');

/** Lichess's evaluation as it is usually written: "+0,3", "−1,2", "matto in 3". */
export function evalText(ev: Eval): string {
  if (ev.mate !== undefined) return ev.mate === 0 ? 'matto' : `matto in ${Math.abs(ev.mate)} per il ${ev.mate > 0 ? 'Bianco' : 'Nero'}`;
  const pawns = (ev.cp ?? 0) / 100;
  const text = Math.abs(pawns).toFixed(1).replace('.', ',');
  return pawns > 0 ? `+${text}` : pawns < 0 ? `−${text}` : text;
}

/** The order of the wall after a small board and the large one change places: nothing else moves. */
export function swapped(order: readonly string[], big: string, small: string): string[] {
  const a = order.indexOf(big);
  const b = order.indexOf(small);
  if (a < 0 || b < 0 || a === b) return [...order];
  const next = [...order];
  next[a] = small;
  next[b] = big;
  return next;
}

export interface WallRoom {
  /** The room for the small boards, in pixels. */
  readonly width: number;
  readonly height: number;
  readonly gap: number;
  readonly rowGap: number;
  /** What a small board carries above and below itself: the two players. */
  readonly caption: number;
  /** Below this side a board is not worth looking at; above `max` it would compete with the large one. */
  readonly min: number;
  readonly max: number;
  /** The side boards get when they cannot all be seen at once and the wall scrolls. */
  readonly comfortable: number;
}

/**
 * How the wall is laid out: the number of columns that gives the largest
 * boards with every game in sight at once. A board is as wide as its column
 * unless the height asks for less. When not even the smallest boards fit,
 * the wall scrolls and its boards are comfortable instead.
 */
export function columnsFor(count: number, room: WallRoom): { cols: number; side: number; fits: boolean } {
  const { width, height, gap, rowGap, caption, min, max, comfortable } = room;
  const wide = (cols: number): number => (width - gap * (cols - 1)) / cols;
  if (count <= 0 || width <= 0 || height <= 0) return { cols: 1, side: Math.max(0, Math.min(max, wide(1))), fits: true };
  let best: { cols: number; side: number } | null = null;
  for (let cols = 1; cols <= count && wide(cols) >= min; cols++) {
    const rows = Math.ceil(count / cols);
    const tall = (height - rowGap * (rows - 1)) / rows - caption;
    const side = Math.floor(Math.min(max, wide(cols), tall));
    if (side >= min && (!best || side > best.side)) best = { cols, side };
  }
  if (best) return { ...best, fits: true };
  const cols = Math.max(1, Math.floor((width + gap) / (comfortable + gap)));
  return { cols, side: Math.floor(Math.min(max, wide(cols))), fits: false };
}
