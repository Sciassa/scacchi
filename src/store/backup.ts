/**
 * "I miei dati": the file that carries exercises and progress from one
 * browser to another. Only what this app remembers; the games, the Studies
 * and the puzzles are on Lichess. Pure: reading a file never trusts it.
 */
import type { Color } from 'chessops/types';

import type { LineProgress } from '../openings/drill';
import type { Exercise } from '../train/exercises';
import type { Progress } from '../train/schedule';

export const BACKUP_KIND = 'scacchi-dati';
export const BACKUP_VERSION = 1;

export interface Backup {
  readonly kind: typeof BACKUP_KIND;
  readonly version: number;
  /** Whose data it is: the id on Lichess, or `demo`. */
  readonly owner: string;
  /** When the file was written. */
  readonly at: number;
  readonly exercises: readonly Exercise[];
  /** The calendar of the lines of the repertoire, by colour. The lines themselves are in the Studies. */
  readonly repertoire: Readonly<Record<Color, LineProgress>>;
}

export function makeBackup(owner: string, at: number, exercises: readonly Exercise[], repertoire: Readonly<Record<Color, LineProgress>>): Backup {
  return { kind: BACKUP_KIND, version: BACKUP_VERSION, owner, at, exercises: [...exercises], repertoire: { white: { ...repertoire.white }, black: { ...repertoire.black } } };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length < 400;

function progressOf(raw: unknown): Progress | null {
  if (!isObject(raw)) return null;
  const { level, due, learned, tries } = raw;
  if (!isCount(level) || !isCount(due) || !isCount(tries) || typeof learned !== 'boolean') return null;
  return { level, due, learned, tries };
}

function exerciseOf(raw: unknown): Exercise | null {
  const progress = progressOf(raw);
  if (!progress || !isObject(raw)) return null;
  const { id, fen, best, bestSan, line, played, severity, me, gameId, ply, opponent, at, last } = raw;
  if (![id, fen, best, bestSan, played, gameId].every(isText) || typeof opponent !== 'string') return null;
  if (!Array.isArray(line) || line.length > 60 || !line.every(isText)) return null;
  if ((severity !== 'mistake' && severity !== 'blunder') || (me !== 'white' && me !== 'black')) return null;
  if (!isCount(ply) || typeof at !== 'number' || !Number.isFinite(at)) return null;
  return {
    ...progress,
    id: id as string,
    fen: fen as string,
    best: best as string,
    bestSan: bestSan as string,
    line: line as string[],
    played: played as string,
    severity,
    me,
    gameId: gameId as string,
    ply,
    opponent,
    at,
    ...(isCount(last) ? { last } : {}),
  };
}

function calendarOf(raw: unknown): LineProgress {
  const out: Record<string, Progress> = {};
  if (!isObject(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    const progress = progressOf(value);
    if (progress && isText(id)) out[id] = progress;
  }
  return out;
}

/** Reads a file of "I miei dati". Null if it is not one; rows that are not what they should be are left out. */
export function readBackup(text: string): Backup | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.kind !== BACKUP_KIND || raw.version !== BACKUP_VERSION || !isText(raw.owner)) return null;
  const rows = Array.isArray(raw.exercises) ? raw.exercises : [];
  const exercises = rows.map(exerciseOf).filter((row): row is Exercise => row !== null);
  const repertoire = isObject(raw.repertoire) ? raw.repertoire : {};
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    owner: raw.owner,
    at: typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : 0,
    exercises,
    repertoire: { white: calendarOf(repertoire.white), black: calendarOf(repertoire.black) },
  };
}

/** Of two places in the calendar for the same thing, the one that has been tried more. */
export function further(mine: Progress | undefined, theirs: Progress): boolean {
  return !mine || theirs.tries > mine.tries;
}

/** A calendar with what a file adds to it: a line already here keeps the progress that is further on. */
export function mergeCalendar(mine: LineProgress, theirs: LineProgress): { merged: LineProgress; taken: number } {
  const merged: Record<string, Progress> = { ...mine };
  let taken = 0;
  for (const [id, progress] of Object.entries(theirs)) {
    if (!further(merged[id], progress)) continue;
    merged[id] = progress;
    taken++;
  }
  return { merged, taken };
}

/** The name of the file: whose data, and the day. */
export function backupName(owner: string, at: number): string {
  const day = new Date(at);
  const two = (n: number): string => String(n).padStart(2, '0');
  const safe = owner.replace(/[^a-zA-Z0-9_-]/g, '') || 'scacchi';
  return `scacchi-dati-${safe}-${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}.json`;
}
