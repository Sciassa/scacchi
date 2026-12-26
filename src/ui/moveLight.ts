/**
 * The light of a judged move: what the lamps beside the board do while its
 * effect plays. Used where judging is allowed (Rivedi, the preview in
 * Aspetto); during a live game the lamps ignore it anyway (see light.ts).
 *
 * The times follow the effects of the board: a brilliant move hangs in the
 * dark for 900 ms and the room lights up when it lands.
 */
import { hasLabel, type MoveKind } from '../board/kinds';
import type { Scene } from './light';
import { showLight } from './light.svelte';

export interface LightCue {
  /** Milliseconds after the move starts. */
  readonly at: number;
  readonly scene: Scene;
}

/** When the suspended piece of a brilliant move lands. */
export const IMPACT_MS = 900;
/** How long the lamps stay at their peak. */
export const FLASH_MS = 800;
/** In the preview, when the room goes back to the colour of the squares. */
export const BACK_MS = 3400;

/**
 * The cues for a move of this kind. `after` says what remains once the effect
 * is over: the colour of the judgement (reviewing: the move stays on the
 * board) or the ambient light (trying an effect).
 */
export function lightCues(kind: MoveKind, calm: boolean, after: 'judgement' | 'ambient'): LightCue[] {
  if (!hasLabel(kind)) return [{ at: 0, scene: { type: 'ambient' } }];
  const rest: Scene = { type: 'judgement', kind, level: 'rest' };
  const flash: Scene = { type: 'judgement', kind, level: 'flash' };
  const cues: LightCue[] = calm
    ? [{ at: 0, scene: rest }]
    : kind === 'brilliant'
      ? [
          { at: 0, scene: { type: 'dark' } },
          { at: IMPACT_MS, scene: flash },
          { at: IMPACT_MS + FLASH_MS, scene: rest },
        ]
      : [
          { at: 0, scene: flash },
          { at: FLASH_MS, scene: rest },
        ];
  if (after === 'ambient') cues.push({ at: BACK_MS, scene: { type: 'ambient' } });
  return cues;
}

/** Plays the cues. Returns a function that cancels the ones still to come. */
export function playLight(cues: readonly LightCue[]): () => void {
  const timers = cues.map((cue) =>
    cue.at === 0 ? (showLight(cue.scene), undefined) : setTimeout(() => showLight(cue.scene), cue.at),
  );
  return () => timers.forEach((timer) => clearTimeout(timer));
}
