import { describe, expect, it } from 'vitest';

import { fracture, fracturePath, type Run } from './crack';

/** A small seeded generator, so that every run of the test sees the same cracks. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS = [1, 2, 3, 7, 42, 1234, 99999];
const CELLS = [
  { col: 1, row: 3 },
  { col: 4, row: 4 },
  { col: 0, row: 0 },
  { col: 7, row: 7 },
  { col: 7, row: 0 },
];

/** Total length of the cracks whose distance from the centre is in [from, to). */
function inkBetween(runs: readonly Run[], cx: number, cy: number, from: number, to: number): number {
  let total = 0;
  for (const run of runs) {
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1]!;
      const b = run[i]!;
      const r = Math.hypot((a.x + b.x) / 2 - cx, (a.y + b.y) / 2 - cy);
      if (r >= from && r < to) total += Math.hypot(b.x - a.x, b.y - a.y);
    }
  }
  return total;
}

describe('fracture', () => {
  it('never leaves the board', () => {
    for (const seed of SEEDS) {
      for (const cell of CELLS) {
        for (const p of fracture(cell, seeded(seed)).flat()) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(8);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(8);
        }
      }
    }
  });

  it('is much denser around the struck square than far from it', () => {
    for (const seed of SEEDS) {
      const runs = fracture({ col: 4, row: 4 }, seeded(seed));
      const near = inkBetween(runs, 4.5, 4.5, 0, 1.2) / (Math.PI * 1.2 ** 2);
      const far = inkBetween(runs, 4.5, 4.5, 1.2, 4) / (Math.PI * (4 ** 2 - 1.2 ** 2));
      expect(near).toBeGreaterThan(far * 6);
      // …and still some cracks run far.
      expect(inkBetween(runs, 4.5, 4.5, 2, 8)).toBeGreaterThan(0.5);
    }
  });

  it('stays thin and narrows to nothing', () => {
    for (const seed of SEEDS) {
      const runs = fracture({ col: 3, row: 3 }, seeded(seed));
      for (const p of runs.flat()) expect(p.w).toBeLessThanOrEqual(0.022);
      // Every crack that ran its full length ends as a hairline.
      const tips = runs.map((run) => run[run.length - 1]!.w);
      expect(Math.min(...tips)).toBeLessThan(0.002);
    }
  });

  it('is a broken line, not a smooth one', () => {
    const runs = fracture({ col: 4, row: 4 }, seeded(5));
    let sharp = 0;
    for (const run of runs) {
      for (let i = 2; i < run.length; i++) {
        const a = Math.atan2(run[i - 1]!.y - run[i - 2]!.y, run[i - 1]!.x - run[i - 2]!.x);
        const b = Math.atan2(run[i]!.y - run[i - 1]!.y, run[i]!.x - run[i - 1]!.x);
        const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        if (turn > 0.5) sharp++;
      }
    }
    expect(sharp).toBeGreaterThan(15);
    expect(runs.length).toBeGreaterThan(25);
  });

  it('draws the same cracks from the same random numbers', () => {
    const a = fracturePath(fracture({ col: 2, row: 5 }, seeded(11)));
    const b = fracturePath(fracture({ col: 2, row: 5 }, seeded(11)));
    expect(a).toBe(b);
    expect(a.startsWith('M')).toBe(true);
    expect(a.endsWith('Z')).toBe(true);
    expect(a).not.toContain('NaN');
  });
});
