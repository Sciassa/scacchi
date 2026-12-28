/**
 * The arrows and circles I draw on the board with the right button: pure
 * geometry, in squares. One square is one unit; a cell's centre is at its
 * column and row plus one half, as the board is seen (already turned).
 *
 * An arrow is one filled outline, never a body with a head laid on it: the
 * arrows are translucent, and a joint would show as a darker patch. The same
 * holds for the corner of a knight's L.
 */
import { blend, contrast } from '../ui/color';
import type { Cell } from './geometry';

/** Where an arrow is born: this far from the centre of its square, outside the piece. */
export const START = 0.4;
/** Its width there, and where the head begins. */
export const WIDTH_START = 0.09;
export const WIDTH_END = 0.156;
/** The head: how wide, how long, and how far its back is drawn in. */
export const HEAD_WIDTH = 0.4;
export const HEAD_LENGTH = 0.33;
export const HEAD_NOTCH = 0.055;
/** The thin line around an arrow. */
export const HAIRLINE = 0.022;
/** An arrow fades in from its start: this faint there, full after this many squares or this share of its length. */
export const FADE_FROM = 0.12;
export const FADE_SQUARES = 1.15;
export const FADE_SHARE = 0.7;
/** The circle on a square. */
export const RING_RADIUS = 0.44;
export const RING_WIDTH = 0.055;

/** How round the corners of the head and of the L are. */
const TIP_ROUND = 0.035;
const BARB_ROUND = 0.03;
/**
 * Rounding the tip shortens it: its corner is set this much further, so that
 * the rounded tip itself ends on the centre of the square.
 */
const TIP_REACH = (TIP_ROUND * Math.cos(Math.atan(HEAD_WIDTH / 2 / HEAD_LENGTH))) / 2;
const ELBOW_ROUND = 0.05;

interface Point {
  readonly x: number;
  readonly y: number;
}
interface Corner extends Point {
  /** How much of the corner is rounded away; 0 keeps it sharp. */
  readonly r?: number;
}

const centre = (cell: Cell): Point => ({ x: cell.col + 0.5, y: cell.row + 0.5 });
const along = (p: Point, u: Point, d: number): Point => ({ x: p.x + u.x * d, y: p.y + u.y * d });
const unit = (from: Point, to: Point): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
};
/** The side of a direction: a quarter turn. */
const side = (u: Point): Point => ({ x: -u.y, y: u.x });
const f = (n: number): string => String(Math.round(n * 1000) / 1000);
const at = (p: Point): string => `${f(p.x)} ${f(p.y)}`;

/** A knight's move: the arrow bends, long leg first. */
export const isKnight = (from: Cell, to: Cell): boolean => {
  const dx = Math.abs(to.col - from.col);
  const dy = Math.abs(to.row - from.row);
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};

/** The line an arrow follows, from the centre of its square to the centre of the other: straight, or an L. */
export function spine(from: Cell, to: Cell): Point[] {
  const a = centre(from);
  const b = centre(to);
  if (!isKnight(from, to)) return [a, b];
  const elbow = Math.abs(to.row - from.row) === 2 ? { x: a.x, y: b.y } : { x: b.x, y: a.y };
  return [a, elbow, b];
}

/** How long an arrow is, from where it is born to its tip. */
export function lengthOf(from: Cell, to: Cell): number {
  const line = spine(from, to);
  let total = -START;
  for (let i = 1; i < line.length; i++) total += Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.y - line[i - 1]!.y);
  return total;
}

/** A closed outline through these corners, the rounded ones cut with a curve. */
function outline(corners: readonly Corner[], cap: { from: number; radius: number }): string {
  const n = corners.length;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const here = corners[i]!;
    const before = corners[(i - 1 + n) % n]!;
    const after = corners[(i + 1) % n]!;
    if (i === cap.from) {
      // The rounded end: half a circle from this corner to the next.
      parts.push(`${parts.length ? 'L' : 'M'}${at(here)}`, `A${f(cap.radius)} ${f(cap.radius)} 0 0 1 ${at(after)}`);
      i++;
      continue;
    }
    const r = here.r ?? 0;
    if (r <= 0) {
      parts.push(`${parts.length ? 'L' : 'M'}${at(here)}`);
      continue;
    }
    const cutIn = Math.min(r, Math.hypot(here.x - before.x, here.y - before.y) / 2);
    const cutOut = Math.min(r, Math.hypot(after.x - here.x, after.y - here.y) / 2);
    const enter = along(here, unit(here, before), cutIn);
    const leave = along(here, unit(here, after), cutOut);
    parts.push(`${parts.length ? 'L' : 'M'}${at(enter)}`, `Q${at(here)} ${at(leave)}`);
  }
  return `${parts.join('')}Z`;
}

/**
 * The outline of an arrow between two cells, as one closed path. It is born
 * outside the piece with a rounded end, widens slowly and ends with its tip
 * on the centre of the square.
 */
