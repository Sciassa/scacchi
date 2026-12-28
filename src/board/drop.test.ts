import { describe, expect, it } from 'vitest';

import { DROP_STYLES, HELD_SCALE, heldScale, landing, LANDING_TIME, landingTime, LIFT_TIME, lifting, MAX_TILT, push, sway, type Lean } from './drop';

const angles = (frames: Keyframe[]): number[] => frames.map((frame) => Number(/rotate\((-?[\d.]+)deg\)/.exec(String(frame.transform))?.[1] ?? 0));

describe('a piece picked up', () => {
  it('is 1.1 times bigger in the hand, less with the sober effects, and its own size with none', () => {
    expect(heldScale()).toBe(HELD_SCALE);
    expect(heldScale(0.45)).toBeCloseTo(1.045, 6);
    expect(heldScale(0)).toBe(1);
  });

  it('rises in 120 to 160 ms, in every style', () => {
    expect(LIFT_TIME).toBeGreaterThanOrEqual(120);
    expect(LIFT_TIME).toBeLessThanOrEqual(160);
    for (const style of DROP_STYLES) expect(lifting(style).duration).toBe(LIFT_TIME);
  });

  it('starts from the size the piece has on its square and ends on nothing: what carries it is not disturbed', () => {
    for (const style of DROP_STYLES) {
      for (const force of [1, 0.45]) {
        const { frames } = lifting(style, force);
        // The piece is already drawn at its size in the hand: the first frame brings it back to the square.
        expect(frames[0]!.transform).toBe(`scale(${Math.round(1000 / heldScale(force)) / 1000})`);
        expect(frames.at(-1)).toEqual({ transform: 'none' });
        for (const frame of frames) expect(Object.keys(frame).filter((key) => !['transform', 'offset', 'easing'].includes(key))).toEqual([]);
      }
    }
  });

  it('follows the style chosen: a press, a swing, a bounce, each backwards', () => {
    const turn = (style: (typeof DROP_STYLES)[number]): string => lifting(style).frames.map((frame) => String(frame.transform)).join(' ');
    expect(turn('oscillazione')).toMatch(/rotate\(-3deg\).*rotate\(1\.2deg\)/);
    expect(turn('appoggio')).not.toMatch(/rotate/);
    // The bounce squashes first: wider than tall.
    const squash = /scale\(([\d.]+),([\d.]+)\)/.exec(String(lifting('rimbalzo').frames[1]!.transform))!;
    expect(Number(squash[1])).toBeGreaterThan(Number(squash[2]));
    expect(turn('appoggio')).not.toBe(turn('rimbalzo'));
    // Sober: the same, with less of it.
    expect(lifting('oscillazione', 0.45).frames.map((frame) => String(frame.transform)).join(' ')).toMatch(/rotate\(-1\.35deg\)/);
  });
});

