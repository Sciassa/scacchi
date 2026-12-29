/**
 * My shelf, kept in this browser for who is using it: stars, how far I am
 * with each opening, my groups, the lines I study and their calendar. It
 * never goes to Lichess; it travels with "I miei dati" in Aspetto.
 */
import { onDatabaseChange, recall, remember } from '../store/db';
import type { Outcome, Progress } from '../train/schedule';
import { after, fresh, todayIs } from '../train/schedule';
import { deepest, keysOfLine, type Catalogue } from './catalogue';
import type { Color } from './lines';
import { dueLines, emptyShelf, lineId, mergeShelf, readShelf, setProgress, settle, takeRepertoire, type DueLine, type OldRepertoire, type Shelf, type Studied } from './shelf';

const KEY = 'openings:shelf';
/** Where the repertoire was kept while it lived in a Study of Lichess. */
const OLD_KEY: Readonly<Record<Color, string>> = { white: 'repertoire:white', black: 'repertoire:black' };
/** Set once the old repertoire has been brought to the shelf: its copies stay where they were, and are not read again. */
const BROUGHT = 'openings:brought';

let shelf = $state.raw<Shelf>(emptyShelf());
let ready = $state(false);
/** Lines of the old repertoire still to be brought here: they need the catalogue, to know which opening each one is. */
let old = $state.raw<OldRepertoire[]>([]);

export const shelves = {
  get now(): Shelf {
    return shelf;
  },
  /** Read from this browser: an empty shelf is really empty. */
  get ready(): boolean {
    return ready;
  },
  /** The old repertoire is waiting for the catalogue. */
  get waiting(): boolean {
    return old.length > 0;
  },
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the copy of a Study held: the moves of its lines, and their calendar. Read without trusting it. */
function oldCopy(color: Color, raw: unknown): OldRepertoire | null {
  if (!isObject(raw)) return null;
  const lines: string[][] = [];
  const take = (line: unknown): void => {
    if (isObject(line) && Array.isArray(line.ucis) && line.ucis.length > 0 && line.ucis.every((uci) => typeof uci === 'string')) lines.push(line.ucis as string[]);
  };
  if (Array.isArray(raw.chapters)) for (const chapter of raw.chapters) if (isObject(chapter) && Array.isArray(chapter.lines)) chapter.lines.forEach(take);
  if (Array.isArray(raw.pending)) raw.pending.forEach(take);
  const calendar = readShelf({ progress: { [color]: raw.progress } }).progress[color];
  if (lines.length === 0 && Object.keys(calendar).length === 0) return null;
  return { color, lines, progress: calendar };
}

let opening: Promise<void> | null = null;
/** Changes when the archive becomes somebody else's: what was being read belongs to the one before. */
let epoch = 0;
/** Reads the shelf of who is using the app. Safe to call often. */
export function openShelf(): Promise<void> {
  opening ??= (async () => {
    const mine = epoch;
    const [kept, white, black, brought] = await Promise.all([recall<unknown>(KEY), recall<unknown>(OLD_KEY.white), recall<unknown>(OLD_KEY.black), recall<unknown>(BROUGHT)]).catch(() => [undefined, undefined, undefined, undefined]);
    if (mine !== epoch) return;
    let read = readShelf(kept);
    old = brought === true ? [] : [oldCopy('white', white), oldCopy('black', black)].filter((copy): copy is OldRepertoire => copy !== null);
    // Their lines and their calendar count at once: the bar and Allenati say what comes back today even
    // before the catalogue is opened. Which opening each line is, only the catalogue can tell (`bringRepertoire`).
    for (const copy of old) read = takeRepertoire(read, copy, () => null);
    shelf = read;
    ready = true;
  })();
  return opening;
}
onDatabaseChange(() => {
  epoch++;
  opening = null;
  shelf = emptyShelf();
  old = [];
  ready = false;
  void openShelf();
});

function save(): void {
  void remember(KEY, shelf).catch(() => {});
}

/** Changes the shelf and writes it down. */
export function change(next: (shelf: Shelf) => Shelf): void {
  const changed = next(shelf);
  if (changed === shelf) return;
  shelf = changed;
  save();
}

/** The family of the catalogue a line of moves belongs to: the deepest named opening it passes through. */
export const familyOfLine = (catalogue: Catalogue, ucis: readonly string[]): string | null => deepest(catalogue, keysOfLine(ucis))?.family ?? null;

/**
 * The lines of the repertoire that lived in a Study come to the shelf: each
 * opening they belong to is "In corso", and their calendar is kept as it was.
 * Done once, when the catalogue is there to name them.
 */
export function bringRepertoire(catalogue: Catalogue): number {
  if (!ready || old.length === 0) return 0;
  let next = shelf;
  let lines = 0;
  for (const copy of old) {
    next = takeRepertoire(next, copy, (ucis) => familyOfLine(catalogue, ucis));
    lines += copy.lines.length;
  }
  old = [];
  shelf = next;
  save();
  void remember(BROUGHT, true).catch(() => {});
  return lines;
}

/**
 * The openings I was studying before the three places existed find their
 * place and the steps they deserve (`settle`): once, when the catalogue can
 * say which opening each line is. `studied` is asked only if it is needed.
 */
export function settleShelf(studied: (shelf: Shelf) => readonly Studied[]): void {
  if (!ready || shelf.settled || old.length > 0) return;
  change((now) => settle(now, studied(now)));
}

/** The lines that come back today, the ones due longest first. */
export const linesDue = (today = todayIs()): DueLine[] => dueLines(shelf, today);

/** A line has been studied: its place in the calendar of Allenati. */
export function recordLine(color: Color, ucis: readonly string[], outcome: Outcome, today = todayIs()): Progress {
  const id = lineId(ucis);
  const next = after(shelf.progress[color][id] ?? fresh(today), outcome, today);
  change((now) => setProgress(now, color, id, next));
  return next;
}

/** What a file of "I miei dati" adds. Nothing is ever taken away. */
export async function takeShelf(theirs: Shelf): Promise<number> {
  await openShelf();
  const { merged, taken } = mergeShelf(shelf, theirs);
  if (taken > 0) change(() => merged);
  return taken;
}