export function arrowPath(from: Cell, to: Cell): string {
  const line = spine(from, to);
  const tip = line.at(-1)!;
  const first = unit(line[0]!, line[1]!);
  const last = unit(line.at(-2)!, tip);
  const h0 = WIDTH_START / 2;
  const h1 = WIDTH_END / 2;
  // The rounded end reaches back to exactly `START` from the centre.
  const born = along(line[0]!, first, START + h0);
  const neck = along(tip, last, -(HEAD_LENGTH - HEAD_NOTCH));
  const barbs = along(tip, last, -HEAD_LENGTH);
  const n0 = side(first);
  const n1 = side(last);
  const head: Corner[] = [
    { ...along(neck, n1, -h1) },
    { ...along(barbs, n1, -HEAD_WIDTH / 2), r: BARB_ROUND },
    { ...along(tip, last, TIP_REACH), r: TIP_ROUND },
    { ...along(barbs, n1, HEAD_WIDTH / 2), r: BARB_ROUND },
    { ...along(neck, n1, h1) },
  ];
  const start: Corner[] = [along(born, n0, h0), along(born, n0, -h0)];
  if (line.length === 2) return outline([...start, ...head], { from: 0, radius: h0 });
  // The L: its width goes on growing through the corner, which is drawn once, as part of the outline.
  const elbow = line[1]!;
  const toElbow = Math.hypot(elbow.x - born.x, elbow.y - born.y);
  const toNeck = Math.hypot(neck.x - elbow.x, neck.y - elbow.y);
  const hc = h0 + ((h1 - h0) * toElbow) / (toElbow + toNeck);
  const out = { x: (n0.x + n1.x) * hc, y: (n0.y + n1.y) * hc };
  const minus: Point = { x: elbow.x - out.x, y: elbow.y - out.y };
  const plus: Point = { x: elbow.x + out.x, y: elbow.y + out.y };
  // The corner on the outside of the turn is the one farther from the tip.
  const far = (p: Point): number => Math.hypot(p.x - tip.x, p.y - tip.y);
  const outerIsMinus = far(minus) > far(plus);
  return outline([...start, { ...minus, r: outerIsMinus ? ELBOW_ROUND : 0 }, ...head, { ...plus, r: outerIsMinus ? 0 : ELBOW_ROUND }], { from: 0, radius: h0 });
}

/** Where an arrow fades in: from faint at its start to full, along its first stretch. */
export function fadeOf(from: Cell, to: Cell): { x1: number; y1: number; x2: number; y2: number } {
  const line = spine(from, to);
  const first = unit(line[0]!, line[1]!);
  const start = along(line[0]!, first, START);
  const end = along(start, first, Math.min(FADE_SQUARES, lengthOf(from, to) * FADE_SHARE));
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
}

/* ---------- ink ---------- */

/** The two inks: the usual one, and the second one drawn with Maiusc. */
export const INK = { fill: '#15171a', line: '#f5f5ec', fillAlpha: 0.58, lineAlpha: 0.55, ringAlpha: 0.55 } as const;
export const CREAM = { fill: '#fbfbf2', line: '#15171a', fillAlpha: 0.72, lineAlpha: 0.5, ringAlpha: 0.72 } as const;

/** An arrow reads when its body, or the thin line around it, stands out this much from the square. */
export const READS = 1.7;
/** Never more opaque than this: an arrow lies over the pieces without covering them. */
const MOST = 0.86;

export interface Alphas {
  readonly fill: number;
  readonly line: number;
  /** The circle, and the thin line it gets only on a board where the ring alone would not read. */
  readonly ring: number;
  readonly ringLine: number;
}

/** How well a shape of this ink reads on a square: the better of its body and its thin line. */
export function reads(ink: { fill: string; line: string }, square: string, fill: number, line: number): number {
  const body = blend(square, ink.fill, fill);
  return Math.max(contrast(body, square), contrast(blend(body, ink.line, line), square));
}

/**
 * The opacities of an ink on a board of these two colours. The usual ones
 * where they are enough; on a board where a shape would not read (colours of
 * mine, a very dark or a very pale board) the opacity goes up, never the
 * thickness.
 */
export function alphasFor(ink: typeof INK | typeof CREAM, light: string, dark: string): Alphas {
  const worst = (fill: number, line: number): number => Math.min(reads(ink, light, fill, line), reads(ink, dark, fill, line));
  let fill: number = ink.fillAlpha;
  let line: number = ink.lineAlpha;
  while (worst(fill, line) < READS && (fill < MOST || line < MOST)) {
    // Whichever helps more goes up one step.
    const moreFill = fill < MOST ? worst(Math.min(MOST, fill + 0.04), line) : -1;
    const moreLine = line < MOST ? worst(fill, Math.min(MOST, line + 0.04)) : -1;
    if (moreFill >= moreLine) fill = Math.min(MOST, fill + 0.04);
    else line = Math.min(MOST, line + 0.04);
  }
  // The ring has no thin line of its own, unless the board asks for one.
  const ringReads = (alpha: number): number => Math.min(contrast(blend(light, ink.fill, alpha), light), contrast(blend(dark, ink.fill, alpha), dark));
  let ring: number = ink.ringAlpha;
  while (ringReads(ring) < READS && ring < MOST) ring = Math.min(MOST, ring + 0.04);
  const ringLine = ringReads(ring) < READS ? line : 0;
  const round = (n: number): number => Math.round(n * 100) / 100;
  return { fill: round(fill), line: round(line), ring: round(ring), ringLine: round(ringLine) };
}