describe('a piece let go', () => {
  it('lasts what was asked: 230, 460 and 340 ms, after a glide of 90 to 130', () => {
    expect(LANDING_TIME).toEqual({ appoggio: 230, oscillazione: 460, rimbalzo: 340 });
    for (const style of DROP_STYLES) {
      const land = landing(style, 0);
      expect(land.duration).toBe(LANDING_TIME[style]);
      expect(land.glide).toBeGreaterThanOrEqual(90);
      expect(land.glide).toBeLessThanOrEqual(130);
      expect(landingTime(style)).toBe(land.duration);
    }
  });

  it('moves only the transform, and always ends at rest', () => {
    for (const style of DROP_STYLES) {
      const { frames } = landing(style, 12);
      expect(frames.at(-1)).toEqual({ transform: 'none' });
      for (const frame of frames) expect(Object.keys(frame).filter((key) => !['transform', 'offset', 'easing'].includes(key))).toEqual([]);
    }
  });

  it('appoggio: comes down from 1.12 and from a little above, presses to 0.95, stops', () => {
    const { frames, pivot } = landing('appoggio', 0);
    expect(frames.map((frame) => frame.transform)).toEqual(['translateY(-2.6%) scale(1.12)', 'scale(0.95)', 'scale(1.015)', 'none']);
    expect(pivot).toBe('cb-land-press');
  });

  it('rimbalzo: falls, squashes, bounces once', () => {
    const { frames, pivot } = landing('rimbalzo', 0);
    expect(frames).toHaveLength(5);
    expect(frames[1]!.transform).toBe('scale(1.09,0.87)');
    expect(String(frames[2]!.transform)).toMatch(/^translateY\(-7%\)/);
    expect(pivot).toBe('cb-land-bounce');
  });

  it('oscillazione: rocks on its base, each time less, from the side it was leaning to', () => {
    const land = landing('oscillazione', 12);
    expect(land.pivot).toBe('cb-land-rock');
    const swing = angles(land.frames);
    expect(swing[0]).toBe(12);
    // It crosses the upright more than once, and every swing is smaller than the one before.
    const turns = swing.filter((angle, i) => i > 0 && Math.sign(angle) !== 0 && Math.sign(angle) !== Math.sign(swing[i - 1]!)).length;
    expect(turns).toBeGreaterThanOrEqual(3);
    const peaks = [swing[0]!, Math.min(...swing), Math.max(...swing.slice(8))].map(Math.abs);
    expect(peaks[1]!).toBeLessThan(peaks[0]!);
    expect(peaks[2]!).toBeLessThan(peaks[1]!);
    expect(angles(landing('oscillazione', -12).frames)[0]).toBe(-12);
    // In the hand it is 1.1 times bigger: the landing starts from there.
    expect(String(land.frames[0]!.transform)).toContain(`scale(${HELD_SCALE})`);
  });

  it('oscillazione: never more than 16 degrees, and never a dead drop', () => {
    expect(angles(landing('oscillazione', 80).frames)[0]).toBe(MAX_TILT);
    expect(angles(landing('oscillazione', 0).frames)[0]).toBe(6);
  });

  it('sober effects: the same times, less of everything', () => {
    for (const style of DROP_STYLES) {
      const full = landing(style, 12);
      const sober = landing(style, 12, 0.45);
      expect(sober.duration).toBe(full.duration);
      expect(sober.glide).toBe(full.glide);
    }
    expect(landing('appoggio', 0, 0.45).frames[1]!.transform).toBe('scale(0.978)');
    expect(angles(landing('oscillazione', 12, 0.45).frames)[0]).toBeCloseTo(5.4);
    expect(landing('rimbalzo', 0, 0.45).frames[0]!.transform).toBe('translateY(-4.05%) scale(1.045)');
  });
});

describe('a piece carried', () => {
  const carry = (hz: number, ms: number, squaresPerSecond: number): Lean => {
    const lean: Lean = { speed: 0, angle: 0 };
    const frame = 1000 / hz;
    for (let t = 0; t < ms; t += frame) {
      push(lean, (squaresPerSecond * frame) / 1000);
      sway(lean, frame);
    }
    return lean;
  };

  it('leans with the speed of the hand, never more than 16 degrees', () => {
    expect(carry(60, 400, 3).angle).toBeGreaterThan(4);
    expect(carry(60, 400, -3).angle).toBeLessThan(-4);
    expect(carry(60, 600, 60).angle).toBeCloseTo(MAX_TILT, 0);
    expect(Math.abs(carry(60, 600, -60).angle)).toBeLessThanOrEqual(MAX_TILT);
  });

  it('is the same motion at 60 and at 240 Hz', () => {
    const slow = carry(60, 500, 4).angle;
    const fast = carry(240, 500, 4).angle;
    expect(Math.abs(slow - fast)).toBeLessThan(1.5);
  });

  it('comes upright when the hand stops, and then there is nothing more to draw', () => {
    const lean = carry(120, 400, 5);
    let frames = 0;
    while (sway(lean, 1000 / 120) && frames < 2000) frames++;
    expect(lean.angle).toBe(0);
    expect(frames).toBeLessThan(240);
  });

  it('sober effects lean less', () => {
    const full: Lean = { speed: 20, angle: 0 };
    const sober: Lean = { speed: 20, angle: 0 };
    for (let i = 0; i < 10; i++) {
      push(full, 0.5);
      push(sober, 0.5);
      sway(full, 16);
      sway(sober, 16, 0.45);
    }
    expect(sober.angle).toBeLessThan(full.angle * 0.6);
  });
});
