import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LABELLED_KINDS } from '../board/kinds';
import { light } from './light.svelte';
import { BACK_MS, FLASH_MS, lightCues, playLight } from './moveLight';

describe('lightCues', () => {
  const told = (cues: ReturnType<typeof lightCues>): unknown[] => cues.map((c) => [c.at, c.scene.type, 'level' in c.scene ? c.scene.level : '']);

  it('turns the room dark while a brilliant piece is in the air, and lights it when it lands', () => {
    expect(told(lightCues('brilliant', false, 'judgement', 1700))).toEqual([
      [0, 'dark', ''],
      [1700, 'judgement', 'flash'],
      [1700 + FLASH_MS, 'judgement', 'rest'],
    ]);
  });

  it('waits for the landing of every other piece that flies, without darkness', () => {
    for (const kind of ['great', 'mate'] as const) {
      expect(told(lightCues(kind, false, 'judgement', 1150))).toEqual([
        [1150, 'judgement', 'flash'],
        [1150 + FLASH_MS, 'judgement', 'rest'],
      ]);
    }
  });

  it('shows the colour of a move that stays on the board at once, then lets it rest', () => {
    for (const kind of LABELLED_KINDS) {
      const cues = lightCues(kind, false, 'judgement');
      expect(cues[0]).toEqual({ at: 0, scene: { type: 'judgement', kind, level: 'flash' } });
      expect(cues.at(-1)).toEqual({ at: FLASH_MS, scene: { type: 'judgement', kind, level: 'rest' } });
    }
  });

  it('has no darkness and no flash when animations are off', () => {
    expect(lightCues('brilliant', true, 'judgement', 1700)).toEqual([
      { at: 0, scene: { type: 'judgement', kind: 'brilliant', level: 'rest' } },
    ]);
  });

  it('goes back to the ambient light after an effect that is only being tried', () => {
    expect(lightCues('mistake', false, 'ambient').at(-1)).toEqual({ at: BACK_MS, scene: { type: 'ambient' } });
    expect(lightCues('mistake', true, 'ambient').at(-1)).toEqual({ at: BACK_MS, scene: { type: 'ambient' } });
    expect(lightCues('brilliant', false, 'ambient', 1700).at(-1)).toEqual({ at: 1700 + BACK_MS, scene: { type: 'ambient' } });
  });

  it('gives a plain move no judgement at all', () => {
    expect(lightCues('good', false, 'judgement')).toEqual([{ at: 0, scene: { type: 'ambient' } }]);
  });
});

describe('playLight', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('follows the cues in time', () => {
    playLight(lightCues('brilliant', false, 'ambient', 1700));
    expect(light.scene.type).toBe('dark');
    vi.advanceTimersByTime(1700);
    expect(light.scene).toEqual({ type: 'judgement', kind: 'brilliant', level: 'flash' });
    vi.advanceTimersByTime(FLASH_MS);
    expect(light.scene).toEqual({ type: 'judgement', kind: 'brilliant', level: 'rest' });
    vi.advanceTimersByTime(BACK_MS);
    expect(light.scene.type).toBe('ambient');
  });

  it('can be cancelled: what was still to come never happens', () => {
    const cancel = playLight(lightCues('brilliant', false, 'judgement', 1700));
    cancel();
    vi.advanceTimersByTime(5000);
    expect(light.scene.type).toBe('dark');
  });
});
