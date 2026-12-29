/** Puzzles of Lichess, their results and the dashboard, as the API gives them. */
import recorded from '../sample/puzzles.json';
import { bad, json, type SampleAnswer, type SampleState } from './types';

export interface RawPuzzle {
  game: { id: string; perf: { key: string; name: string }; rated: boolean; players: { name: string; id: string; color: string; rating: number }[]; pgn: string; clock: string };
  puzzle: { id: string; rating: number; plays: number; solution: string[]; themes: string[]; initialPly: number; fen?: string };
}

export const PUZZLES = recorded as unknown as RawPuzzle[];

/**
 * What the sample player did in the last month, before using the sample:
 * `[theme key, name as Lichess writes it, puzzles, solved at the first try, average rating]`.
 * Pins and deflections go badly, forks well: the sample has something to work on.
 * The three weakest (deflection, pin, endgame) are themes the recorded puzzles
 * have plenty of: the real Lichess never runs out of puzzles on a theme, and a
 * session of the sample must not come out shorter on one day in three.
 */
const HISTORY: readonly (readonly [string, string, number, number, number])[] = [
  ['middlegame', 'Middlegame', 96, 55, 1590],
  ['endgame', 'Endgame', 58, 31, 1512],
  ['short', 'Short puzzle', 71, 43, 1540],
  ['fork', 'Fork', 41, 31, 1498],
  ['pin', 'Pin', 34, 13, 1561],
  ['deflection', 'Deflection', 19, 7, 1602],
  ['discoveredAttack', 'Discovered attack', 16, 9, 1633],
  ['mateIn2', 'Mate in 2', 27, 19, 1470],
  ['hangingPiece', 'Hanging piece', 22, 17, 1422],
  ['skewer', 'Skewer', 12, 7, 1588],
  ['sacrifice', 'Sacrifice', 14, 8, 1671],
  ['promotion', 'Promotion', 6, 4, 1530],
];

export class SamplePuzzles {
  constructor(private readonly state: SampleState) {}

  private glicko(): { rating: number; deviation: number } {
    return { rating: this.state.puzzleRating, deviation: 78.42 };
  }

  private batch(angle: string, nb: number): RawPuzzle[] {
    const done = new Set(this.state.rounds.map((round) => round.id));
    return PUZZLES.filter((p) => !done.has(p.puzzle.id) && (angle === 'mix' || p.puzzle.themes.includes(angle))).slice(0, nb);
  }

  /** `GET /api/puzzle/batch/{angle}` */
  select(angle: string, query: URLSearchParams): SampleAnswer {
    const nb = Math.min(50, Math.max(1, Number(query.get('nb') ?? 15)));
    return json({ puzzles: this.batch(angle, nb), glicko: this.glicko() });
  }

  /** `POST /api/puzzle/batch/{angle}`: the body is JSON, `{solutions: [{id, win, rated}]}`. */
  solve(angle: string, query: URLSearchParams, body: string, now: number): SampleAnswer {
    let solutions: unknown;
    try {
      solutions = (JSON.parse(body) as { solutions?: unknown }).solutions;
    } catch {
      return bad('Invalid JSON');
    }
    if (!Array.isArray(solutions)) return bad('Missing solutions');
    const rounds = [];
    for (const raw of solutions as { id?: unknown; win?: unknown; rated?: unknown }[]) {
      const puzzle = PUZZLES.find((p) => p.puzzle.id === raw.id);
      // A puzzle Lichess does not know, or one already answered, changes nothing.
      if (!puzzle || typeof raw.win !== 'boolean' || this.state.rounds.some((round) => round.id === raw.id)) continue;
      const rated = raw.rated !== false;
      const ratingDiff = rated ? (raw.win ? 9 : -8) : 0;
      this.state.puzzleRating += ratingDiff;
      this.state.rounds.push({ id: puzzle.puzzle.id, win: raw.win, rated, at: now });
      rounds.push({ id: puzzle.puzzle.id, win: raw.win, ratingDiff });
    }
    const nb = Math.min(50, Math.max(0, Number(query.get('nb') ?? 0)));
    return json({ ...(nb > 0 ? { puzzles: this.batch(angle, nb) } : {}), glicko: this.glicko(), rounds });
  }

  /** `GET /api/puzzle/dashboard/{days}` */
  dashboard(days: number, now: number): SampleAnswer {
    const themes = new Map(HISTORY.map(([key, name, nb, firstWins, avg]) => [key, { theme: name, nb, firstWins, sum: nb * avg }]));
    let nb = 212;
    let firstWins = 124;
    let sum = 212 * 1544;
    for (const round of this.state.rounds) {
      if (round.at < now - days * 86_400_000) continue;
      const puzzle = PUZZLES.find((p) => p.puzzle.id === round.id);
      if (!puzzle) continue;
      nb++;
      sum += puzzle.puzzle.rating;
      if (round.win) firstWins++;
      for (const key of puzzle.puzzle.themes) {
        const theme = themes.get(key);
        if (!theme) continue;
        theme.nb++;
        theme.sum += puzzle.puzzle.rating;
        if (round.win) theme.firstWins++;
      }
    }
    const results = (n: number, wins: number, total: number): Record<string, number> => {
      const avg = Math.round(total / n);
      return { nb: n, firstWins: wins, replayWins: 0, puzzleRatingAvg: avg, performance: Math.round(avg + 400 * ((2 * wins - n) / n)) };
    };
    return json({
      days,
      global: results(nb, firstWins, sum),
      themes: Object.fromEntries([...themes].map(([key, t]) => [key, { theme: t.theme, results: results(t.nb, t.firstWins, t.sum) }])),
    });
  }
}
