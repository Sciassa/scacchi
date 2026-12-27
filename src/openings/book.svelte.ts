/**
 * The repertoire of a colour: a private Study on Lichess, read into a copy
 * kept here so that it can be used without the network. The Study is the
 * truth. Before anything is written the Study is read again; if it changed
 * on Lichess the difference is shown and I am asked. Nothing is ever
 * deleted from here.
 */
import { whyNot } from '../lichess/why';
import { can } from '../lichess/auth.svelte';
import { LichessError, pauseLeft, request, requestLines } from '../lichess/http.svelte';
import { inDemo, who } from '../lichess/who.svelte';
import { onDatabaseChange, recall, remember } from '../store/db';
import type { Outcome } from '../train/schedule';
import { todayIs } from '../train/schedule';
import { afterLine, type LineProgress } from './drill';
import { allLines, changed, changes, CHAPTERS_MAX, lineOf, planWrite, readStudy, studyName, written, type Change, type Chapter, type Color, type Line } from './repertoire';

interface Copy {
  /** The Study on Lichess, once it exists. */
  studyId: string | null;
  chapters: Chapter[];
  /** When the Study was last read: 0 means never. */
  readAt: number;
  /** Lines that could not be written yet. They are part of the repertoire here, and go to Lichess as soon as it answers. */
  pending: Line[];
  progress: LineProgress;
}

export type BookState =
  /** The copy is being read from the archive. */
  | 'loading'
  /** No Study yet: it is made only after my yes. */
  | 'none'
  | 'ready';

/** Why Lichess could not be read or written just now. The copy stays usable. */
export type BookProblem = 'offline' | 'rate' | 'closed' | 'permission' | 'gone' | null;

export interface Question {
  readonly change: Change;
  readonly line: Line;
  readonly name: string;
}

export interface Book extends Copy {
  state: BookState;
  problem: BookProblem;
  /** Reading or writing the Study. */
  busy: boolean;
  /** What is being asked to Lichess right now, for the screen to say it. */
  doing: 'reading' | 'creating' | 'writing' | null;
  /** Why the last thing asked did not happen, and what to do. */
  why: string | null;
  /** The Study changed on Lichess: what changed, and the line waiting for my answer. */
  question: Question | null;
  /** The last thing that happened, in a sentence. */
  said: string | null;
}

const empty = (): Book => ({ studyId: null, chapters: [], readAt: 0, pending: [], progress: {}, state: 'loading', problem: null, busy: false, doing: null, why: null, question: null, said: null });

export const books: Record<Color, Book> = $state({ white: empty(), black: empty() });

const keyOf = (color: Color): string => `repertoire:${color}`;

/** Every line of the repertoire of a colour, the ones still to be written included. */
export function linesOf(color: Color): Line[] {
  const book = books[color];
  const lines = allLines(book.chapters);
  for (const line of book.pending) if (!lines.some((own) => own.id === line.id)) lines.push(line);
  return lines;
}

export const studyUrl = (color: Color): string | null => (books[color].studyId ? `https://lichess.org/study/${books[color].studyId}` : null);

/** May the Study be read and written with the token there is? */
export const studiesAllowed = (): boolean => inDemo() || can('study:read', 'study:write');

function save(color: Color): void {
  const { studyId, chapters, readAt, pending, progress } = books[color];
  void remember(keyOf(color), $state.snapshot({ studyId, chapters, readAt, pending, progress }));
}

let opened: Promise<void> | null = null;

/** Reads the copies from the archive. Once per account. */
export function openBooks(): Promise<void> {
  opened ??= Promise.all(
    (['white', 'black'] as const).map(async (color) => {
      const copy = await recall<Partial<Copy>>(keyOf(color)).catch(() => undefined);
      books[color] = {
        ...empty(),
        studyId: typeof copy?.studyId === 'string' ? copy.studyId : null,
        chapters: Array.isArray(copy?.chapters) ? copy.chapters : [],
        readAt: typeof copy?.readAt === 'number' ? copy.readAt : 0,
        pending: Array.isArray(copy?.pending) ? copy.pending : [],
        progress: copy?.progress && typeof copy.progress === 'object' ? copy.progress : {},
        state: typeof copy?.studyId === 'string' ? 'ready' : 'none',
      };
    }),
  ).then(() => {});
  return opened;
}

onDatabaseChange(() => {
  opened = null;
  books.white = empty();
  books.black = empty();
});

const problemOf = (error: unknown): BookProblem => {
  if (!(error instanceof LichessError)) return 'offline';
  if (error.kind === 'rate') return 'rate';
  if (error.kind === 'forbidden') return 'closed';
  if (error.kind === 'auth') return 'permission';
  if (error.kind === 'refused' && error.status === 404) return 'gone';
  if (error.kind === 'refused' && (error.status === 401 || error.status === 403)) return 'permission';
  return 'offline';
};

const purpose = { purpose: 'openings' as const };

