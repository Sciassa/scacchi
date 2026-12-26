/**
 * The fracture drawn by a blunder: thin, jagged cracks that start from the
 * struck square, fork, and thin out to nothing. Most of them stop within a
 * square or two, so the damage is dense around the hit; a few run far.
 *
 * Pure geometry, in square units on the 8×8 board. No DOM here.
 */
import type { Cell } from './geometry';

interface Point {
  readonly x: number;
  readonly y: number;
  /** Width of the crack at this point, in squares. */
  readonly w: number;
}

/** One unbroken stretch of a crack. */
export type Run = readonly Point[];

const TAU = Math.PI * 2;
/** Widest point of a main crack: about 2.5 px on a 1000 px board. */
const MAIN_WIDTH = 0.021;
const inside = (v: number): boolean => v >= 0 && v <= 8;

/**
 * Grows one crack from a point and adds its runs, and those of its branches,
 * to `out`. The path is a broken line: short straight pieces with sharp turns.
 */
function grow(
  out: Run[],
  random: () => number,
  from: { x: number; y: number },
  heading: number,
  length: number,
  width: number,
  depth: number,
): void {
  let { x, y } = from;
  let angle = heading;
  let left = length;
  let run: Point[] = [{ x, y, w: width }];

  while (left > 0) {
    const step = Math.min(left, 0.07 + random() * 0.2);
    // Mostly small deviations, now and then a sharp turn: that is what makes
    // a fracture look broken rather than drawn.
    const turn = random() < 0.22 ? (0.55 + random() * 0.6) * (random() < 0.5 ? -1 : 1) : (random() - 0.5) * 0.7;
    // A crack keeps its general direction: it is pulled back towards its heading.
    angle += turn + (heading - angle) * 0.35;
    const nx = x + Math.cos(angle) * step;
    const ny = y + Math.sin(angle) * step;
    if (!inside(nx) || !inside(ny)) break;
    x = nx;
    y = ny;
    left -= step;
    const w = width * (left / length) ** 0.75;
    run.push({ x, y, w });

    // A fork: a thinner crack leaves at an angle and dies sooner.
    if (depth < 2 && left > 0.2 && random() < (depth === 0 ? 0.3 : 0.16)) {
      const side = random() < 0.5 ? -1 : 1;
      grow(out, random, { x, y }, angle + side * (0.45 + random() * 0.7), left * (0.35 + random() * 0.4), w * 0.7, depth + 1);
    }
    // The crack breaks off and starts again a hair further on.
    if (left > 0.25 && random() < 0.1) {
      out.push(run);
      const gap = 0.025 + random() * 0.035;
      x += Math.cos(angle) * gap;
      y += Math.sin(angle) * gap;
      if (!inside(x) || !inside(y)) return;
      run = [{ x, y, w }];
    }
  }
  if (run.length > 1) out.push(run);
}

/** The cracks of a blunder on a cell, as runs of points. */
export function fracture(cell: Cell, random: () => number = Math.random): Run[] {
  const centre = { x: cell.col + 0.5, y: cell.row + 0.5 };
  const out: Run[] = [];

  // Main cracks, all around. Most are short; two or three travel far.
  const mains = 9 + Math.floor(random() * 3);
  const longOnes = new Set<number>();
  while (longOnes.size < 3) longOnes.add(Math.floor(random() * mains));
  const start = random() * TAU;
  for (let i = 0; i < mains; i++) {
    const heading = start + ((i + (random() - 0.5) * 0.7) / mains) * TAU;
    const far = longOnes.has(i);
    const length = far ? 2.2 + random() * 2.2 : 0.55 + random() * 0.9;
    grow(out, random, centre, heading, length, MAIN_WIDTH * (far ? 1 : 0.8), 0);
  }

  // Splinters: short cracks that start a little away from the centre, across
  // the main ones. They are what makes the area around the hit look shattered.
  const splinters = 12 + Math.floor(random() * 5);
  for (let i = 0; i < splinters; i++) {
    const around = random() * TAU;
    const radius = 0.22 + random() * random() * 1.25;
    const from = { x: centre.x + Math.cos(around) * radius, y: centre.y + Math.sin(around) * radius };
    if (!inside(from.x) || !inside(from.y)) continue;
    // Roughly across the radius, as in the rings of a real impact.
    const heading = around + (random() < 0.5 ? 1 : -1) * (Math.PI / 2 + (random() - 0.5) * 0.9);
    grow(out, random, from, heading, 0.18 + random() * 0.42, MAIN_WIDTH * 0.55, 1);
  }
  return out;
}

const n = (v: number): string => String(Math.round(v * 1000) / 1000);

/**
 * The outline of the runs as one SVG path, to be filled: each run is a sliver
 * that follows the points and narrows with their width.
 */
export function fracturePath(runs: readonly Run[]): string {
  let d = '';
  for (const run of runs) {
    const left: string[] = [];
    const right: string[] = [];
    for (let i = 0; i < run.length; i++) {
      const p = run[i]!;
      const a = run[Math.max(0, i - 1)]!;
      const b = run[Math.min(run.length - 1, i + 1)]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      // Half the width, at a right angle to the direction of travel.
      const ox = (-(b.y - a.y) / len) * (p.w / 2);
      const oy = ((b.x - a.x) / len) * (p.w / 2);
      left.push(`${n(p.x + ox)} ${n(p.y + oy)}`);
      right.push(`${n(p.x - ox)} ${n(p.y - oy)}`);
    }
    d += `M${left.join('L')}L${right.reverse().join('L')}Z`;
  }
  return d;
}
