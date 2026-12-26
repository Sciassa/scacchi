import { afterEach, describe, expect, it } from 'vitest';

import { amp, applyMotionLevel, motion, scaleBy } from './motion';

afterEach(() => applyMotionLevel('piena', false));

describe('motion intensity', () => {
  it('leaves full effects as they are', () => {
    applyMotionLevel('piena', false);
    expect(motion.calm).toBe(false);
    expect(amp(0.74)).toBeCloseTo(0.74);
    expect(scaleBy(1.42)).toBeCloseTo(1.42);
  });

  it('brings sober amplitudes and opacities to 45%', () => {
    applyMotionLevel('sobria', false);
    expect(motion.calm).toBe(false);
    expect(amp(0.74)).toBeCloseTo(0.333);
    expect(amp(92)).toBeCloseTo(41.4);
    // A scale keeps 45% of its distance from 1, in both directions.
    expect(scaleBy(1.42)).toBeCloseTo(1.189);
    expect(scaleBy(0.84)).toBeCloseTo(0.928);
  });

  it('switches effects off when asked, or when the system asks', () => {
    applyMotionLevel('spente', false);
    expect(motion.calm).toBe(true);
    applyMotionLevel('piena', true);
    expect(motion.calm).toBe(true);
  });
});
