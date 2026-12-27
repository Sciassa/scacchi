/**
 * The sample Lichess, whole: give it a request, get the answer Lichess
 * would give. `null` means "not mine": playing a game is somebody else's job
 * (the demo opponent in the browser, the fake server in the tests).
 */
import { SampleBroadcast } from './broadcast';
import { tablebase } from './endings';
import { SampleGames } from './games';
import { SampleOpenings } from './openings';
import { SamplePuzzles } from './puzzles';
import { SampleStudies } from './studies';
import { json, type SampleAnswer, type SampleMe, type SampleRequest, type SampleState } from './types';

export type { SampleAnswer, SampleHost, SampleMe, SampleRequest, SampleState } from './types';
export { PUZZLES } from './puzzles';
export { knowsEnding } from './endings';
export { MAX_CHAPTERS } from './studies';

export interface SampleOptions {
  readonly me?: SampleMe;
  readonly now?: () => number;
  /** State from an earlier visit, if any. */
  readonly state?: Partial<SampleState>;
  /** How many games the player has: past the recorded ones they repeat with other ids. */
  readonly games?: number;
  /** Called after anything changed: the place to save `state`. */
  readonly changed?: () => void;
}

/** Two of the recorded games start without analysis: the way to it has to be shown too. */
const UNANALYSED = ['demo0003', 'demo0007'];

/** The permission each endpoint needs, as the specification lists it; null for none. */
export function scopeFor(request: SampleRequest): string | null {
  const { method, path, host } = request;
  if (host !== 'lichess') return null;
  if (path.startsWith('/api/puzzle/batch/')) return method === 'POST' ? 'puzzle:write' : 'puzzle:read';
  if (path.startsWith('/api/puzzle/dashboard/')) return 'puzzle:read';
  if (path === '/api/study' || /^\/api\/study\/\w{8}\/(import-pgn|\w{8}\/moves|\w{8})$/.test(path)) return method === 'GET' ? 'study:read' : 'study:write';
  if (path.startsWith('/api/study/')) return 'study:read';
  // A round and its moves are given like a Study; the list of broadcasts is for everyone.
  if (/^\/api\/(stream\/)?broadcast\/round\/\w+\.pgn$/.test(path) || /^\/api\/broadcast\/[^/]+\/[^/]+\/\w+$/.test(path)) return 'study:read';
  return null;
}

export class SampleLichess {
  readonly me: SampleMe;
  readonly state: SampleState;
  readonly games: SampleGames;
  readonly puzzles: SamplePuzzles;
  readonly openings: SampleOpenings;
  readonly studies: SampleStudies;
  readonly broadcast: SampleBroadcast;
  private readonly now: () => number;
  private readonly changed: () => void;

  constructor(options: SampleOptions = {}) {
    this.me = options.me ?? { id: 'tu', name: 'Tu' };
    this.now = options.now ?? (() => Date.now());
    this.changed = options.changed ?? (() => {});
    this.state = { anchor: this.now(), unanalysed: [...UNANALYSED], rounds: [], puzzleRating: 1540, studies: [], serial: 0, ...options.state };
    this.games = new SampleGames(this.me, this.state, options.games);
    this.puzzles = new SamplePuzzles(this.state);
    this.openings = new SampleOpenings(this.me, () => this.games.all());
    this.studies = new SampleStudies(this.me, this.state);
    this.broadcast = new SampleBroadcast(this.now);
  }

  /** `GET /api/account`: who the sample player is. */
  account(): unknown {
    const perf = (rating: number, games: number): Record<string, unknown> => ({ games, rating, rd: 62, prog: 8 });
    return { id: this.me.id, username: this.me.name, perfs: { rapid: perf(1823, 412), classical: perf(1790, 57), puzzle: perf(this.state.puzzleRating, 1930) }, createdAt: this.state.anchor - 700 * 86_400_000, seenAt: this.now() };
  }

  /** The analysis of a game arrives, as when Lichess has finished computing it. */
  analyse(id: string): void {
    this.state.unanalysed = this.state.unanalysed.filter((game) => game !== id);
    this.changed();
  }

  answer(request: SampleRequest): SampleAnswer | null {
    const before = JSON.stringify(this.state);
    const answer = this.route(request);
    if (JSON.stringify(this.state) !== before) this.changed();
    return answer;
  }

  private route({ method, host, path, query, body }: SampleRequest): SampleAnswer | null {
    const form = (): URLSearchParams => new URLSearchParams(body);
    let m: RegExpExecArray | null;

    if (host === 'tablebase') return method === 'GET' && path === '/standard' ? tablebase(query) : null;
    if (host === 'explorer') {
      if (method !== 'GET') return null;
      if (path === '/masters') return this.openings.masters(query);
      if (path === '/lichess') return this.openings.lichess(query);
      if (path === '/player') return this.openings.player(query);
      return null;
    }

    if (method === 'GET') {
      if ((m = /^\/api\/games\/user\/([\w-]+)$/.exec(path))) return this.games.ofUser(m[1]!, query);
      if ((m = /^\/game\/export\/(\w+)$/.exec(path))) return this.games.one(m[1]!, query);
      if ((m = /^\/api\/puzzle\/batch\/(\w+)$/.exec(path))) return this.puzzles.select(m[1]!, query);
      if ((m = /^\/api\/puzzle\/dashboard\/(\d+)$/.exec(path))) return this.puzzles.dashboard(Number(m[1]), this.now());
      if (path === '/api/cloud-eval') return this.openings.cloudEval(query);
      if ((m = /^\/api\/study\/by\/([\w-]+)$/.exec(path))) return this.studies.list(m[1]!);
      if ((m = /^\/api\/study\/(\w{8})\.pgn$/.exec(path))) return this.studies.pgn(m[1]!);
      if (path === '/api/broadcast/top') return this.broadcast.top();
      if ((m = /^\/api\/broadcast\/round\/(\w+)\.pgn$/.exec(path))) return this.broadcast.roundPgn(m[1]!);
      if ((m = /^\/api\/broadcast\/[^/]+\/[^/]+\/(\w+)$/.exec(path))) return this.broadcast.round(m[1]!);
      return null;
    }
    if (method === 'POST') {
      if ((m = /^\/api\/puzzle\/batch\/(\w+)$/.exec(path))) return this.puzzles.solve(m[1]!, query, body, this.now());
      if (path === '/api/study') return this.studies.create(form(), this.now());
      if ((m = /^\/api\/study\/(\w{8})\/import-pgn$/.exec(path))) return this.studies.importPgn(m[1]!, form(), this.now());
      if ((m = /^\/api\/study\/(\w{8})\/(\w{8})\/moves$/.exec(path))) return this.studies.setMoves(m[1]!, m[2]!, form(), this.now());
      return null;
    }
    if (method === 'DELETE' && (m = /^\/api\/study\/(\w{8})\/(\w{8})$/.exec(path))) return this.studies.remove(m[1]!, m[2]!, this.now());
    return null;
  }
}

export { json };
