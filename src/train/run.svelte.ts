/**
 * A run through positions: today's session, only my errors, or only
 * puzzles. It lives here and not in the screen, because the screen can be
 * taken away (a game begins, the state of Lichess becomes unknown) and must
 * find the run where it was.
 */
import type { MoveKind } from '../board/kinds';
import type { Exercise } from './exercises';
import { type Outcome } from './schedule';
import { itemId, itemsOf, planSession, SESSION_MAX, type Item, type Tally } from './session';
import { pauseLeft } from '../lichess/http.svelte';
import { archive, storedGame, syncGames } from '../review/archive.svelte';
import { phasesOf } from '../review/summary';
import type { Phase } from '../review/game';
import { notePuzzles, PHASE_WORDS, phaseErrors } from './phases.svelte';
import { dueOnes, harvest, newOnes, record, refreshDay, training } from './store.svelte';
import { finish, PHASE_THEMES, prepare, prepareTheme, puzzlesAllowed, ready, supply, themedOnes, type PhaseTheme } from './supply.svelte';

export type Mode = 'sessione' | 'errori' | 'puzzle';
export const MODES: readonly Mode[] = ['sessione', 'errori', 'puzzle'];

export interface Done {
  readonly item: Item;
  readonly outcome: Outcome;
  /** The label earned, if any. */
  readonly label: MoveKind | null;
  /** For my errors: the day it comes back. */
  readonly due?: number;
  readonly learned?: boolean;
}

let mode = $state<Mode | null>(null);
let items = $state.raw<Item[]>([]);
let done = $state.raw<Done[]>([]);
let day = 0;
/** What the run is about when it is not everything, as its address says it (`aboutOf`). */
let source = $state('');

/**
 * What a run is about, from the rest of its address:
 *
 *   errori/{partita}                  my errors of one game
 *   errori/{partita}/{fase}           those of one phase of it
 *   puzzle/{mediogioco|finale}/{partita}   puzzles of Lichess on a phase, asked for from that game
 */
export interface About {
  /** The game it comes from: where to go back to. */
  readonly game: string;
  readonly phase?: Phase;
  readonly theme?: PhaseTheme;
}
export function aboutOf(wanted: Mode, from: string): About | null {
  const [first = '', second = ''] = from.split('/');
  if (wanted === 'errori' && first) return { game: first, ...(PHASE_WORDS[second] ? { phase: PHASE_WORDS[second] } : {}) };
  const theme = PHASE_WORDS[first];
  if (wanted === 'puzzle' && theme && (PHASE_THEMES as readonly string[]).includes(theme)) return { game: second, theme: theme as PhaseTheme };
  return null;
}

export const run = {
  get mode(): Mode | null {
    return mode;
  },
  get from(): string {
    return source;
  },
  get items(): readonly Item[] {
    return items;
  },
  get done(): readonly Done[] {
    return done;
  },
  /** The position on the board, or null when the run is over. */
  get current(): Item | null {
    return items[done.length] ?? null;
  },
  /** The two that follow: shown beside the board, without a word about them. */
  get next(): readonly Item[] {
    return items.slice(done.length + 1, done.length + 3);
  },
  get finished(): boolean {
    return mode !== null && done.length >= items.length;
  },
};

/** My errors of one game that are still to be learned, in the order they were made. */
export const errorsOf = (gameId: string, all: readonly Exercise[] = training.list): Exercise[] => all.filter((e) => e.gameId === gameId && !e.learned).sort((a, b) => a.ply - b.ply);

/** Where the phases of the games asked about begin and end: read once from the archive (`knowGame`). */
const ranges: Record<string, ReturnType<typeof phasesOf>> = {};
/** Reads the game a run is about, when it names one phase of it: its errors are those between two plies. */
export async function knowGame(wanted: Mode, from: string): Promise<void> {
  const about = aboutOf(wanted, from);
  if (!about?.phase || ranges[about.game]) return;
  const game = await storedGame(about.game).catch(() => null);
  if (game) ranges[game.id] = phasesOf(game);
}

/** My errors a run about a game holds: all those of the game still to learn, or those of one phase of it. */
function errorsAbout(about: About): Exercise[] {
  const range = about.phase ? ranges[about.game]?.find((found) => found.id === about.phase) : undefined;
  if (!about.phase) return errorsOf(about.game);
  return phaseErrors(about.game, range, training.list, refreshDay()).all.filter((exercise) => !exercise.learned);
}

