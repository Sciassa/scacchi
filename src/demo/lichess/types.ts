/**
 * The sample Lichess: the same answers, with the same shape, as the real
 * API, from data recorded once (`tools/record-sample.mjs`). It runs in the
 * browser for the demo and inside `e2e/fake-lichess.mjs` for the tests, so
 * both see exactly the same Lichess.
 *
 * Nothing here knows how to play chess beyond the rules: every evaluation
 * was computed by Lichess and is passed on as it was recorded.
 */
export type SampleHost = 'lichess' | 'explorer' | 'tablebase';

export interface SampleRequest {
  readonly method: string;
  readonly host: SampleHost;
  readonly path: string;
  readonly query: URLSearchParams;
  /** The body as text: a form, JSON or plain text. */
  readonly body: string;
}

export interface SampleAnswer {
  readonly status: number;
  readonly json?: unknown;
  /** An ndjson answer, one value per line. */
  readonly lines?: readonly unknown[];
  /** True when each line is a newer version of the whole answer and they arrive one after the other. */
  readonly paced?: boolean;
  readonly text?: string;
  readonly type?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface SampleMe {
  readonly id: string;
  readonly name: string;
}

export interface Round {
  readonly id: string;
  readonly win: boolean;
  readonly rated: boolean;
  readonly at: number;
}

export interface Chapter {
  readonly id: string;
  name: string;
  orientation: 'white' | 'black';
  /** Movetext only, as PGN. */
  moves: string;
}

export interface Study {
  readonly id: string;
  name: string;
  readonly createdAt: number;
  updatedAt: number;
  chapters: Chapter[];
}

/** Everything that changes while the sample is used. Small enough to be saved. */
export interface SampleState {
  /** The moment the newest game is dated from. */
  anchor: number;
  /** Games whose analysis Lichess has not made yet. */
  unanalysed: string[];
  rounds: Round[];
  puzzleRating: number;
  studies: Study[];
  /** Counter for the ids the sample hands out. */
  serial: number;
}

export const json = (value: unknown, status = 200): SampleAnswer => ({ status, json: value });
export const notFound = (): SampleAnswer => ({ status: 404, json: { error: 'Not found.' } });
export const bad = (error: string): SampleAnswer => ({ status: 400, json: { error } });
