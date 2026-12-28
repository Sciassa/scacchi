/**
 * The heavy reading: long ndjson answers, PGN, statistics over hundreds of
 * games. These functions run in a worker (`work/client.ts`), so the page
 * never waits for them; where there is no worker they run as they are.
 * They only read and reshape what Lichess sent.
 */
import { createNdjsonParser } from '../lichess/ndjson';
import { buildCatalogue, type Catalogue, type RawCatalogue } from '../openings/catalogue';
import { readGame, type StoredGame } from '../review/game';
import { timeReport, type TimeReport } from '../train/time';
import { readPgnStream } from '../watch/pgnStream';
import { readGame as readWallGame, type WallGame } from '../watch/round';

export interface GamesArgs {
  readonly body: ReadableStream<Uint8Array>;
  /** The id of the owner of the archive. */
  readonly me: string;
}

/** Games reach the page in groups, so that it stores and shows them as they come. */
const BATCH = 12;

export const JOBS = {
  /** An export of games (ndjson): each line checked and reshaped. Reports them in batches; returns how many lines came. */
  async games({ body, me }: GamesArgs, report: (games: StoredGame[]) => void): Promise<{ lines: number; kept: number }> {
    let lines = 0;
    let kept = 0;
    let batch: StoredGame[] = [];
    const flush = (): void => {
      if (batch.length > 0) report(batch);
      batch = [];
    };
    const parser = createNdjsonParser((value) => {
      lines++;
      const game = readGame(value, me);
      if (!game) return;
      kept++;
      batch.push(game);
      if (batch.length >= BATCH) flush();
    });
    const reader = body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.push(value);
        // What arrived together is reported together: the first games do not wait for the last.
        flush();
      }
      parser.end();
      flush();
    } catch (error) {
      // What was read before the connection fell is good: hand it over, then say it fell.
      flush();
      throw error;
    }
    return { lines, kept };
  },

  /**
   * A stream of PGNs (a broadcast round): each game replayed and handed over as soon as it is whole.
   * Reports after every piece that arrives, even an empty one: it is also the sign that the stream is alive.
   */
  async wall({ body }: { readonly body: ReadableStream<Uint8Array> }, report: (games: WallGame[]) => void): Promise<number> {
    let batch: WallGame[] = [];
    let count = 0;
    await readPgnStream(
      body,
      (pgn) => {
        const game = readWallGame(pgn);
        if (!game) return;
        count++;
        batch.push(game);
      },
      () => {
        report(batch);
        batch = [];
      },
    );
    return count;
  },

  /**
   * The catalogue of the openings: the file is fetched here and every line replayed, so that the
   * page receives it ready (names, moves as they are written, the positions each line passes through).
   */
  async catalogue(_: object, _report: (progress: never) => void): Promise<Catalogue> {
    const file = await import('../openings/data/catalogue.json');
    return buildCatalogue(file.default as unknown as RawCatalogue);
  },

  /** Where the time goes, counted over every stored game. */
  time({ games }: { readonly games: readonly StoredGame[] }, _report: (progress: never) => void): Promise<TimeReport> {
    return Promise.resolve(timeReport(games));
  },
} as const;

export type JobName = keyof typeof JOBS;
export type JobArgs<K extends JobName> = Parameters<(typeof JOBS)[K]>[0];
export type JobProgress<K extends JobName> = Parameters<Parameters<(typeof JOBS)[K]>[1]>[0];
export type JobResult<K extends JobName> = Awaited<ReturnType<(typeof JOBS)[K]>>;
