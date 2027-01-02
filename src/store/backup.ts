/**
 * "I miei dati": the file that carries exercises, the shelf of the openings
 * and progress from one browser to another. Only what this app remembers;
 * the games and the puzzles are on Lichess. Pure: reading a file never
 * trusts it.
 *
 * Version 1 held the calendar of the repertoire, when its lines lived in a
 * Study of Lichess: such a file is still read, and its calendar becomes the
 * calendar of the shelf (a line is its moves, so nothing else is needed).
 *
 * The favourite clocks of Gioca came later and did not need a new version:
 * a file without them is a file of before, and brings none. The same for
 * the colours of the pieces: they are in the file only when a pair was
 * chosen, and «Classico» is their absence.
 */
import { tintOf, type PieceTint } from '../board/tint';
import { emptyShelf, readShelf, type Shelf } from '../openings/shelf';
import { sanitizeFavourites } from '../play/options';
import type { Exercise } from '../train/exercises';
import type { Progress } from '../train/schedule';

export const BACKUP_KIND = 'scacchi-dati';
export const BACKUP_VERSION = 2;

export interface Backup {
  readonly kind: typeof BACKUP_KIND;
  readonly version: number;
  /** Whose data it is: the id on Lichess, or `demo`. */
  readonly owner: string;
  /** When the file was written. */
  readonly at: number;
  readonly exercises: readonly Exercise[];
  /** Stars, how far I am with each opening, my groups, my lines and their calendar. */
  readonly shelf: Shelf;
  /** My favourite clocks, "10+0": four at most. Missing in a file written before they existed. */
  readonly favourites?: readonly string[];
  /** The colours chosen for the pieces. Missing for «Classico», and in a file written before they existed. */
  readonly pieces?: PieceTint;
}

const HEX = /^#[0-9a-f]{6}$/i;
/** A pair of colours as a file states it, put right the way the preferences do; nothing if it is not one. */
function tintFrom(raw: unknown): PieceTint | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { light, dark } = raw as Record<string, unknown>;
  return typeof light === 'string' && typeof dark === 'string' && HEX.test(light) && HEX.test(dark) ? tintOf(light, dark) : null;
}

export function makeBackup(owner: string, at: number, exercises: readonly Exercise[], shelf: Shelf, favourites?: readonly string[], pieces?: PieceTint | null): Backup {
  const tint = tintFrom(pieces);
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    owner,
    at,
    exercises: [...exercises],
    shelf: readShelf(JSON.parse(JSON.stringify(shelf))),
    ...(favourites ? { favourites: sanitizeFavourites(favourites) } : {}),
    ...(tint ? { pieces: tint } : {}),
  };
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

/** Reads a file of "I miei dati". Null if it is not one; rows that are not what they should be are left out. */
export function readBackup(text: string): Backup | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.kind !== BACKUP_KIND || (raw.version !== 1 && raw.version !== BACKUP_VERSION) || !isText(raw.owner)) return null;
  const rows = Array.isArray(raw.exercises) ? raw.exercises : [];
  const exercises = rows.map(exerciseOf).filter((row): row is Exercise => row !== null);
  // A file of before: only the calendar of the repertoire, by colour.
  const shelf = raw.version === 1 ? { ...emptyShelf(), progress: readShelf({ progress: raw.repertoire }).progress } : readShelf(raw.shelf);
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    owner: raw.owner,
    at: typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : 0,
    exercises,
    shelf,
    ...(Array.isArray(raw.favourites) ? { favourites: sanitizeFavourites(raw.favourites) } : {}),
    ...(tintFrom(raw.pieces) ? { pieces: tintFrom(raw.pieces)! } : {}),
  };
}

/** Of two places in the calendar for the same thing, the one that has been tried more. */
export function further(mine: Progress | undefined, theirs: Progress): boolean {
  return !mine || theirs.tries > mine.tries;
}

/** The name of the file: whose data, and the day. */
export function backupName(owner: string, at: number): string {
  const day = new Date(at);
  const two = (n: number): string => String(n).padStart(2, '0');
  const safe = owner.replace(/[^a-zA-Z0-9_-]/g, '') || 'scacchi';
  return `scacchi-dati-${safe}-${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}.json`;
}
