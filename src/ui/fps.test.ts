import { describe, expect, it } from 'vitest';

import { fpsRequested, framePeriod, frameStats, skippedFrames } from './fps';

describe('fps diagnostics', () => {
  it('is switched on by ?fps', () => {
    expect(fpsRequested('?fps')).toBe(true);
    expect(fpsRequested('?demo&fps=1')).toBe(true);
    expect(fpsRequested('?demo')).toBe(false);
  });

  it('reads the refresh rate from the median frame', () => {
    const at240 = [...Array.from({ length: 50 }, () => 4.17), 12.5];
    expect(framePeriod(at240)).toBeCloseTo(4.17);
    expect(frameStats(at240).hz).toBe(240);
    expect(frameStats(at240).worst).toBe(12.5);
    expect(frameStats(Array.from({ length: 30 }, () => 16.67)).hz).toBe(60);
  });

  it('has nothing to say without frames', () => {
    expect(frameStats([])).toEqual({ hz: 0, mean: 0, worst: 0 });
  });

  it('counts the frames a long interval skipped', () => {
    expect(skippedFrames(4.2, 4.17)).toBe(0);
    expect(skippedFrames(8.4, 4.17)).toBe(1);
    expect(skippedFrames(16.7, 4.17)).toBe(3);
    expect(skippedFrames(10, 0)).toBe(0);
  });
});
