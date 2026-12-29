/**
 * What I keep about the openings, in this browser: the ones I starred, how
 * far I am with each (to study, under way, known), my own groups, the lines
 * I brought from the old repertoire, and the calendar of the lines I study.
 * Pure: every change returns a new shelf. Stored per account
 * (`shelf.svelte.ts`) and carried by "I miei dati".
 *
 * An opening here is a family of the catalogue, by its English name: the
 * name Lichess gives it, which does not change with the catalogue.
 */
import type { Color } from 'chessops/types';

import type { Progress } from '../train/schedule';

export type Status = 'todo' | 'doing' | 'known';
export const STATUSES: readonly Status[] = ['todo', 'doing', 'known'];
export const STATUS_NAME: Readonly<Record<Status, string>> = { todo: 'Da studiare', doing: 'In corso', known: 'Le so' };
/** On the card of one opening. */
export const STATUS_ONE: Readonly<Record<Status, string>> = { todo: 'Da studiare', doing: 'In corso', known: 'La so' };

export interface Group {
  readonly id: string;
  readonly name: string;
  /** Families, by their English name. */
  readonly members: readonly string[];
}

/** A line of mine that is not one of the catalogue: today, only what came from the old repertoire. */
export interface OwnLine {
  readonly color: Color;
  readonly ucis: readonly string[];
}

/** The calendar of the lines, by colour; a line is its moves in UCI joined by spaces, as in the old repertoire. */
export type Calendar = Readonly<Record<Color, Readonly<Record<string, Progress>>>>;

/** The three places at the entrance: one opening with White, one against 1. e4, one against 1. d4. */
export const SLOTS = ['white', 'e4', 'd4'] as const;
export type Slot = (typeof SLOTS)[number];

/** The steps an opening is learned by (`course.ts`). */
export const STEP_IDS = ['idea', 'moves', 'replies', 'trap', 'try'] as const;
export type StepId = (typeof STEP_IDS)[number];

/** How far I am with a course: the steps I have done. */
export interface Path {
  readonly done: readonly StepId[];
}

export interface Shelf {
  readonly stars: readonly string[];
  readonly status: Readonly<Record<string, Status>>;
  readonly groups: readonly Group[];
  readonly lines: readonly OwnLine[];
  readonly progress: Calendar;
  /** The course in each place, by its name. */
  readonly slots: Readonly<Partial<Record<Slot, string>>>;
  /** The steps done, by the name of the course. */
  readonly paths: Readonly<Record<string, Path>>;
  /** What I was studying before the places existed has been given its place (`settle`): done once. */
  readonly settled: boolean;
}

export const GROUPS_MAX = 24;
export const GROUP_NAME_MAX = 40;

export const emptyShelf = (): Shelf => ({ stars: [], status: {}, groups: [], lines: [], progress: { white: {}, black: {} }, slots: {}, paths: {}, settled: false });

export const lineId = (ucis: readonly string[]): string => ucis.join(' ');

/* ---------- changes ---------- */

export function toggleStar(shelf: Shelf, family: string): Shelf {
  const stars = shelf.stars.includes(family) ? shelf.stars.filter((name) => name !== family) : [...shelf.stars, family];
  return { ...shelf, stars };
}

/** Sets how far I am with an opening; the same status again takes it away. */
export function setStatus(shelf: Shelf, family: string, status: Status | null): Shelf {
  const next: Record<string, Status> = { ...shelf.status };
  if (status === null || next[family] === status) delete next[family];
  else next[family] = status;
  return { ...shelf, status: next };
}

/** A name as a group keeps it: one line, no spaces around, not too long. */
export const groupName = (typed: string): string => typed.replace(/\s+/g, ' ').trim().slice(0, GROUP_NAME_MAX);

/** Why a name cannot be a group's, in words; null if it can. */
export function nameProblem(shelf: Shelf, typed: string, except: string | null = null): string | null {
  const name = groupName(typed);
  if (name === '') return 'Scrivi un nome.';
  if (shelf.groups.some((group) => group.id !== except && group.name.toLowerCase() === name.toLowerCase())) return 'C’è già un gruppo con questo nome.';
  if (except === null && shelf.groups.length >= GROUPS_MAX) return `Al massimo ${GROUPS_MAX} gruppi.`;
  return null;
}

