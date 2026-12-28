import { describe, expect, it } from 'vitest';

import { BOARD_THEMES } from '../store/prefs';
import { alphasFor, arrowPath, CREAM, fadeOf, FADE_SQUARES, HEAD_LENGTH, HEAD_WIDTH, INK, isKnight, lengthOf, READS, reads, spine, START, WIDTH_END, WIDTH_START } from './arrows';

const cell = (col: number, row: number) => ({ col, row });
/** Every number of a path, in pairs: the points it goes through (the radii of the rounded end left out). */
function points(d: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const [, command, rest] of d.matchAll(/([MLQA])([^MLQAZ]*)/g)) {
    const n = rest!.trim().split(/[ ,]+/).map(Number);
    const xy = command === 'A' ? n.slice(5) : n;
    for (let i = 0; i + 1 < xy.length; i += 2) out.push({ x: xy[i]!, y: xy[i + 1]! });
  }
  return out;
}
const near = (a: number, b: number, by = 0.002): boolean => Math.abs(a - b) <= by;

describe('an arrow is one outline', () => {
  it('is a single closed path: body and head are never two shapes', () => {
    for (const [from, to] of [
      [cell(3, 6), cell(3, 4)],
      [cell(2, 7), cell(4, 5)],
      [cell(5, 5), cell(6, 3)],
      [cell(0, 0), cell(7, 7)],
    ] as const) {
      const d = arrowPath(from, to);
      expect(d.match(/M/g)).toHaveLength(1);
      expect(d.match(/Z/g)).toHaveLength(1);
      expect(d).not.toMatch(/NaN|Infinity/);
    }
  });

  it('is born outside the piece, 0.40 from the centre, with a rounded end as wide as the arrow there', () => {
    // d2 to d4 on a board seen from White: straight up.
    const d = arrowPath(cell(3, 6), cell(3, 4));
    const ys = points(d).map((p) => p.y);
    // Nothing is drawn nearer to the centre of the square than where it is born.
    expect(Math.max(...ys)).toBeLessThanOrEqual(6.5 - START + 0.001);
    expect(d).toMatch(new RegExp(`A${WIDTH_START / 2} ${WIDTH_START / 2} 0 0 1`));
    // The two ends of the half circle are the width of the arrow apart.
    const [a, , b] = [points(d)[0]!, null, points(d)[1]!];
    expect(near(Math.hypot(a.x - b!.x, a.y - b!.y), WIDTH_START)).toBe(true);
  });

  it('ends with its tip on the centre of the square, with a head of the given width and length', () => {
    const d = arrowPath(cell(3, 6), cell(3, 2));
    const all = points(d);
    // The tip is rounded: its corner, the control point of the curve, is set a little beyond
    // the centre, and the curve itself (halfway between the corner and its two ends) ends on it.
    const corner = all.find((p) => near(p.x, 3.5) && p.y < 2.5)!;
    const ends = all.filter((p) => p !== corner && Math.abs(p.x - 3.5) < 0.03 && p.y < 2.6);
    expect(ends).toHaveLength(2);
    expect(near((corner.y + (ends[0]!.y + ends[1]!.y) / 2) / 2, 2.5)).toBe(true);
    const xs = all.map((p) => p.x);
    expect(near(Math.max(...xs) - Math.min(...xs), HEAD_WIDTH)).toBe(true);
    // The barbs are one head's length behind the tip.
    expect(all.filter((p) => near(p.y, 2.5 + HEAD_LENGTH)).length).toBeGreaterThanOrEqual(2);
    // Where the body meets the head it is as wide as it gets.
    const necks = all.filter((p) => near(Math.abs(p.x - 3.5), WIDTH_END / 2));
    expect(necks.length).toBe(2);
  });

  it('widens from its start to its head, and never beyond', () => {
    const d = arrowPath(cell(0, 7), cell(0, 0));
    const body = points(d).filter((p) => p.y > 0.5 + HEAD_LENGTH + 0.01);
    for (const p of body) expect(Math.abs(p.x - 0.5)).toBeLessThanOrEqual(WIDTH_END / 2 + 0.001);
  });

  it('a knight\'s arrow bends once, long leg first, and is still one outline', () => {
    expect(isKnight(cell(5, 5), cell(6, 3))).toBe(true);
    expect(isKnight(cell(5, 5), cell(7, 3))).toBe(false);
    // f3 to g5: up two squares, then one to the right.
    expect(spine(cell(5, 5), cell(6, 3))).toEqual([
      { x: 5.5, y: 5.5 },
      { x: 5.5, y: 3.5 },
      { x: 6.5, y: 3.5 },
    ]);
    // b1 to d2: two to the right, then one up.
    expect(spine(cell(1, 7), cell(3, 6))[1]).toEqual({ x: 3.5, y: 7.5 });
    const d = arrowPath(cell(5, 5), cell(6, 3));
    expect(d.match(/M/g)).toHaveLength(1);
    const all = points(d);
    expect(all.some((p) => near(p.x, 6.5, 0.02) && near(p.y, 3.5))).toBe(true);
    // The corner: one point outside the turn and one inside it, at the same distance from the elbow.
    const elbow = all.filter((p) => p.x < 5.5 + 0.2 && p.y < 3.5 + 0.2 && p.y > 3.5 - 0.2 && p.x > 5.5 - 0.2);
    expect(elbow.length).toBeGreaterThanOrEqual(2);
    expect(near(lengthOf(cell(5, 5), cell(6, 3)), 3 - START)).toBe(true);
  });

  it('every knight\'s arrow and every straight one can be drawn, from any square to any other', () => {
    for (let a = 0; a < 64; a++) {
      for (let b = 0; b < 64; b++) {
        if (a === b) continue;
        const d = arrowPath(cell(a & 7, a >> 3), cell(b & 7, b >> 3));
        expect(d).not.toMatch(/NaN|Infinity/);
        expect(d.endsWith('Z')).toBe(true);
      }
    }
  });

  it('fades in from its start: full after 1.15 squares, or after 70% of a shorter arrow', () => {
    const long = fadeOf(cell(3, 7), cell(3, 1));
    expect(near(long.y1, 7.5 - START)).toBe(true);
    expect(near(long.y1 - long.y2, FADE_SQUARES)).toBe(true);
    const short = fadeOf(cell(3, 6), cell(3, 5));
    expect(near(short.y1 - short.y2, (1 - START) * 0.7)).toBe(true);
    // An L fades along its first leg.
    const bent = fadeOf(cell(5, 5), cell(6, 3));
    expect(near(bent.x1, 5.5) && near(bent.x2, 5.5) && near(bent.y1 - bent.y2, FADE_SQUARES)).toBe(true);
  });
});

