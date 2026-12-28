/**
 * A game as Lichess exports it, checked and put in the shape the app keeps.
 * Nothing is computed here: every number is the one Lichess sent.
 */
export type Color = 'white' | 'black';
export type JudgmentName = 'Inaccuracy' | 'Mistake' | 'Blunder';
export type Phase = 'opening' | 'middlegame' | 'endgame';

export interface Side {
  /** Lower-case id of the account; empty for the computer of Lichess. */
  readonly id: string;
  readonly name: string;
  readonly rating?: number | undefined;
  readonly ratingDiff?: number | undefined;
  readonly provisional?: boolean | undefined;
  readonly title?: string | undefined;
  /** Level of the computer of Lichess, when that is who played. */
  readonly ai?: number | undefined;
  /** From the analysis of Lichess, when there is one. */
  readonly accuracy?: number | undefined;
  readonly phases?: Readonly<Partial<Record<Phase, number | undefined>>> | undefined;
  readonly inaccuracy?: number | undefined;
  readonly mistake?: number | undefined;
  readonly blunder?: number | undefined;
  readonly acpl?: number | undefined;
}

/** What Lichess says about the position after one move. */
export interface Entry {
  /** Centipawns, from White's point of view. */
  readonly cp?: number | undefined;
  /** Moves to mate, from White's point of view: negative when Black mates. */
  readonly mate?: number | undefined;
  readonly judgment?: JudgmentName | undefined;
  /** For a judged move: what was best in the position before it, as UCI. */
  readonly best?: string | undefined;
  /** For a judged move: the line Lichess gives from the position before it, in SAN. */
  readonly line?: readonly string[] | undefined;
}

/**
 * A label Lichess does not give, found by the engine for a move nobody judged
 * (`engine/labels.ts`): with what is needed to say why in words that can be checked.
 */
export interface Praise {
  readonly kind: 'best' | 'great' | 'brilliant';
  /** False when the move is not the engine's first choice, only near it (Geniale alone allows it). */
  readonly first: boolean;
  /** The engine's second choice in SAN, when three lines were asked for. */
  readonly second?: string | undefined;
  /** How many points of winning chances, out of 100, the second choice gives up against the first. */
  readonly gap?: number | undefined;
}

/** A better move Stockfish found where the analysis of the game gives none. */
export interface Hint {
  /** UCI, as the engine writes it. */
  readonly best: string;
  /** Its line in SAN, beginning with that move. */
  readonly line: readonly string[];
}

