/**
 * The games of before. When the app is still, the engine analyses the last
 * twenty games that nobody has analysed, one at a time and with one worker:
 * so the errors to train on are there without opening each game.
 *
 * Nothing here decides whether an engine may exist: a game is only put in
 * the queue (`analyse`), and the queue asks `assistance` before creating a
 * worker and before every position, like for any other game. During a game,
 * with the state unknown, during a search and with correspondence nothing
 * starts and what was running stops.
 */
import { untrack } from 'svelte';

import { allowed } from '../play/assistance.svelte';
import { archive, storedGame } from '../review/archive.svelte';

import { allowBackground, analyse, engine, engineBusy, needsAnalysis } from './analysis.svelte';
import { onPhone } from './pool';

const KEY = 'scacchi:motore';
/** How many of the last games are looked at. */
export const LAST = 20;
/** The app is still when nothing has been pressed, moved or typed for this long. */
const STILL = 20_000;

function read(): boolean {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved && typeof saved === 'object' && typeof (saved as { old?: unknown }).old === 'boolean') return (saved as { old: boolean }).old;
  } catch {
    // Storage blocked or unreadable: the default.
  }
  // On at first, off on a phone: there the battery matters more.
  return !onPhone();
}

/** The switch in Aspetto. */
export const old = $state({ on: read() });

export function setOld(on: boolean): void {
  old.on = on;
  try {
    localStorage.setItem(KEY, JSON.stringify({ old: on }));
  } catch {
    // Not kept: it holds until the page is closed.
  }
}

/** The games tried in this visit, by id: one that cannot be analysed is not tried for ever. */
const tried: Record<string, true> = {};

/** The next of the last twenty games that nobody has analysed. */
export const nextOld = (list: readonly { readonly id: string; readonly analysed: boolean; readonly plies: number }[], skip: Readonly<Record<string, true>>): string | null =>
  list.slice(0, LAST).find((game) => !game.analysed && game.plies >= 2 && !skip[game.id])?.id ?? null;

let started = false;
/** Call once. */
export function startOld(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let picking = false;

  const pick = async (): Promise<void> => {
    if (picking || !old.on || !archive.ready || !allowed('engine') || engineBusy()) return;
    const id = nextOld(archive.list, tried);
    if (!id) return;
    picking = true;
    tried[id] = true;
    const game = await storedGame(id).catch(() => null);
    picking = false;
    // The answer may have changed while reading: the queue asks again anyway, before anything exists.
    if (game && needsAnalysis(game) && old.on && allowed('engine')) analyse(game, true);
    else wait();
  };
  const wait = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void pick(), STILL);
  };
  for (const type of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(type, wait, { passive: true, capture: true });

  $effect.root(() => {
    $effect(() => {
      allowBackground(old.on);
    });
    // Whenever something changes (a game analysed, games arrived, a game over) the wait starts again.
    $effect(() => {
      void old.on;
      void archive.ready;
      void archive.list.length;
      void allowed('engine');
      void Object.values(engine.jobs).map((view) => view.stage);
      untrack(wait);
    });
  });
}