describe('the ink of what I draw', () => {
  it('on the boards of the app it is the one that was asked for', () => {
    for (const theme of BOARD_THEMES) {
      const ink = alphasFor(INK, theme.light, theme.dark);
      expect(ink.fill, theme.id).toBe(0.58);
      expect(ink.line, theme.id).toBe(0.55);
      expect(ink.ring, theme.id).toBe(0.55);
      const cream = alphasFor(CREAM, theme.light, theme.dark);
      expect(cream.fill, theme.id).toBe(0.72);
      expect(cream.line, theme.id).toBe(0.5);
    }
  });

  it('reads on every board, also with colours of mine: more opaque where it must', () => {
    const mine = [
      ['#000000', '#000000'],
      ['#ffffff', '#ffffff'],
      ['#15171a', '#2a2d33'],
      ['#fbfbf2', '#f5f5ec'],
      ['#808080', '#7a7a7a'],
      ['#ff0000', '#0000ff'],
      ['#3a3d42', '#15171a'],
      ...BOARD_THEMES.map((theme) => [theme.light, theme.dark]),
    ] as const;
    for (const [light, dark] of mine) {
      for (const ink of [INK, CREAM]) {
        const a = alphasFor(ink, light, dark);
        expect(a.fill).toBeGreaterThanOrEqual(ink.fillAlpha);
        expect(a.fill).toBeLessThanOrEqual(0.86);
        expect(a.line).toBeLessThanOrEqual(0.86);
        for (const square of [light, dark]) expect(reads(ink, square, a.fill, a.line), `${ink.fill} on ${square}`).toBeGreaterThanOrEqual(READS);
      }
    }
  });

  it('a ring that would not read on a board gets a thin line, only there', () => {
    expect(alphasFor(INK, '#ebecd0', '#739552').ringLine).toBe(0);
    expect(alphasFor(INK, '#3a3d42', '#15171a').ringLine).toBeGreaterThan(0);
    // The cream ring on cream squares needs its dark line.
    expect(alphasFor(CREAM, '#ebecd0', '#739552').ringLine).toBeGreaterThan(0);
  });
});
