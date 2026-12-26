import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LABELLED_KINDS } from '../board/kinds';
import { light } from './light.svelte';
import { BACK_MS, FLASH_MS, IMPACT_MS, lightCues, playLight } from './moveLight';

describe('lightCues', () => {
  it('turns the room dark while a brilliant move hangs, and lights it on impact', () => {
    const cues = lightCues('brilliant', false, 'judgement');
    expect(cues.map((c) => [c.at, c.scene.type, 'level' in c.scene ? c.scene.level : ''])).toEqual([
      [0, 'dark', ''],
      [IMPACT_MS, 'judgement', 'flash'],
      [IMPACT_MS + FLASH_MS, 'judgement', 'rest'],
    ]);
  });

  it('shows the colour of every other judgement at once, then lets it rest', () => {
    for (const kind of LABELLED_KINDS.filter((k) => k !== 'brilliant')) {
      const cues = lightCues(kind, false, 'judgement');
      expect(cues[0]).toEqual({ at: 0, scene: { type: 'judgement', kind, level: 'flash' } });
      expect(cues.at(-1)).toEqual({ at: FLASH_MS, scene: { type: 'judgement', kind, level: 'rest' } });
    }
  });

  it('has no darkness and no flash when animations are off', () => {
    expect(lightCues('brilliant', true, 'judgement')).toEqual([
      { at: 0, scene: { type: 'judgement', kind: 'brilliant', level: 'rest' } },
    ]);
  });

  it('goes back to the ambient light after an effect that is only being tried', () => {
    expect(lightCues('mistake', false, 'ambient').at(-1)).toEqual({ at: BACK_MS, scene: { type: 'ambient' } });
    expect(lightCues('mistake', true, 'ambient').at(-1)).toEqual({ at: BACK_MS, scene: { type: 'ambient' } });
  });

  it('gives a plain move no judgement at all', () => {
    expect(lightCues('good', false, 'judgement')).toEqual([{ at: 0, scene: { type: 'ambient' } }]);
  });
});

describe('playLight', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('follows the cues in time', () => {
    playLight(lightCues('brilliant', false, 'ambient'));
    expect(light.scene.type).toBe('dark');
    vi.advanceTimersByTime(IMPACT_MS);
    expect(light.scene).toEqual({ type: 'judgement', kind: 'brilliant', level: 'flash' });
    vi.advanceTimersByTime(FLASH_MS);
    expect(light.scene).toEqual({ type: 'judgement', kind: 'brilliant', level: 'rest' });
    vi.advanceTimersByTime(BACK_MS);
    expect(light.scene.type).toBe('ambient');
  });

  it('can be cancelled: what was still to come never happens', () => {
    const cancel = playLight(lightCues('brilliant', false, 'judgement'));
    cancel();
    vi.advanceTimersByTime(5000);
    expect(light.scene.type).toBe('dark');
  });
});
