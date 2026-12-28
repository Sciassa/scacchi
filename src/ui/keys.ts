/**
 * The keys that go through moves, the same wherever moves can be gone
 * through: a game being played, one being reviewed, a line being studied, a
 * game being watched.
 *
 *   ←  →          one move back, one move on
 *   ↑  or Inizio  the first position
 *   ↓  or Fine    the last one
 *   Spazio        play by itself, or stop
 *
 * With Maiusc the same keys are for the second board, where there is one.
 * Nothing answers while something is being typed, while a window is open, or
 * while the keys belong to what has the focus: a choice among options, a
 * list that scrolls, the board when it was reached with Tab.
 */
export type Step = 'back' | 'forward' | 'start' | 'end' | 'toggle';

export interface NavKey {
  readonly step: Step;
  /** Maiusc was held: the key is for the second board. */
  readonly second: boolean;
  /** The key is being held down: go there at once, without an animation for every step. */
  readonly held: boolean;
}

const STEPS: Readonly<Record<string, Step>> = {
  ArrowLeft: 'back',
  ArrowRight: 'forward',
  ArrowUp: 'start',
  ArrowDown: 'end',
  Home: 'start',
  End: 'end',
  ' ': 'toggle',
};

/** What is read of the element a key was pressed on. */
interface Pressed {
  readonly tagName?: string;
  readonly type?: string;
  readonly isContentEditable?: boolean;
  closest?(selector: string): unknown;
}

const NOT_TYPED = ['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'reset'];

/** True when the keystroke belongs to a field the user is typing in. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as Pressed | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  return el.tagName === 'INPUT' && !NOT_TYPED.includes(el.type ?? 'text');
}

/** What of the page changes the meaning of a key. */
export interface Around {
  /** A window (search, shortcuts) is open: the keys are its own. */
  readonly dialog: boolean;
  /** The page scrolls (one column): up and down are for scrolling it. */
  readonly scrolls: boolean;
}

function around(): Around {
  if (typeof document === 'undefined') return { dialog: false, scrolls: false };
  return { dialog: document.querySelector('dialog[open]') !== null, scrolls: document.documentElement.classList.contains('narrow-layout') };
}

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'defaultPrevented' | 'target'>;

/** What a keystroke asks of the moves on screen, or null when it is not for them. */
export function navKey(e: Key, page: Around = around()): NavKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return null;
  const step = STEPS[e.key];
  if (!step) return null;
  if (isTyping(e.target) || page.dialog) return null;
  const target = e.target as Pressed | null;
  const within = (selector: string): boolean => typeof target?.closest === 'function' && Boolean(target.closest(selector));
  // The arrows already mean something there.
  // (The line of a game in Rivedi is a slider with no keys of its own: there they stay the moves'.)
  if (within('[role=radiogroup], [role=listbox], input[type=range], [data-keys], .cb-promo')) return null;
  // Space presses what has the focus. With Maiusc it never did: there it is ours wherever the focus is,
  // so that the line can be stopped right after the click that started it.
  if (step === 'toggle' && !e.shiftKey && within('button, a, summary, [role=button]')) return null;
  // Where the page scrolls, up and down are for scrolling it.
  if (page.scrolls && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return null;
  return { step, second: e.shiftKey, held: e.repeat };
}

/** Where a step leads, between `first` and `last`. */
export function stepTo(step: Exclude<Step, 'toggle'>, at: number, first: number, last: number): number {
  const to = step === 'back' ? at - 1 : step === 'forward' ? at + 1 : step === 'start' ? first : last;
  return Math.max(first, Math.min(last, to));
}