/** The Study as Lichess has it now. */
async function readNow(studyId: string): Promise<Chapter[]> {
  if (pauseLeft() > 0) throw new LichessError('rate', 429);
  const pgn = await request<string>(`/api/study/${studyId}.pgn`, { ...purpose, accept: 'pgn', query: { clocks: false, comments: false } });
  return readStudy(typeof pgn === 'string' ? pgn : '');
}

/** A Study of mine with the name of the repertoire: made from another browser, found again. */
async function findStudy(color: Color): Promise<string | null> {
  let found: { id: string; at: number } | null = null;
  await requestLines(
    `/api/study/by/${who().id}`,
    (raw) => {
      const study = raw as { id?: unknown; name?: unknown; updatedAt?: unknown } | null;
      if (!study || typeof study.id !== 'string' || study.name !== studyName(color)) return;
      const at = typeof study.updatedAt === 'number' ? study.updatedAt : 0;
      if (!found || at > found.at) found = { id: study.id, at };
    },
    { ...purpose, accept: 'ndjson' },
  );
  return (found as { id: string; at: number } | null)?.id ?? null;
}

/**
 * Brings the copy up to date with Lichess. Only reads: what Lichess has
 * replaces the copy, because the Study is the truth; the lines still to be
 * written stay, and are tried again.
 */
export async function refresh(color: Color): Promise<void> {
  await openBooks();
  const book = books[color];
  if (book.busy) return;
  if (!studiesAllowed()) {
    book.problem = 'permission';
    return;
  }
  book.busy = true;
  book.doing = 'reading';
  book.problem = null;
  book.why = null;
  try {
    if (!book.studyId) {
      const id = await findStudy(color);
      if (!id) {
        book.state = 'none';
        return;
      }
      book.studyId = id;
    }
    book.chapters = await readNow(book.studyId);
    book.readAt = Date.now();
    book.state = 'ready';
    book.pending = book.pending.filter((line) => !allLines(book.chapters).some((own) => own.ucis.length >= line.ucis.length && line.ucis.every((uci, i) => own.ucis[i] === uci)));
    save(color);
  } catch (error) {
    book.problem = problemOf(error);
    book.why = whyNot(error, 'leggere lo Studio');
  } finally {
    book.busy = false;
    book.doing = null;
  }
  if (book.problem === null && book.pending.length > 0) void flushPending(color);
}

/** Makes the Study, after my yes. Private, and nobody else may do anything with it. */
export async function createStudy(color: Color): Promise<boolean> {
  await openBooks();
  const book = books[color];
  if (book.busy) return false;
  if (book.studyId && book.state === 'ready') return true;
  book.busy = true;
  book.doing = 'creating';
  book.problem = null;
  book.why = null;
  book.said = null;
  // Made, but never read: the read that failed is tried again, and no second Study is made.
  let made = book.studyId !== null;
  try {
    // Made elsewhere in the meantime? Then that is the one.
    const id =
      book.studyId ??
      (await findStudy(color)) ??
      (
        await request<{ id?: unknown }>('/api/study', {
          ...purpose,
          method: 'POST',
          form: { name: studyName(color), visibility: 'private', computer: 'owner', explorer: 'owner', cloneable: 'nobody', shareable: 'nobody', chat: 'nobody' },
        })
      ).id;
    if (typeof id !== 'string') throw new LichessError('refused', 0);
    book.studyId = id;
    made = true;
    book.doing = 'reading';
    book.chapters = await readNow(id);
    book.readAt = Date.now();
    book.state = 'ready';
    book.said = 'Lo Studio è su Lichess, privato.';
    save(color);
    return true;
  } catch (error) {
    book.problem = problemOf(error);
    book.why = made ? `Lo Studio è su Lichess, ma non riesco a rileggerlo. ${whyNot(error, 'leggere lo Studio')}` : whyNot(error, 'creare lo Studio');
    return false;
  } finally {
    book.busy = false;
    book.doing = null;
  }
}

/** Writes one line into the Study as it is now. Returns the Study as it reads afterwards. */
async function write(studyId: string, color: Color, study: Chapter[], line: Line, name: string): Promise<{ chapters: Chapter[]; said: string }> {
  const plan = planWrite(study, line, name);
  if (plan.kind === 'already') return { chapters: study, said: 'È già nel repertorio.' };
  if (plan.kind === 'full') return { chapters: study, said: `Lo Studio ha già ${CHAPTERS_MAX} capitoli, il massimo su Lichess: non c’è posto per una linea nuova. Su Lichess puoi unire più linee in un capitolo, come varianti: qui le leggo lo stesso.` };
  if (plan.kind === 'extend') {
    await request(`/api/study/${studyId}/${plan.chapterId}/moves`, { ...purpose, method: 'POST', form: { pgn: plan.pgn } });
    return { chapters: written(study, plan, line, ''), said: 'Aggiunta al repertorio, su Lichess.' };
  }
  const answer = await request<{ chapters?: { id?: unknown }[] }>(`/api/study/${studyId}/import-pgn`, { ...purpose, method: 'POST', form: { pgn: plan.pgn, name: plan.name, orientation: color, variant: 'standard' } });
  const newId = answer.chapters?.[0]?.id;
  return { chapters: written(study, plan, line, typeof newId === 'string' ? newId : `new-${Date.now()}`), said: 'Aggiunta al repertorio, su Lichess.' };
}

