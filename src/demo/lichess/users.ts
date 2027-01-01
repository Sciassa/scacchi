/**
 * The public page of a player, as Lichess gives it: `/api/user/{name}`,
 * its rating history and the score between two players.
 *
 * What the recorded games say is passed on as it is: the rating a player
 * had in each game, who won between two of them. The rest (how many games,
 * since when) is an example, and the app says so wherever the demo shows it.
 */
import type { RawGame } from './games';
import { json, type SampleAnswer, type SampleMe } from './types';

const DAY = 86_400_000;
const PERF_NAMES: Readonly<Record<string, string>> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', correspondence: 'Correspondence' };

/** A number that depends only on the name: the same example for the same player, every time. */
function seedOf(name: string): number {
  let seed = 2166136261;
  for (const letter of name.toLowerCase()) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  return seed >>> 0;
}

interface Seen {
  readonly at: number;
  readonly perf: string;
  readonly rating: number;
  /** 1 won, 0.5 drawn, 0 lost. */
  readonly score: number;
  readonly against: string;
  readonly name: string;
}

export class SampleUsers {
  constructor(
    private readonly me: SampleMe,
    private readonly games: () => RawGame[],
    private readonly account: () => unknown,
    private readonly now: () => number,
  ) {}

  private idOf(name: string): string {
    const id = name.toLowerCase();
    return id === this.me.id.toLowerCase() || id === this.me.name.toLowerCase() ? '@me' : id;
  }

  /** The recorded games of a player, oldest first. */
  private seen(name: string): Seen[] {
    const id = this.idOf(name);
    const list: Seen[] = [];
    for (const game of this.games()) {
      for (const color of ['white', 'black'] as const) {
        const player = game.players[color];
        const other = game.players[color === 'white' ? 'black' : 'white'];
        if (player.user?.id.toLowerCase() !== id || player.rating === undefined) continue;
        const score = game.winner === undefined ? 0.5 : game.winner === color ? 1 : 0;
        list.push({ at: game.createdAt, perf: game.perf, rating: player.rating + (player.ratingDiff ?? 0), score, against: other.user?.id.toLowerCase() ?? '', name: player.user.name });
      }
    }
    return list.sort((a, b) => a.at - b.at);
  }

  /** `GET /api/user/{username}` */
  user(name: string): SampleAnswer {
    const seen = this.seen(name);
    if (this.idOf(name) === '@me') {
      const account = this.account() as Record<string, unknown>;
      const won = seen.filter((game) => game.score === 1).length;
      const drawn = seen.filter((game) => game.score === 0.5).length;
      return json({ ...account, seenAt: this.now(), playTime: { total: 412 * 3600, tv: 0 }, count: { all: 469, rated: 451, win: 230 + won, draw: 21 + drawn, loss: 469 - 251 - won - drawn }, url: `https://lichess.org/@/${this.me.name}` });
    }
    const seed = seedOf(name);
    const perfs: Record<string, unknown> = {};
    for (const game of seen) perfs[game.perf] = { games: 40 + ((seed >>> 3) % 900), rating: game.rating, rd: 60, prog: (seed % 31) - 15 };
    if (seen.length === 0) perfs['rapid'] = { games: 40 + ((seed >>> 3) % 900), rating: 1400 + (seed % 500), rd: 70, prog: (seed % 31) - 15 };
    const all = Object.values(perfs).reduce<number>((sum, perf) => sum + (perf as { games: number }).games, 0);
    const win = Math.round(all * (0.44 + (seed % 9) / 100));
    const draw = Math.round(all * 0.05);
    return json({
      id: name.toLowerCase(),
      username: seen[0]?.name ?? name,
      perfs,
      createdAt: this.now() - (300 + (seed % 1500)) * DAY,
      seenAt: this.now() - (seed % 5) * DAY,
      playTime: { total: all * 900, tv: 0 },
      count: { all, rated: all, win, draw, loss: all - win - draw },
      url: `https://lichess.org/@/${name}`,
    });
  }

  /** `GET /api/user/{username}/rating-history`: a point for each day of play, as Lichess gives them. */
  history(name: string): SampleAnswer {
    const byPerf = new Map<string, Map<string, number[]>>();
    for (const game of this.seen(name)) {
      const day = new Date(game.at);
      const point = [day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), game.rating];
      const days = byPerf.get(game.perf) ?? new Map<string, number[]>();
      days.set(point.slice(0, 3).join('-'), point);
      byPerf.set(game.perf, days);
    }
    return json(Object.entries(PERF_NAMES).map(([perf, label]) => ({ name: label, points: [...(byPerf.get(perf)?.values() ?? [])] })));
  }

  /** `GET /api/crosstable/{user1}/{user2}`: the score between two players, from the recorded games. */
  crosstable(first: string, second: string): SampleAnswer {
    const a = this.idOf(first);
    const b = this.idOf(second);
    const games = this.seen(first).filter((game) => game.against === b);
    const scoreA = games.reduce((sum, game) => sum + game.score, 0);
    const key = (id: string, name: string): string => (id === '@me' ? this.me.id.toLowerCase() : name.toLowerCase());
    return json({ users: { [key(a, first)]: scoreA, [key(b, second)]: games.length - scoreA }, nbGames: games.length });
  }
}
