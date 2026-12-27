/** The games of the sample player, exported the way Lichess exports them. */
import recorded from '../sample/games.json';
import { type SampleAnswer, type SampleMe, type SampleState } from './types';

interface RawPlayer {
  /** Missing for the computer of Lichess, which has `aiLevel` instead. */
  user?: { name: string; id: string };
  aiLevel?: number;
  rating?: number;
  ratingDiff?: number;
  provisional?: boolean;
  analysis?: { inaccuracy: number; mistake: number; blunder: number; acpl: number; accuracy?: number; phases?: Record<string, number> };
}
export interface RawGame {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  perf: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  source?: string;
  players: { white: RawPlayer; black: RawPlayer };
  winner?: 'white' | 'black';
  opening?: { eco: string; name: string; ply: number };
  moves: string;
  clocks?: number[];
  analysis?: unknown[];
  clock?: { initial: number; increment: number; totalTime: number };
  division?: { middle?: number; end?: number };
}

const BASE = recorded as unknown as RawGame[];
const DAY = 86_400_000;
/** Days between one game and the one before it: a believable month, not a timetable. */
const GAPS = [0.08, 0.9, 0.05, 1.2, 2.1, 0.04, 0.06, 1.0, 1.8, 0.07, 0.9, 3.2, 0.05, 1.1, 0.9, 0.06, 2.2, 1.0, 0.04, 0.05, 1.3, 0.9, 1.9, 0.06, 1.1, 4.0, 0.05, 0.9, 1.2, 0.07, 2.0, 1.0, 0.9, 1.4];

export const colorOfMe = (game: RawGame): 'white' | 'black' => (game.players.white.user?.id === '@me' ? 'white' : 'black');

export class SampleGames {
  /** Newest first, with the placeholder `@me` still in place. */
  private list: RawGame[];
  /** Games added while the sample runs (a game just played), newest first. */
  private added: RawGame[] = [];

  constructor(
    private readonly me: SampleMe,
    private readonly state: SampleState,
    total = BASE.length,
  ) {
    this.list = [];
    let ago = 0;
    for (let i = 0; i < total; i++) {
      const base = BASE[i % BASE.length]!;
      ago += GAPS[i % GAPS.length]! * DAY;
      const length = base.lastMoveAt - base.createdAt;
      const createdAt = Math.round(state.anchor - ago - length);
      // Past the recorded games the same ones come back with another id: enough to fill an archive.
      const id = i < BASE.length ? base.id : `more${String(i).padStart(4, '0')}`;
      this.list.push({ ...base, id, createdAt, lastMoveAt: createdAt + length });
    }
  }

  get ids(): string[] {
    return this.all().map((game) => game.id);
  }

  all(): RawGame[] {
    return [...this.added, ...this.list];
  }

  raw(id: string): RawGame | undefined {
    return this.all().find((game) => game.id === id);
  }

  /** A game that has just been played somewhere else: it has no analysis yet. */
  add(game: RawGame): void {
    this.added.unshift(game);
    if (!this.state.unanalysed.includes(game.id)) this.state.unanalysed.push(game.id);
  }

  private shown(game: RawGame, query: URLSearchParams): RawGame {
    const on = (name: string, byDefault = false): boolean => (query.has(name) ? query.get(name) === 'true' : byDefault);
    const analysed = !this.state.unanalysed.includes(game.id) && game.analysis !== undefined;
    const player = (raw: RawPlayer): RawPlayer => {
      const { analysis, user, ...rest } = raw;
      if (!user) return rest;
      const who = user.id === '@me' ? { name: this.me.name, id: this.me.id } : user;
      if (!analysed || !analysis) return { user: who, ...rest };
      const { accuracy, phases, ...counts } = analysis;
      return { user: who, ...rest, analysis: on('accuracy') ? { ...counts, ...(accuracy !== undefined ? { accuracy } : {}), ...(phases ? { phases } : {}) } : counts };
    };
    const { players, opening, moves, clocks, analysis, division, ...rest } = game;
    return {
      ...rest,
      players: { white: player(players.white), black: player(players.black) },
      ...(on('opening') && opening ? { opening } : {}),
      ...(on('moves', true) ? { moves } : {}),
      ...(on('clocks') && clocks ? { clocks } : {}),
      ...(on('evals') && analysed && analysis ? { analysis } : {}),
      ...(on('division') && division ? { division } : {}),
    } as RawGame;
  }

  /** `GET /api/games/user/{username}` */
  ofUser(username: string, query: URLSearchParams): SampleAnswer {
    if (username.toLowerCase() !== this.me.id) return { status: 200, lines: [] };
    const perfs = query.get('perfType')?.split(',').filter(Boolean);
    const since = Number(query.get('since') ?? 0);
    const until = Number(query.get('until') ?? Infinity);
    const max = Number(query.get('max') ?? Infinity);
    let games = this.all().filter((game) => game.createdAt >= since && game.createdAt <= until);
    if (perfs) games = games.filter((game) => perfs.includes(game.perf));
    if (query.has('rated')) games = games.filter((game) => game.rated === (query.get('rated') === 'true'));
    if (query.has('color')) games = games.filter((game) => colorOfMe(game) === query.get('color'));
    if (query.has('analysed')) games = games.filter((game) => !this.state.unanalysed.includes(game.id) === (query.get('analysed') === 'true'));
    if (query.has('vs')) games = games.filter((game) => [game.players.white.user?.id, game.players.black.user?.id].includes(query.get('vs')!.toLowerCase()));
    if (query.get('sort') === 'dateAsc') games = [...games].reverse();
    return { status: 200, lines: games.slice(0, max).map((game) => this.shown(game, query)) };
  }

  /** `POST /api/games/export/_ids`: the ids in the body, separated by commas; the newest game first. */
  byIds(body: string, query: URLSearchParams): SampleAnswer {
    const ids = body.split(',').map((id) => id.trim()).filter(Boolean).slice(0, 300);
    const games = ids.map((id) => this.raw(id)).filter((game): game is RawGame => game !== undefined);
    return { status: 200, lines: games.sort((a, b) => b.createdAt - a.createdAt).map((game) => this.shown(game, query)) };
  }
}
