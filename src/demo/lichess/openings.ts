/**
 * The opening explorer. The masters are recorded from Lichess; the sample
 * player's own games are counted from the sample games, which is all the
 * real explorer does; the players "of my level" cannot be recorded without
 * an account, and are example figures derived from the masters' (the demo
 * says so beside the column).
 */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';

import recorded from '../sample/masters.json';
import evaluations from '../sample/evals.json';
import { colorOfMe, type RawGame } from './games';
import { json, type SampleAnswer, type SampleMe } from './types';

interface Opening {
  eco: string;
  name: string;
}
interface MasterMove {
  uci: string;
  san: string;
  averageRating: number;
  white: number;
  draws: number;
  black: number;
  opening: Opening | null;
}
interface MasterAnswer {
  white: number;
  draws: number;
  black: number;
  moves: MasterMove[];
  opening: Opening | null;
}

const MASTERS = recorded as unknown as Record<string, MasterAnswer>;
const EVALS = evaluations as unknown as Record<string, { depth: number; knodes: number; pvs: unknown[] } | null>;

/** The first four fields of a FEN: the position, without the counters. */
export const keyOfFen = (fen: string): string => fen.replace(/_/g, ' ').split(' ').slice(0, 4).join(' ');

function positionOf(query: URLSearchParams): Chess | null {
  try {
    const fen = query.get('fen');
    const pos = fen ? Chess.fromSetup(parseFen(fen.replace(/_/g, ' ')).unwrap()).unwrap() : Chess.default();
    for (const uci of (query.get('play') ?? '').split(',').filter(Boolean)) {
      const move = parseUci(uci);
      if (!move || !pos.isLegal(move)) return null;
      pos.play(move);
    }
    return pos;
  } catch {
    return null;
  }
}

let byPosition: Map<string, MasterAnswer> | null = null;
/** The recorded answers by position, so that a transposition finds them too. */
function mastersIndex(): Map<string, MasterAnswer> {
  if (byPosition) return byPosition;
  byPosition = new Map();
  for (const [play, answer] of Object.entries(MASTERS)) {
    const pos = Chess.default();
    for (const uci of play.split(',').filter(Boolean)) pos.play(parseUci(uci)!);
    byPosition.set(keyOfFen(makeFen(pos.toSetup())), answer);
  }
  return byPosition;
}

const EMPTY: MasterAnswer = { white: 0, draws: 0, black: 0, moves: [], opening: null };

