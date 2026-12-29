/**
 * My exercises: the positions made from my errors, with their place in the
 * calendar. They live in this browser (`exercises` in the archive) and are
 * made again from the stored games whenever new ones arrive.
 */
import { allGames, onGamesStored } from '../review/archive.svelte';
import { onDatabaseChange, table } from '../store/db';
import { knownIds, newExercises, regrade, type Exercise } from './exercises';
import { after, isDue, todayIs, type Outcome } from './schedule';

let list = $state.raw<Exercise[]>([]);
let ready = $state(false);
/** The local day: read again when the page comes back, so that midnight is noticed. */
let day = $state(todayIs());
let epoch = 0;
/** The stored exercises were read: games can be turned into new ones. */
let loaded = false;

const exercises = () => table<'exercises', Exercise>('exercises');

export const training = {
  /** The exercises were read from this browser: an empty list is really empty. */
  get ready(): boolean {
    return ready;
  },
  get list(): readonly Exercise[] {
    return list;
  },
  get today(): number {
    return day;
  },
};

export function refreshDay(): number {
  const now = todayIs();
  if (now !== day) day = now;
  return day;
}

/** Attempted before and due again, the longest overdue first. */
export const dueOnes = (all: readonly Exercise[] = list, today = day): Exercise[] => all.filter((e) => e.tries > 0 && isDue(e, today)).sort((a, b) => a.due - b.due || a.at - b.at);
/** Never attempted, from the newest games first. */
export const newOnes = (all: readonly Exercise[] = list): Exercise[] => all.filter((e) => e.tries === 0).sort((a, b) => b.at - a.at || a.ply - b.ply);
export const learnedOnes = (all: readonly Exercise[] = list): Exercise[] => all.filter((e) => e.learned);
/** How many come back on a given day. */
export const comingOn = (target: number, all: readonly Exercise[] = list): number => all.filter((e) => !e.learned && e.tries > 0 && e.due === target).length;

let harvesting: Promise<void> = Promise.resolve();
/** Makes exercises from the games that have none yet. */
export function harvest(): Promise<void> {
  const mine = epoch;
  harvesting = harvesting.then(async () => {
    if (!loaded || mine !== epoch) return;
    const games = await allGames();
    if (mine !== epoch) return;
    // The labels of today first: an exercise made with the labels of before keeps its calendar and takes the new gravity.
    const { changed, gone } = regrade(list, games);
    const kept = list.filter((exercise) => !gone.includes(exercise.id)).map((exercise) => changed.find((other) => other.id === exercise.id) ?? exercise);
    const fresh = newExercises(games, knownIds(kept), refreshDay());
    if (fresh.length === 0 && changed.length === 0 && gone.length === 0) return;
    list = [...kept, ...fresh];
    const store = await exercises();
    await store.putAll([...changed, ...fresh]).catch(() => {});
    for (const id of gone) await store.delete(id).catch(() => {});
  });
  return harvesting;
}

/** Reads what this browser has. Called at start and whenever the owner changes. */
export async function openTraining(): Promise<void> {
  const mine = ++epoch;
  ready = false;
  loaded = false;
  list = [];
  const rows = await exercises()
    .then((store) => store.all())
    .catch((): Exercise[] => []);
  if (mine !== epoch) return;
  list = rows;
  loaded = true;
  refreshDay();
  // Ready only when the games already here have given their exercises: an empty list is then really empty.
  await harvest();
  if (mine === epoch) ready = true;
}

/** What an attempt does to an exercise: its new place in the calendar, stored. */
export async function record(id: string, outcome: Outcome): Promise<Exercise | null> {
  const found = list.find((e) => e.id === id);
  if (!found) return null;
  const today = refreshDay();
  const next: Exercise = { ...found, ...after(found, outcome, today), last: today };
  list = list.map((e) => (e.id === id ? next : e));
  await (await exercises()).put(next).catch(() => {});
  return next;
}

/** Everything, for the file of "I miei dati". */
export const exportExercises = (): Exercise[] => [...list];

/** Takes exercises from a file: a position already here keeps the progress that is further on. */
export async function importExercises(rows: readonly Exercise[]): Promise<number> {
  const byId: Record<string, Exercise> = {};
  for (const mine of list) byId[mine.id] = mine;
  let taken = 0;
  for (const row of rows) {
    const mine = byId[row.id];
    if (mine && mine.tries >= row.tries) continue;
    byId[row.id] = row;
    taken++;
  }
  list = Object.values(byId);
  await (await exercises()).putAll(list).catch(() => {});
  return taken;
}

onDatabaseChange(() => void openTraining());
onGamesStored(() => void harvest());
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void refreshDay());
