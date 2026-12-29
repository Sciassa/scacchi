/**
 * Arrow keys for a group of `role="radio"` buttons inside a
 * `role="radiogroup"`: the arrows move the choice and the focus together, Home and
 * End jump to the ends. Tab reaches only the chosen one (roving tabindex).
 */
const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** The index the key leads to, or null when the key is not for the group. */
export function nextChoice(key: string, index: number, count: number): number | null {
  if (count === 0) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const step = STEPS[key];
  return step === undefined ? null : (index + step + count) % count;
}

export function roveRadio(event: KeyboardEvent, index: number, count: number, choose: (index: number) => void): void {
  const next = nextChoice(event.key, index, count);
  if (next === null) return;
  event.preventDefault();
  choose(next);
  const here = event.currentTarget as HTMLElement;
  // The radios of the group in the order of the page: they need not be its direct children (a row may hold a radio and a star).
  const group = here.closest('[role="radiogroup"]') ?? here.parentElement;
  (group?.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')[next] ?? (group?.children[next] as HTMLElement | undefined))?.focus();
}
