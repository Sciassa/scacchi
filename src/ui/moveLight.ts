/**
 * The light of a judged move: what the lamps beside the board do while its
 * effect plays. Used where judging is allowed (Rivedi, the preview in
 * Aspetto); during a live game the lamps ignore it anyway (see light.ts).
 *
 * The times follow the effects of the board: the piece of a brilliant move is
 * in the air in the dark, and the room lights up when it lands. When that is,
 * the board says (`Board.impact`).
 */
import { hasLabel, type MoveKind } from '../board/kinds';
import type { Scene } from './light';
import { showLight } from './light.svelte';

export interface LightCue {
  /** Milliseconds after the move starts. */
  readonly at: number;
  readonly scene: Scene;
}

/** How long the lamps stay at their peak. */
export const FLASH_MS = 800;
/** In the preview, how long after the piece has landed the room goes back to the colour of the squares. */
export const BACK_MS = 2500;

/**
 * The cues for a move of this kind, whose piece lands `impact` milliseconds
 * after it starts (0: it never leaves the board). `after` says what remains
 * once the effect is over: the colour of the judgement (reviewing: the move
 * stays on the board) or the ambient light (trying an effect).
 */
export function lightCues(kind: MoveKind, calm: boolean, after: 'judgement' | 'ambient', impact = 0): LightCue[] {
  if (!hasLabel(kind)) return [{ at: 0, scene: { type: 'ambient' } }];
  const rest: Scene = { type: 'judgement', kind, level: 'rest' };
  const flash: Scene = { type: 'judgement', kind, level: 'flash' };
  const lands = calm ? 0 : Math.max(0, impact);
  const cues: LightCue[] = calm
    ? [{ at: 0, scene: rest }]
    : [
        // Only a brilliant move puts the room out while its piece is in the air.
        ...(kind === 'brilliant' && lands > 0 ? [{ at: 0, scene: { type: 'dark' } as Scene }] : []),
        { at: lands, scene: flash },
        { at: lands + FLASH_MS, scene: rest },
      ];
  if (after === 'ambient') cues.push({ at: lands + BACK_MS, scene: { type: 'ambient' } });
  return cues;
}

/** Plays the cues. Returns a function that cancels the ones still to come. */
export function playLight(cues: readonly LightCue[]): () => void {
  const timers = cues.map((cue) =>
    cue.at === 0 ? (showLight(cue.scene), undefined) : setTimeout(() => showLight(cue.scene), cue.at),
  );
  return () => timers.forEach((timer) => clearTimeout(timer));
}