export function addGroup(shelf: Shelf, typed: string, id: string): Shelf {
  if (nameProblem(shelf, typed) !== null) return shelf;
  return { ...shelf, groups: [...shelf.groups, { id, name: groupName(typed), members: [] }] };
}

export function renameGroup(shelf: Shelf, id: string, typed: string): Shelf {
  if (nameProblem(shelf, typed, id) !== null) return shelf;
  return { ...shelf, groups: shelf.groups.map((group) => (group.id === id ? { ...group, name: groupName(typed) } : group)) };
}

export const removeGroup = (shelf: Shelf, id: string): Shelf => ({ ...shelf, groups: shelf.groups.filter((group) => group.id !== id) });

/** Puts an opening in a group, or takes it out. An opening can be in several. */
export function toggleMember(shelf: Shelf, id: string, family: string): Shelf {
  return {
    ...shelf,
    groups: shelf.groups.map((group) =>
      group.id !== id ? group : { ...group, members: group.members.includes(family) ? group.members.filter((name) => name !== family) : [...group.members, family] },
    ),
  };
}

export function setProgress(shelf: Shelf, color: Color, id: string, progress: Progress): Shelf {
  return { ...shelf, progress: { ...shelf.progress, [color]: { ...shelf.progress[color], [id]: progress } } };
}

/* ---------- the places and the steps ---------- */

/** Puts a course in a place; what was there leaves the place and keeps its steps. */
export function place(shelf: Shelf, slot: Slot, name: string): Shelf {
  if (shelf.slots[slot] === name) return shelf;
  return { ...shelf, slots: { ...shelf.slots, [slot]: name } };
}

/** Empties a place: the course keeps its steps, and is found again among mine. */
export function vacate(shelf: Shelf, slot: Slot): Shelf {
  if (shelf.slots[slot] === undefined) return shelf;
  const slots = { ...shelf.slots };
  delete slots[slot];
  return { ...shelf, slots };
}

/** A step of a course is done. Done twice, it changes nothing. */
export function markStep(shelf: Shelf, name: string, step: StepId): Shelf {
  const done = shelf.paths[name]?.done ?? [];
  if (done.includes(step)) return shelf;
  return { ...shelf, paths: { ...shelf.paths, [name]: { done: STEP_IDS.filter((id) => id === step || done.includes(id)) } } };
}

/** What is known of an opening I was already studying, for `settle`. */
export interface Studied {
  readonly name: string;
  /** The place it would have; null for one that has none. */
  readonly slot: Slot | null;
  /** How many times I have gone through its lines, with the side it is played with. */
  readonly tries: number;
}

/**
 * Gives a place and the steps they deserve to the openings I was studying
 * before the places existed. One I marked «Le so» has every step done; one
 * whose line I have played has seen its idea and played its moves; one only
 * marked «In corso» starts from the first step. In each place goes the one
 * I am furthest with, then the one I played most. Nothing is taken away:
 * stars, statuses, groups, lines and calendar stay as they are, and a place
 * already taken is left alone. Done once (`settled`).
 */
export function settle(shelf: Shelf, studied: readonly Studied[]): Shelf {
  if (shelf.settled) return shelf;
  const paths: Record<string, Path> = { ...shelf.paths };
  const slots: Partial<Record<Slot, string>> = { ...shelf.slots };
  const rank = (entry: Studied): number => (shelf.status[entry.name] === 'known' ? 2 : entry.tries > 0 ? 1 : 0);
  const mine = studied.filter((entry) => entry.tries > 0 || shelf.status[entry.name] === 'doing' || shelf.status[entry.name] === 'known');
  for (const entry of mine) {
    const before = paths[entry.name]?.done ?? [];
    const earned: readonly StepId[] = rank(entry) === 2 ? STEP_IDS : rank(entry) === 1 ? ['idea', 'moves'] : [];
    const done = STEP_IDS.filter((id) => before.includes(id) || earned.includes(id));
    if (done.length > 0) paths[entry.name] = { done };
  }
  for (const slot of SLOTS) {
    if (slots[slot] !== undefined) continue;
    const best = mine.filter((entry) => entry.slot === slot).sort((a, b) => rank(b) - rank(a) || b.tries - a.tries || (a.name < b.name ? -1 : 1))[0];
    if (best) slots[slot] = best.name;
  }
  return { ...shelf, slots, paths, settled: true };
}

/* ---------- reading ---------- */

