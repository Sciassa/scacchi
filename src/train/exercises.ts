/**
 * From my errors to exercises. A move of mine becomes one if the analysis
 * of the game makes it an Errore or an Errore grave (10 points of winning
 * probability given up, or more: `review/reading.ts`), a better move is
 * known, and the game was not decided yet: its evaluation before the move,
 * from my side, between −5 and +5 pawns, and no forced mate. The analysis is
 * the one of Lichess, or the one Stockfish made in this browser: the
 * exercise remembers which (`by`), and says so. Nothing is evaluated here.
 */
import { evalBefore, judgmentAt, judgments, seenBy, type Severity } from '../review/reading';
import type { Color, StoredGame } from '../review/game';
import { replay } from '../board/replay';
import { fresh, type Progress } from './schedule';

/** The game was still open if Lichess put it within this many centipawns, either way. */
export const OPEN_WITHIN = 500;

export interface Exercise extends Progress {
  /** The position: the same position from another game is the same exercise. */
  readonly id: string;
  /** The position in which the error was made. */
  readonly fen: string;
  /** The move of Lichess, UCI and SAN, and its line. */
  readonly best: string;
  readonly bestSan: string;
  readonly line: readonly string[];
  /** What I played instead, SAN. */
  readonly played: string;
  readonly severity: Exclude<Severity, 'inacc'>;
  readonly me: Color;
  /** Where it comes from: the game and the move (index from 0). */
  readonly gameId: string;
  readonly ply: number;
  readonly opponent: string;
  /** When the game was played. */
  readonly at: number;
  /** The local day of the last attempt, if any. */
  readonly last?: number | undefined;
  /** Whose move `best` is: nothing for Lichess, `stockfish` for the engine in this browser. */
  readonly by?: 'stockfish' | undefined;
}

/** "Lichess" or "Stockfish": who gave the best move of an exercise, or the analysis of a game. */
export const sourceOf = (from: { readonly by?: 'stockfish' | undefined }): 'Lichess' | 'Stockfish' => (from.by === 'stockfish' ? 'Stockfish' : 'Lichess');

/** A position without its move counters: what makes two exercises the same. */
export const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/** The exercises a game gives, in the order of the game. `today` is the local day they become due. */
export function exercisesOf(game: StoredGame, today: number): Exercise[] {
  if (!game.analysis) return [];
  let steps: ReturnType<typeof replay>;
  try {
    steps = replay(game.sans);
  } catch {
    return [];
  }
  const found: Exercise[] = [];
  const seen = new Set<string>();
  for (const judgment of judgments(game)) {
    if (judgment.color !== game.me || judgment.severity === 'inacc') continue;
    // Before the first move Lichess gives no evaluation: nothing to go by.
    const before = seenBy(evalBefore(game, judgment.ply), game.me);
    if (!before || 'mate' in before || Math.abs(before.cp) > OPEN_WITHIN) continue;
    const step = steps[judgment.ply];
    if (!step) continue;
    const id = positionKey(step.fenBefore);
    if (seen.has(id)) continue;
    seen.add(id);
    found.push({
      id,
      fen: step.fenBefore,
      best: judgment.best,
      bestSan: judgment.bestSan,
      line: judgment.line,
      played: judgment.san,
      severity: judgment.severity,
      me: game.me,
      gameId: game.id,
      ply: judgment.ply,
      opponent: game[game.me === 'white' ? 'black' : 'white'].name,
      at: game.at,
      ...(game.by ? { by: game.by } : {}),
      ...fresh(today),
    });
  }
  return found;
}

/** The positions that are exercises already. */
export const knownIds = (exercises: readonly Pick<Exercise, 'id'>[]): ReadonlySet<string> => new Set(exercises.map((exercise) => exercise.id));

/** The exercises of many games, without the positions already known. Newest games first. */
export function newExercises(games: readonly StoredGame[], known: ReadonlySet<string>, today: number): Exercise[] {
  const found: Exercise[] = [];
  const seen = new Set(known);
  for (const game of [...games].sort((a, b) => b.at - a.at)) {
    for (const exercise of exercisesOf(game, today)) {
      if (seen.has(exercise.id)) continue;
      seen.add(exercise.id);
      found.push(exercise);
    }
  }
  return found;
}

/**
 * The exercises as today's labels want them. The labels of a game are
 * worked out again whenever it is read, so an exercise made before can
 * carry a gravity that its move no longer has:
 *
 * - still an Errore or an Errore grave: only `severity` changes. Its id,
 *   its place in the calendar and its results stay as they are;
 * - no longer one, and never attempted: it goes, as if it had not been made;
 * - no longer one, but attempted: it stays untouched. What has been worked
 *   on is never taken away.
 *
 * An exercise whose game is not among `games` is left alone.
 */
export function regrade(list: readonly Exercise[], games: readonly StoredGame[]): { readonly changed: Exercise[]; readonly gone: string[] } {
  const byId = new Map(games.map((game) => [game.id, game]));
  const changed: Exercise[] = [];
  const gone: string[] = [];
  for (const exercise of list) {
    const game = byId.get(exercise.gameId);
    if (!game?.analysis || game.sans[exercise.ply] !== exercise.played) continue;
    const judgment = judgmentAt(game, exercise.ply);
    const severity = judgment && judgment.severity !== 'inacc' ? judgment.severity : null;
    if (severity === null) {
      if (exercise.tries === 0) gone.push(exercise.id);
    } else if (severity !== exercise.severity) changed.push({ ...exercise, severity });
  }
  return { changed, gone };
}
