/**
 * How fast things move by themselves: the line on the second board, a game
 * that plays again, the answer of the other side in a study. One choice for
 * the whole app, remembered. «Normale» is the pace each place had before the
 * choice existed, «lenta» about half of it, «veloce» about twice.
 */
export type Speed = 'lenta' | 'normale' | 'veloce';

export const SPEEDS: readonly { readonly id: Speed; readonly name: string }[] = [
  { id: 'lenta', name: 'Lenta' },
  { id: 'normale', name: 'Normale' },
  { id: 'veloce', name: 'Veloce' },
];

/** By how much a wait is multiplied. */
export const FACTOR: Readonly<Record<Speed, number>> = { lenta: 2, normale: 1, veloce: 0.5 };

const STORE = 'scacchi:ritmo';

export function sanitizeSpeed(value: unknown): Speed {
  return value === 'lenta' || value === 'veloce' ? value : 'normale';
}

function load(): Speed {
  try {
    return sanitizeSpeed(localStorage.getItem(STORE));
  } catch {
    return 'normale';
  }
}

export const pace: { speed: Speed } = $state({ speed: load() });

export function setSpeed(speed: Speed): void {
  pace.speed = sanitizeSpeed(speed);
  try {
    localStorage.setItem(STORE, pace.speed);
  } catch {
    // No storage: the choice lasts as long as the page.
  }
}

/** A wait at the chosen pace. */
export const paced = (ms: number): number => Math.round(ms * FACTOR[pace.speed]);

/** A wait that covers an effect: longer when slow, never shorter than the effect itself. */
export const unhurried = (ms: number): number => Math.max(ms, paced(ms));