export const withStatus = (shelf: Shelf, status: Status): string[] => Object.keys(shelf.status).filter((family) => shelf.status[family] === status);

export interface DueLine {
  readonly color: Color;
  readonly id: string;
  readonly ucis: readonly string[];
  readonly progress: Progress;
}

/** The lines that come back today: met before, not learned, and due. The longest overdue first. */
export function dueLines(shelf: Shelf, today: number): DueLine[] {
  const due: DueLine[] = [];
  for (const color of ['white', 'black'] as const) {
    for (const [id, progress] of Object.entries(shelf.progress[color])) {
      if (progress.tries > 0 && !progress.learned && progress.due <= today) due.push({ color, id, ucis: id.split(' '), progress });
    }
  }
  return due.sort((a, b) => a.progress.due - b.progress.due || (a.id < b.id ? -1 : 1));
}

/** How many lines come back on a day. */
export function comingLines(shelf: Shelf, day: number): number {
  let n = 0;
  for (const color of ['white', 'black'] as const) for (const progress of Object.values(shelf.progress[color])) if (!progress.learned && progress.tries > 0 && progress.due === day) n++;
  return n;
}

/* ---------- from the old repertoire ---------- */

export interface OldRepertoire {
  readonly color: Color;
  /** The lines the copy of the Study held, as moves in UCI. */
  readonly lines: readonly (readonly string[])[];
  readonly progress: Readonly<Record<string, Progress>>;
}

/**
 * Brings the old repertoire in: each line stays, as a line of mine, with
 * its place in the calendar; the opening it belongs to (`familyOf`) becomes
 * "In corso", unless I had already said something else about it. Nothing
 * that is already on the shelf is lost; done twice, it changes nothing.
 */
export function takeRepertoire(shelf: Shelf, old: OldRepertoire, familyOf: (ucis: readonly string[]) => string | null): Shelf {
  const lines = [...shelf.lines];
  const status: Record<string, Status> = { ...shelf.status };
  const calendar: Record<string, Progress> = { ...shelf.progress[old.color] };
  for (const ucis of old.lines) {
    if (ucis.length === 0) continue;
    const id = lineId(ucis);
    if (!lines.some((line) => line.color === old.color && lineId(line.ucis) === id)) lines.push({ color: old.color, ucis: [...ucis] });
    const family = familyOf(ucis);
    if (family && status[family] === undefined) status[family] = 'doing';
  }
  for (const [id, progress] of Object.entries(old.progress)) {
    const mine = calendar[id];
    if (!mine || progress.tries > mine.tries) calendar[id] = progress;
  }
  return { ...shelf, lines, status, progress: { ...shelf.progress, [old.color]: calendar } };
}

/* ---------- a file, or what the archive holds: never trusted ---------- */

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isName = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length < 200;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

function progressOf(raw: unknown): Progress | null {
  if (!isObject(raw)) return null;
  const { level, due, learned, tries } = raw;
  if (!isCount(level) || !isCount(due) || !isCount(tries) || typeof learned !== 'boolean') return null;
  return { level, due, learned, tries };
}

