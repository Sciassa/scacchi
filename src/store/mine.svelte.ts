/**
 * "I miei dati": what this browser remembers about my training goes to a
 * file, comes back from one, or is deleted. Nothing here talks to Lichess,
 * and nothing on Lichess is touched.
 */
import { inDemo, who } from '../lichess/who.svelte';
import { shelfSize } from '../openings/shelf';
import { openShelf, shelves, takeShelf } from '../openings/shelf.svelte';
import { exportExercises, importExercises } from '../train/store.svelte';
import { flush, supply } from '../train/supply.svelte';
import { backupName, makeBackup, readBackup, type Backup } from './backup';
import { database, databaseEmptied } from './db';

/**
 * Whose data a file holds. The demo has a name no account of Lichess can
 * have, so its example progress never ends up in a real archive.
 */
export const DEMO_OWNER = '(demo)';
const owner = (): string => (inDemo() ? DEMO_OWNER : who().id);

/** What is in this browser, as it would be written to the file. */
export async function currentBackup(now = Date.now()): Promise<Backup> {
  await openShelf();
  return makeBackup(owner(), now, exportExercises(), shelves.now);
}

/** Writes the file and hands it to the browser, which saves it where downloads go. */
export async function exportMine(): Promise<{ exercises: number; openings: number }> {
  const backup = await currentBackup();
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = backupName(backup.owner, backup.at);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { exercises: backup.exercises.length, openings: shelfSize(backup.shelf) };
}

export type Imported =
  /** Not a file of this app. */
  | { readonly ok: false; readonly why: 'unreadable' }
  /** Somebody else's data: the games behind it are not mine. */
  | { readonly ok: false; readonly why: 'owner'; readonly owner: string }
  | { readonly ok: true; readonly exercises: number; readonly openings: number };

/** Takes what a file has and this browser has not, or has less far on. Nothing is ever taken away. */
export async function importMine(text: string): Promise<Imported> {
  const backup = readBackup(text);
  if (!backup) return { ok: false, why: 'unreadable' };
  if (backup.owner !== owner()) return { ok: false, why: 'owner', owner: backup.owner };
  const exercises = await importExercises(backup.exercises);
  const openings = await takeShelf(backup.shelf);
  return { ok: true, exercises, openings };
}

/**
 * Deletes what this browser keeps for who is using it: downloaded games,
 * exercises and their calendar, the shelf of the openings, saved answers.
 * The account and the games on Lichess stay as they are, and so do the
 * choices of Aspetto.
 */
export async function deleteMine(): Promise<{ unsent: number }> {
  // A puzzle result still waiting for the network is given one more chance to leave.
  await flush().catch(() => {});
  // Those that could not leave are deleted with the rest: how many is told, not hidden.
  const unsent = supply.waiting;
  await (await database()).wipe();
  databaseEmptied();
  return { unsent };
}