export interface StoredGame {
  readonly id: string;
  /** When it began: the order of the archive. */
  readonly at: number;
  readonly endedAt: number;
  readonly rated: boolean;
  readonly speed: string;
  readonly perf: string;
  readonly status: string;
  readonly winner?: Color | undefined;
  readonly white: Side;
  readonly black: Side;
  /** The side of the owner of the archive. */
  readonly me: Color;
  readonly opening?: { readonly eco: string; readonly name: string; readonly ply: number } | undefined;
  /** English SAN, one per ply. */
  readonly sans: readonly string[];
  /** Centiseconds left to who moved, after each move. Can hold one more than the moves. */
  readonly clocks?: readonly number[] | undefined;
  /** Seconds. */
  readonly clock?: { readonly initial: number; readonly increment: number } | undefined;
  /** One entry per move; one less when the last move mates. Absent until the game has been analysed. */
  readonly analysis?: readonly Entry[] | undefined;
  /** Who made the analysis: nothing for Lichess, `stockfish` for the engine in this browser. */
  readonly by?: 'stockfish' | undefined;
  /** The engine has not been through the whole game yet: no numbers for the game as a whole. Never stored. */
  readonly partial?: true | undefined;
  /**
   * The positive labels the engine has found, by move (from 0): present, even if empty, once it has
   * looked. Lichess has none of these.
   */
  readonly labels?: Readonly<Record<number, Praise>> | undefined;
  /**
   * What Stockfish would have played, by move (from 0), where the analysis has no better move of its
   * own and the engine's first choice was another: asked only to say «Meglio …», never to judge.
   */
  readonly hints?: Readonly<Record<number, Hint>> | undefined;
  /** The ply where Lichess makes the middlegame and the endgame begin. */
  readonly division?: { readonly middle?: number | undefined; readonly end?: number | undefined } | undefined;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const num = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const defined = <T extends object>(value: T): T => {
  for (const key of Object.keys(value)) if ((value as Record<string, unknown>)[key] === undefined) delete (value as Record<string, unknown>)[key];
  return value;
};

function readSide(raw: unknown): Side {
  const player = isObject(raw) ? raw : {};
  const user = isObject(player.user) ? player.user : {};
  const analysis = isObject(player.analysis) ? player.analysis : {};
  const phases = isObject(analysis.phases) ? analysis.phases : undefined;
  const ai = num(player.aiLevel);
  return defined({
    id: str(user.id) ?? '',
    name: str(user.name) ?? (ai !== undefined ? `Computer, livello ${ai}` : 'Anonimo'),
    rating: num(player.rating),
    ratingDiff: num(player.ratingDiff),
    provisional: player.provisional === true ? true : undefined,
    title: str(user.title),
    ai,
    accuracy: num(analysis.accuracy),
    phases: phases ? defined({ opening: num(phases.opening), middlegame: num(phases.middlegame), endgame: num(phases.endgame) }) : undefined,
    inaccuracy: num(analysis.inaccuracy),
    mistake: num(analysis.mistake),
    blunder: num(analysis.blunder),
    acpl: num(analysis.acpl),
  });
}

function readEntry(raw: unknown): Entry {
  const entry = isObject(raw) ? raw : {};
  const judgment = isObject(entry.judgment) ? str(entry.judgment.name) : undefined;
  const judged = judgment === 'Inaccuracy' || judgment === 'Mistake' || judgment === 'Blunder' ? judgment : undefined;
  const best = str(entry.best);
  const line = str(entry.variation)?.split(' ').filter(Boolean);
  // The comment of Lichess is in English and is left out on purpose.
  return defined({
    cp: num(entry.eval),
    mate: num(entry.mate),
    judgment: judged,
    best: judged && best ? best : undefined,
    line: judged && line?.length ? line : undefined,
  });
}

/**
 * The game, or null if it is not one the app can show: not standard chess,
 * not from the usual starting position, or not a game of `myId`.
 */
export function readGame(raw: unknown, myId: string): StoredGame | null {
  if (!isObject(raw) || !isObject(raw.players)) return null;
  const id = str(raw.id);
  const at = num(raw.createdAt);
  const moves = str(raw.moves);
  if (!id || at === undefined || moves === undefined) return null;
  if (raw.variant !== 'standard' || raw.initialFen !== undefined) return null;
  const white = readSide(raw.players.white);
  const black = readSide(raw.players.black);
  const mine = myId.toLowerCase();
  const me: Color | null = white.id === mine ? 'white' : black.id === mine ? 'black' : null;
  if (!me) return null;
  const sans = moves.split(' ').filter(Boolean);
  const clock = isObject(raw.clock) ? raw.clock : undefined;
  const division = isObject(raw.division) ? raw.division : undefined;
  const opening = isObject(raw.opening) ? raw.opening : undefined;
  const analysis = Array.isArray(raw.analysis) && raw.analysis.length > 0 ? raw.analysis.map(readEntry) : undefined;
  const clocks = Array.isArray(raw.clocks) && raw.clocks.every((value) => typeof value === 'number') ? (raw.clocks as number[]) : undefined;
  return defined({
    id,
    at,
    endedAt: num(raw.lastMoveAt) ?? at,
    rated: raw.rated === true,
    speed: str(raw.speed) ?? '',
    perf: str(raw.perf) ?? '',
    status: str(raw.status) ?? '',
    winner: raw.winner === "white" || raw.winner === "black" ? (raw.winner as Color) : undefined,
    white,
    black,
    me,
    opening: opening && str(opening.name) ? { eco: str(opening.eco) ?? '', name: str(opening.name)!, ply: num(opening.ply) ?? 0 } : undefined,
    sans,
    clocks,
    clock: clock && num(clock.initial) !== undefined ? { initial: num(clock.initial)!, increment: num(clock.increment) ?? 0 } : undefined,
    analysis,
    division: division ? defined({ middle: num(division.middle), end: num(division.end) }) : undefined,
  });
}

/** How the game went for the owner of the archive. `none` for a game that never really began. */
export type Result = 'win' | 'loss' | 'draw' | 'none';

export function resultOf(game: Pick<StoredGame, 'winner' | 'me' | 'status'>): Result {
  if (game.status === 'aborted' || game.status === 'noStart') return 'none';
  if (!game.winner) return 'draw';
  return game.winner === game.me ? 'win' : 'loss';
}

export const opponentOf = (game: StoredGame): Side => (game.me === 'white' ? game.black : game.white);
export const mySide = (game: StoredGame): Side => game[game.me];

/** "10+0", "15+10": the time control as players write it. */
export function timeLabel(clock: StoredGame['clock']): string {
  if (!clock) return '';
  const minutes = clock.initial / 60;
  const shown = Number.isInteger(minutes) ? String(minutes) : clock.initial === 30 ? '½' : clock.initial === 45 ? '¾' : clock.initial === 90 ? '1,5' : minutes.toFixed(1).replace('.', ',');
  return `${shown}+${clock.increment}`;
}

/** What the list shows of a game: small enough to keep three hundred in memory. */
export interface GameSummary {
  readonly id: string;
  readonly at: number;
  readonly me: Color;
  readonly result: Result;
  readonly status: string;
  readonly opponent: string;
  readonly opponentRating?: number | undefined;
  readonly myRating?: number | undefined;
  readonly ratingDiff?: number | undefined;
  readonly opening: string;
  readonly eco: string;
  readonly time: string;
  readonly speed: string;
  readonly rated: boolean;
  readonly plies: number;
  readonly analysed: boolean;
  readonly accuracy?: number | undefined;
  /** Whose analysis it is: nothing for Lichess. */
  readonly by?: 'stockfish' | undefined;
}

export function summaryOf(game: StoredGame): GameSummary {
  const mine = mySide(game);
  const theirs = opponentOf(game);
  return defined({
    id: game.id,
    at: game.at,
    me: game.me,
    result: resultOf(game),
    status: game.status,
    opponent: theirs.name,
    opponentRating: theirs.rating,
    myRating: mine.rating,
    ratingDiff: mine.ratingDiff,
    opening: game.opening?.name ?? '',
    eco: game.opening?.eco ?? '',
    time: timeLabel(game.clock),
    speed: game.speed,
    rated: game.rated,
    plies: game.sans.length,
    analysed: game.analysis !== undefined,
    accuracy: mine.accuracy,
    by: game.analysis ? game.by : undefined,
  });
}