function calendarOf(raw: unknown): Record<string, Progress> {
  const out: Record<string, Progress> = {};
  if (!isObject(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    const progress = progressOf(value);
    if (progress && id.length < 400 && id.split(' ').every((uci) => UCI.test(uci))) out[id] = progress;
  }
  return out;
}

/** A shelf from anything: what is not what it should be is left out. */
export function readShelf(raw: unknown): Shelf {
  if (!isObject(raw)) return emptyShelf();
  const stars = Array.isArray(raw.stars) ? [...new Set(raw.stars.filter(isName))] : [];
  const status: Record<string, Status> = {};
  if (isObject(raw.status)) for (const [family, value] of Object.entries(raw.status)) if (isName(family) && STATUSES.includes(value as Status)) status[family] = value as Status;
  const groups: Group[] = [];
  if (Array.isArray(raw.groups)) {
    for (const row of raw.groups.slice(0, GROUPS_MAX)) {
      if (!isObject(row) || !isName(row.id) || !isName(row.name) || groups.some((group) => group.id === row.id)) continue;
      groups.push({ id: row.id, name: groupName(row.name), members: Array.isArray(row.members) ? [...new Set(row.members.filter(isName))] : [] });
    }
  }
  const lines: OwnLine[] = [];
  if (Array.isArray(raw.lines)) {
    for (const row of raw.lines.slice(0, 2000)) {
      if (!isObject(row) || (row.color !== 'white' && row.color !== 'black') || !Array.isArray(row.ucis) || row.ucis.length === 0 || row.ucis.length > 80) continue;
      if (!row.ucis.every((uci) => typeof uci === 'string' && UCI.test(uci))) continue;
      lines.push({ color: row.color, ucis: row.ucis as string[] });
    }
  }
  const progress = isObject(raw.progress) ? raw.progress : {};
  const slots: Partial<Record<Slot, string>> = {};
  if (isObject(raw.slots)) for (const slot of SLOTS) if (isName(raw.slots[slot])) slots[slot] = raw.slots[slot];
  const paths: Record<string, Path> = {};
  if (isObject(raw.paths)) {
    for (const [name, value] of Object.entries(raw.paths).slice(0, 500)) {
      if (!isName(name) || !isObject(value) || !Array.isArray(value.done)) continue;
      const done = STEP_IDS.filter((id) => (value.done as unknown[]).includes(id));
      if (done.length > 0) paths[name] = { done };
    }
  }
  return { stars, status, groups, lines, progress: { white: calendarOf(progress.white), black: calendarOf(progress.black) }, slots, paths, settled: raw.settled === true };
}

/**
 * A shelf with what a file adds to it. Nothing is taken away: stars and
 * members are joined, a status of mine stays, a group of the same name is
 * the same group, and of two places in the calendar the one tried more wins.
 */
export function mergeShelf(mine: Shelf, theirs: Shelf): { merged: Shelf; taken: number } {
  let taken = 0;
  const stars = [...mine.stars];
  for (const family of theirs.stars) {
    if (stars.includes(family)) continue;
    stars.push(family);
    taken++;
  }
  const status: Record<string, Status> = { ...mine.status };
  for (const [family, value] of Object.entries(theirs.status)) {
    if (status[family] !== undefined) continue;
    status[family] = value;
    taken++;
  }
  const groups = mine.groups.map((group) => ({ ...group, members: [...group.members] }));
  for (const group of theirs.groups) {
    let held = groups.find((own) => own.id === group.id || own.name.toLowerCase() === group.name.toLowerCase());
    if (!held) {
      if (groups.length >= GROUPS_MAX) continue;
      groups.push((held = { id: group.id, name: group.name, members: [] }));
      taken++;
    }
    for (const family of group.members) {
      if (held.members.includes(family)) continue;
      held.members.push(family);
      taken++;
    }
  }
  const lines = [...mine.lines];
  for (const line of theirs.lines) {
    if (lines.some((own) => own.color === line.color && lineId(own.ucis) === lineId(line.ucis))) continue;
    lines.push(line);
    taken++;
  }
  const progress = { white: { ...mine.progress.white }, black: { ...mine.progress.black } };
  for (const color of ['white', 'black'] as const) {
    for (const [id, theirsAt] of Object.entries(theirs.progress[color])) {
      const mineAt = progress[color][id];
      if (mineAt && theirsAt.tries <= mineAt.tries) continue;
      progress[color][id] = theirsAt;
      taken++;
    }
  }
  // A place of mine stays mine; an empty one takes theirs. Of the steps, every one that either has done.
  const slots: Partial<Record<Slot, string>> = { ...mine.slots };
  for (const slot of SLOTS) {
    const name = theirs.slots[slot];
    if (name === undefined || slots[slot] !== undefined) continue;
    slots[slot] = name;
    taken++;
  }
  const paths: Record<string, Path> = { ...mine.paths };
  for (const [name, path] of Object.entries(theirs.paths)) {
    const held = paths[name]?.done ?? [];
    const done = STEP_IDS.filter((id) => held.includes(id) || path.done.includes(id));
    if (done.length === held.length) continue;
    paths[name] = { done };
    taken += done.length - held.length;
  }
  return { merged: { stars, status, groups, lines, progress, slots, paths, settled: mine.settled || theirs.settled }, taken };
}

/** Is there anything on it? */
export const shelfSize = (shelf: Shelf): number =>
  shelf.stars.length +
  Object.keys(shelf.status).length +
  shelf.groups.length +
  shelf.lines.length +
  Object.keys(shelf.progress.white).length +
  Object.keys(shelf.progress.black).length +
  Object.keys(shelf.slots).length +
  Object.keys(shelf.paths).length;