/** The items a mode would hold right now. `from` narrows it to what its address names (`aboutOf`). */
export function itemsFor(wanted: Mode, from = ''): Item[] {
  const today = refreshDay();
  const angle = supply.angle || 'mix';
  const about = aboutOf(wanted, from);
  if (wanted === 'puzzle' && about?.theme) return themedOnes(about.theme).map((puzzle): Item => ({ kind: 'puzzle', puzzle, angle: about.theme! }));
  if (wanted === 'puzzle') return ready().slice(0, SESSION_MAX).map((puzzle): Item => ({ kind: 'puzzle', puzzle, angle }));
  if (wanted === 'errori') return (about ? errorsAbout(about) : [...dueOnes(), ...newOnes()]).slice(0, SESSION_MAX).map((exercise): Item => ({ kind: 'error', exercise }));
  return itemsOf(planSession(training.list, today, puzzlesAllowed()), ready(), angle);
}

/** Starts a run, or goes on with the one of the same kind that was left half way. */
export function begin(wanted: Mode, from = ''): void {
  const about = aboutOf(wanted, from) ? from : '';
  if (mode === wanted && source === about && !run.finished && day === refreshDay() && items.length > 0) return;
  mode = wanted;
  source = about;
  day = refreshDay();
  items = itemsFor(wanted, about);
  done = [];
}

/** Puzzles that arrived after the run began take the places still free. */
export function topUp(): void {
  // A run about one phase holds the puzzles asked for it, and no more.
  if ((mode !== 'sessione' && mode !== 'puzzle') || source) return;
  const wanted = itemsFor(mode);
  const have = items.map(itemId);
  const room = (mode === 'puzzle' ? SESSION_MAX : wanted.length) - items.length;
  if (room <= 0) return;
  const extra = wanted.filter((item) => item.kind === 'puzzle' && !have.includes(itemId(item))).slice(0, room);
  if (extra.length > 0) items = [...items, ...extra];
}

/** The position on the board is done: remembered, told to Lichess if it is a puzzle, and the next one comes. */
export function complete(outcome: Outcome, label: MoveKind | null): void {
  const item = run.current;
  if (!item) return;
  if (item.kind === 'puzzle') {
    done = [...done, { item, outcome, label }];
    void finish(item.puzzle, item.angle, outcome === 'right');
    // The puzzles on a phase of a game, all done: the summary of that game will say so.
    const about = mode ? aboutOf(mode, source) : null;
    if (about?.theme && about.game && done.length >= items.length) notePuzzles(about.game, about.theme, { right: done.filter((d) => d.outcome === 'right').length, total: done.length, day: refreshDay() });
    return;
  }
  const entry: Done = { item, outcome, label };
  done = [...done, entry];
  void record(item.exercise.id, outcome).then((next: Exercise | null) => {
    if (next) done = done.map((d) => (d === entry ? { ...entry, due: next.due, learned: next.learned } : d));
  });
}

export function leave(): void {
  mode = null;
  source = '';
  items = [];
  done = [];
}

export function tally(): Tally {
  const tomorrow = refreshDay() + 1;
  return { done: done.length, right: done.filter((d) => d.outcome === 'right').length, tomorrow: done.filter((d) => d.item.kind === 'error' && d.due === tomorrow).length };
}

/**
 * A run opened before the first games are here, or while they arrive (the
 * first visit, straight to this address): they are waited for, briefly, so
 * that my errors are in it. With exercises already here nothing is waited for.
 */
export async function settle(): Promise<void> {
  // During the pause after a 429 nothing can arrive: there is nothing to wait for.
  if (pauseLeft() === 0 && training.list.length === 0 && archive.ready && (archive.importing || archive.list.length === 0)) {
    await Promise.race([syncGames().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 4000))]);
  }
  await harvest();
}

/** Gets the puzzles ready before they are needed. */
export const warmUp = (): Promise<void> => prepare().then(topUp);

/** The puzzles a run needs before its first position: those of the day, or those of the theme its address names. */
export function puzzlesFor(wanted: Mode, from: string): Promise<void> {
  if (wanted === 'errori' || !puzzlesAllowed()) return Promise.resolve();
  const theme = aboutOf(wanted, from)?.theme;
  return theme ? prepareTheme(theme) : prepare();
}
