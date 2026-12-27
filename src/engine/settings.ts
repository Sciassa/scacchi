/**
 * What the person chose about the engine, kept in this browser: whether the
 * games of before are analysed while the app is still, and which edition of
 * Stockfish they want. One key, read and written whole.
 */
import type { Edition } from './record';

const KEY = 'scacchi:motore';

export interface EngineSettings {
  readonly old?: boolean;
  readonly edition?: Edition;
}

/** What is saved, cleaned: anything else in there is dropped. */
export function parseSettings(text: string | null): EngineSettings {
  try {
    const saved: unknown = JSON.parse(text ?? 'null');
    if (!saved || typeof saved !== 'object') return {};
    const { old, edition } = saved as { old?: unknown; edition?: unknown };
    return { ...(typeof old === 'boolean' ? { old } : {}), ...(edition === 'lite' || edition === 'full' ? { edition } : {}) };
  } catch {
    return {};
  }
}

export function readSettings(): EngineSettings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    // Storage blocked: the defaults.
    return {};
  }
}

export function saveSettings(change: EngineSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSettings(), ...change }));
  } catch {
    // Not kept: it holds until the page is closed.
  }
}