/**
 * Adds a way to the repertoire. The Study is read again first: if it is not
 * what the copy says, nothing is written and the difference becomes a
 * question (`answer`). If Lichess cannot be reached the line waits here.
 */
/**
 * The Study is no longer on Lichess (deleted there, by me): after my yes a new
 * one is made, and the lines kept here are written into it.
 */
export async function recreateStudy(color: Color): Promise<void> {
  const book = books[color];
  if (book.busy || book.problem !== 'gone') return;
  const kept = [...linesOf(color)];
  book.studyId = null;
  book.chapters = [];
  book.pending = kept;
  book.state = 'none';
  save(color);
  if (await createStudy(color)) await flushPending(color);
}

export async function addLine(color: Color, ucis: readonly string[], name: string, confirmed = false): Promise<void> {
  const book = books[color];
  const line = lineOf(ucis);
  if (!line || line.ucis.length === 0 || book.busy || !book.studyId) return;
  book.busy = true;
  book.doing = 'writing';
  book.problem = null;
  book.why = null;
  book.said = null;
  book.question = null;
  let study: Chapter[] | null = null;
  try {
    study = await readNow(book.studyId);
    const change = changes(book.chapters, study);
    if (changed(change) && book.readAt > 0 && !confirmed) {
      book.question = { change, line, name };
      return;
    }
    const done = await write(book.studyId, color, study, line, name);
    book.chapters = done.chapters;
    book.readAt = Date.now();
    book.said = done.said;
    book.pending = book.pending.filter((own) => own.id !== line.id);
    save(color);
  } catch (error) {
    book.problem = problemOf(error);
    // What Lichess did say is kept; the line waits here until it can be written.
    if (study) book.chapters = study;
    const unanswered = error instanceof LichessError && (error.kind === 'network' || error.kind === 'rate');
    {
      if (!linesOf(color).some((own) => own.id === line.id)) book.pending = [...book.pending, line];
      // No answer: it may be a matter of a moment. A refusal is said with its reason: trying again as it is will not do.
      if (unanswered) book.said = book.problem === 'rate' ? 'Lichess chiede una pausa di un minuto: la linea resta qui, e la scrivo dopo.' : 'Lichess non risponde: la linea resta qui, e la scrivo appena torna.';
      else if (book.problem !== 'gone' && book.problem !== 'closed') book.why = `${whyNot(error, 'scrivere la linea')} La linea resta qui.`;
    }
    save(color);
  } finally {
    book.busy = false;
    book.doing = null;
  }
}

/** My answer to "the Study changed on Lichess". Yes: the version of Lichess is taken, and the line is added to it. */
export async function answer(color: Color, yes: boolean): Promise<void> {
  const question = books[color].question;
  books[color].question = null;
  if (!question || !yes) return;
  await addLine(color, question.line.ucis, question.name, true);
}

/** Tries again what could not be written. The Study is read first: a write that did arrive is not made twice. */
export async function flushPending(color: Color): Promise<void> {
  const book = books[color];
  if (book.busy || !book.studyId || book.pending.length === 0) return;
  book.busy = true;
  book.doing = 'writing';
  book.problem = null;
  book.why = null;
  book.said = null;
  try {
    let study = await readNow(book.studyId);
    for (const line of [...book.pending]) {
      const done = await write(book.studyId, color, study, line, nameOf(line));
      study = done.chapters;
      book.pending = book.pending.filter((own) => own.id !== line.id);
      book.said = done.said;
    }
    book.chapters = study;
    book.readAt = Date.now();
  } catch (error) {
    book.problem = problemOf(error);
    book.why = `${whyNot(error, book.pending.length === 1 ? 'scrivere la linea' : 'scrivere le linee')} ${book.pending.length === 1 ? 'Resta qui.' : 'Restano qui.'}`;
  } finally {
    book.busy = false;
    book.doing = null;
    save(color);
  }
}

/** A name for a chapter when Lichess gave none for the opening: its first moves. */
const nameOf = (line: Line): string => line.sans.slice(0, 6).map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(' ');

/** What an attempt at a line does to its place in the calendar. */
export function recordLine(color: Color, id: string, outcome: Outcome): void {
  const book = books[color];
  book.progress = { ...book.progress, [id]: afterLine(book.progress[id], outcome, todayIs()) };
  save(color);
}

/** The calendar of the lines as a file of "I miei dati" brought it. */
export function takeProgress(color: Color, progress: LineProgress): void {
  books[color].progress = progress;
  save(color);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    for (const color of ['white', 'black'] as const) if (books[color].pending.length > 0) void flushPending(color);
  });
}