/** A number from a text, always the same: the example figures must not change between two looks. */
function seeded(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

interface Passage {
  game: RawGame;
  /** The move played from the position, in UCI and SAN. */
  uci: string;
  san: string;
}

export class SampleOpenings {
  private passages: Map<string, Passage[]> | null = null;

  constructor(
    private readonly me: SampleMe,
    private readonly games: () => RawGame[],
  ) {}

  /** `GET explorer/masters` */
  masters(query: URLSearchParams): SampleAnswer {
    const pos = positionOf(query);
    if (!pos) return { status: 400, text: 'Invalid position or moves', type: 'text/plain' };
    const answer = mastersIndex().get(keyOfFen(makeFen(pos.toSetup()))) ?? EMPTY;
    const moves = Number(query.get('moves') ?? 12);
    return json({ ...answer, moves: answer.moves.slice(0, moves).map((move) => ({ ...move, game: null })), topGames: [] });
  }

  /** `GET explorer/lichess`: example figures, see the note at the top. */
  lichess(query: URLSearchParams): SampleAnswer {
    const pos = positionOf(query);
    if (!pos) return { status: 400, text: 'Invalid position or moves', type: 'text/plain' };
    const key = keyOfFen(makeFen(pos.toSetup()));
    const base = mastersIndex().get(key) ?? EMPTY;
    const rating = Number((query.get('ratings') ?? '1600').split(',')[0]) + 110;
    const moves = base.moves
      .map((move) => {
        // Club players draw less and spread their choices differently.
        const games = Math.round((move.white + move.draws + move.black) ** 0.85 * (0.5 + 1.4 * seeded(key + move.uci)) * 6);
        const draws = Math.round(games * 0.05);
        const white = Math.round((games - draws) * (0.44 + 0.14 * seeded(move.uci + key)));
        return { uci: move.uci, san: move.san, averageRating: rating, white, draws, black: games - draws - white, game: null, opening: move.opening };
      })
      .sort((a, b) => b.white + b.draws + b.black - (a.white + a.draws + a.black))
      .slice(0, Number(query.get('moves') ?? 12));
    const sum = (field: 'white' | 'draws' | 'black'): number => moves.reduce((n, move) => n + move[field], 0);
    return json({ white: sum('white'), draws: sum('draws'), black: sum('black'), moves, topGames: [], recentGames: [], opening: base.opening });
  }

  private index(): Map<string, Passage[]> {
    if (this.passages) return this.passages;
    this.passages = new Map();
    for (const game of this.games()) {
      // The explorer of Lichess counts games between people, not those against its computer.
      if (!game.players.white.user || !game.players.black.user) continue;
      const pos = Chess.default();
      for (const san of game.moves.split(' ').slice(0, 40)) {
        const move = parseSan(pos, san);
        if (!move) break;
        const key = `${colorOfMe(game)} ${keyOfFen(makeFen(pos.toSetup()))}`;
        const list = this.passages.get(key) ?? [];
        list.push({ game, uci: makeUci(move), san });
        this.passages.set(key, list);
        pos.play(move);
      }
    }
    return this.passages;
  }

  /** The archive changed: count again at the next question. */
  forget(): void {
    this.passages = null;
  }

  /**
   * `GET explorer/player`: ndjson, the whole answer more than once while the
   * games are indexed. Here: half of the games first, then all of them.
   */
  player(query: URLSearchParams): SampleAnswer {
    const color = query.get('color');
    const pos = positionOf(query);
    if (!pos || (color !== 'white' && color !== 'black') || !query.get('player')) return { status: 400, text: 'Invalid parameters', type: 'text/plain' };
    if (query.get('player')!.toLowerCase() !== this.me.id) return { status: 200, lines: [this.count([], color, null)], paced: true };
    const speeds = query.get('speeds')?.split(',');
    const all = (this.index().get(`${color} ${keyOfFen(makeFen(pos.toSetup()))}`) ?? []).filter((p) => !speeds || speeds.includes(p.game.speed));
    const opening = mastersIndex().get(keyOfFen(makeFen(pos.toSetup())))?.opening ?? null;
    const half = all.filter((_, i) => i % 2 === 0);
    return { status: 200, lines: all.length > 3 ? [this.count(half, color, opening), this.count(all, color, opening)] : [this.count(all, color, opening)], paced: true };
  }

  private count(passages: Passage[], color: 'white' | 'black', opening: Opening | null): unknown {
    const ref = (game: RawGame): unknown => {
      const date = new Date(game.createdAt);
      const player = (side: 'white' | 'black'): { name: string; rating: number } => ({
        name: game.players[side].user?.id === '@me' ? this.me.name : (game.players[side].user?.name ?? ''),
        rating: game.players[side].rating ?? 0,
      });
      return { id: game.id, winner: game.winner ?? null, speed: game.speed, mode: game.rated ? 'rated' : 'casual', white: player('white'), black: player('black'), year: date.getUTCFullYear(), month: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}` };
    };
    const tally = (list: Passage[]): { white: number; draws: number; black: number } => ({
      white: list.filter((p) => p.game.winner === 'white').length,
      draws: list.filter((p) => !p.game.winner).length,
      black: list.filter((p) => p.game.winner === 'black').length,
    });
    const groups = new Map<string, Passage[]>();
    for (const passage of passages) groups.set(passage.uci, [...(groups.get(passage.uci) ?? []), passage]);
    const other = color === 'white' ? 'black' : 'white';
    const moves = [...groups.values()]
      .sort((a, b) => b.length - a.length)
      .map((list) => {
        const t = tally(list);
        const average = Math.round(list.reduce((n, p) => n + (p.game.players[other].rating ?? 0), 0) / list.length);
        const wins = color === 'white' ? t.white : t.black;
        const losses = color === 'white' ? t.black : t.white;
        return { uci: list[0]!.uci, san: list[0]!.san, averageOpponentRating: average, performance: Math.round(average + (400 * (wins - losses)) / list.length), ...t, game: list.length === 1 ? ref(list[0]!.game) : null, opening: null };
      });
    return { ...tally(passages), moves, recentGames: passages.slice(0, 8).map((p) => ({ uci: p.uci, ...(ref(p.game) as object) })), opening, queuePosition: 0 };
  }

  /** `GET /api/cloud-eval` */
  cloudEval(query: URLSearchParams): SampleAnswer {
    const fen = query.get('fen') ?? '';
    const found = EVALS[keyOfFen(fen)];
    if (!found) return { status: 404, json: { error: 'Not found' } };
    return json({ fen: fen.replace(/_/g, ' '), knodes: found.knodes, depth: found.depth, pvs: found.pvs.slice(0, Number(query.get('multiPv') ?? 1)) });
  }
}
