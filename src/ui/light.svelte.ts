/** What the light beside the board is showing right now. The rules are in light.ts. */
import type { Scene } from './light';

/** One time column: how much time a side has, and whether it is running. */
export interface ColumnState {
  /** Milliseconds left at the moment `at`. */
  readonly remaining: number;
  /** The time the column is full at. */
  readonly total: number;
  readonly running: boolean;
  /** `performance.now()` when `remaining` was measured. */
  readonly at: number;
}

export interface Columns {
  readonly left: ColumnState;
  readonly right: ColumnState;
}

export const light: {
  /** What a screen asks the lamps to show. */
  scene: Scene;
  /** True while the board shows a live game: the light then shows time and nothing else. */
  live: boolean;
  /** The time columns, while a game with clocks is on the board. */
  columns: Columns | null;
  /** The lamps rise and fall slowly: something is being waited for. */
  breathing: boolean;
} = $state({ scene: { type: 'ambient' }, live: false, columns: null, breathing: false });

/** Asks the lamps for a scene. During a live game the request is ignored (see allowedScene). */
export function showLight(scene: Scene): void {
  light.scene = scene;
}
