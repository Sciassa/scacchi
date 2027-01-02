/**
 * The flight of a piece: it leaves the board, comes towards whoever watches,
 * turns on itself and falls back on its square, while the board leans and
 * the view follows it. Here are only the numbers: where the piece, its
 * shadow and the view are at every instant, sampled sixty times a second.
 * `air.ts` turns them into keyframes of `transform` and `opacity`.
 *
 * Lengths are in squares, angles in degrees, times in milliseconds. The
 * board is seen from a distance of `DISTANCE` squares; a point `z` squares
 * above it looks bigger, and that is all the size a flying piece ever gets:
 * it is drawn once, big, and only brought closer.
 */
import type { Role } from 'chessops/types';

import type { Cell } from './geometry';

/** How far the eye is from the board, in squares. */
export const DISTANCE = 12.87;
/** A flying piece is drawn this many times the side of a square, and never shown bigger. */
export const DRAWN = 3.4;
/** How long the board takes to lie flat again after the piece has landed. */
export const SETTLE = 900;
/** One sample every sixtieth of a second: between two of them the compositor draws a straight line. */
const STEP = 1000 / 60;

export interface Character {
  /** How big the piece looks at the top of its flight, in squares of the board as it is then. */
  readonly size: number;
  readonly turns: number;
  /** From take-off to impact. */
  readonly ms: number;
  /** How hard it lands: what the board and the pieces around feel. */
  readonly weight: number;
  /** How much it leans towards where it goes. */
  readonly lean: number;
}

/** The same language, six characters. */
export const CHARACTERS: Readonly<Record<Role, Character>> = {
  pawn: { size: 1.55, turns: 1, ms: 1250, weight: 0.6, lean: 1 },
  knight: { size: 2.4, turns: 1, ms: 1700, weight: 1, lean: 1 },
  bishop: { size: 2.15, turns: 1, ms: 1500, weight: 0.9, lean: 2.2 },
  rook: { size: 1.8, turns: 1, ms: 1600, weight: 1.9, lean: 0.3 },
  queen: { size: 2.6, turns: 2, ms: 2000, weight: 1.2, lean: 1 },
  king: { size: 1.6, turns: 1, ms: 1900, weight: 0.8, lean: 0.3 },
};

/**
 * How much of a flight a move gets.
 *   full   Geniale, the move of «Qui.», the piece that gives mate
 *   short  Grande mossa: one turn, about 1.1 s, the view half way
 *   low    the moves that show why, and every flight with the sober effects: low, no turn, the view almost still
 */
export type Cut = 'full' | 'short' | 'low';

interface CutShape {
  /** Of the size the piece gains at the top. */
  readonly rise: number;
  /** Of the view: lean, turn and zoom. */
  readonly view: number;
  readonly turns: boolean;
  /** The longest it may last. */
  readonly most: number;
}

const CUTS: Readonly<Record<Cut, CutShape>> = {
  full: { rise: 1, view: 1, turns: true, most: 2000 },
  short: { rise: 0.62, view: 0.5, turns: true, most: 1100 },
  low: { rise: 0.4, view: 0.14, turns: false, most: 1100 },
};

/** The cut a move gets at an intensity of the effects: the sober ones fly low. */
export const cutAt = (cut: Cut, force: number): Cut => (force < 1 ? 'low' : cut);

/** How long the flight of a piece lasts, from take-off to impact. */
export function flightTime(role: Role, cut: Cut): number {
  const shape = CUTS[cut];
  const own = CHARACTERS[role].ms;
  return cut === 'full' ? own : Math.min(shape.most, Math.round(own * 0.72));
}

/** Where the board is in the window, in pixels: read once, before take-off. */
export interface Frame {
  readonly left: number;
  readonly top: number;
  readonly size: number;
  readonly width: number;
  readonly height: number;
}

/** The view at an instant: the board is moved, brought closer, leaned back and turned. */
export interface View {
  readonly x: number;
  readonly y: number;
  /** Towards the eye. */
  readonly push: number;
  readonly zoom: number;
  readonly pitch: number;
  readonly turn: number;
}

/** A piece in the air at an instant. */
export interface Pose {
  /** The square it is over, as column and row on the screen: not whole numbers, on the way. */
  readonly x: number;
  readonly y: number;
  /** Above the board. */
  readonly z: number;
  /** Turns it back towards the eye, against the turn and the lean of the board. */
  readonly face: number;
  readonly pitch: number;
  /** In its own plane. */
  readonly roll: number;
  /** The turn on itself. */
  readonly yaw: number;
  readonly scale: number;
  /** From 0, flat as on the board, to 1. */
  readonly thick: number;
  readonly alpha: number;
}

/** The shadow of a flying piece at an instant, on the board. */
export interface Cast {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly long: number;
  /** The short, dark one, there while the piece touches the board. */
  readonly near: number;
  /** The wide, soft one, which moves away as the piece rises. */
  readonly far: number;
}

export interface Flight {
  /** The whole of it, until the board lies flat again. */
  readonly ms: number;
  /** When the piece hits its square. */
  readonly impact: number;
  readonly times: readonly number[];
  readonly view: readonly View[];
  readonly pose: readonly Pose[];
  readonly cast: readonly Cast[];
  /** How much the board is out of focus: the opacity of its blurred copy. */
  readonly blur: readonly number[];
  /** How much of the view there is: 0 at rest, 1 in the middle of the flight. */
  readonly amount: readonly number[];
  readonly weight: number;
}

const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
/** Smooth from 0 at `a` to 1 at `b`. */
export const smooth = (t: number, a: number, b: number): number => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, f: number): number => a + (b - a) * f;
const rad = (degrees: number): number => (degrees * Math.PI) / 180;
/** What a blow leaves: a swing that dies out. `seconds` after it. */
export const pulse = (seconds: number, speed = 26, damping = 6.5): number =>
  seconds > 0 ? Math.exp(-damping * seconds) * Math.sin(speed * seconds) : 0;

/**
 * The instants sampled for something that lasts `ms`: one every sixtieth of
 * a second, and each of `marks` exactly, so that a blow falls on a sample.
 */
export function clock(ms: number, marks: readonly number[] = []): number[] {
  const count = Math.max(2, Math.ceil(ms / STEP));
  const times = Array.from({ length: count + 1 }, (_, i) => (ms * i) / count);
  for (const mark of marks) {
    if (mark <= 0 || mark >= ms) continue;
    // The nearest sample moves onto the mark: the count stays the same.
    let near = 1;
    for (let i = 1; i < count; i++) if (Math.abs(times[i]! - mark) < Math.abs(times[near]! - mark)) near = i;
    times[near] = mark;
  }
  return times;
}

export interface ViewShape {
  readonly zoom: number;
  readonly pitch: number;
  readonly turn: number;
}
const VIEW: ViewShape = { zoom: 0.3, pitch: 26, turn: 4 };

/** The view that follows a point of the board, `amount` of the way in, `kick` being what a blow adds. */
export function viewOf(at: { x: number; y: number }, amount: number, shape: ViewShape, kick = 0): View {
  const zoom = 1 + shape.zoom * amount;
  return {
    x: -(at.x + 0.5 - 4) * (zoom - 1) * 0.9,
    y: -(at.y + 0.5 - 4) * (zoom - 1) * 0.9 - 0.3 * amount * (shape.pitch / VIEW.pitch),
    push: -0.22 * kick,
    zoom,
    pitch: shape.pitch * amount + kick * 4.5,
    turn: shape.turn * amount,
  };
}

/** Where a point above the board is seen, in squares from the middle of the board, and how big things look there. */
export function seen(view: View, x: number, y: number, z: number): { x: number; y: number; scale: number } {
  const turn = rad(view.turn);
  const pitch = rad(view.pitch);
  const px = x - 3.5;
  const py = y - 3.5;
  const rx = px * Math.cos(turn) - py * Math.sin(turn);
  const ry = px * Math.sin(turn) + py * Math.cos(turn);
  const ty = ry * Math.cos(pitch) - z * Math.sin(pitch);
  const tz = ry * Math.sin(pitch) + z * Math.cos(pitch);
  const depth = DISTANCE - (tz * view.zoom + view.push);
  const near = DISTANCE / Math.max(0.5, depth);
  return { x: (rx * view.zoom + view.x) * near, y: (ty * view.zoom + view.y) * near, scale: view.zoom * near };
}

/**
 * Where the middle of a flying piece is above the board. The higher it is,
 * the more it is pulled towards the middle of the board and down the leaning
 * board, so that on the screen it stays above the square it is flying over.
 */
export function aloft(view: View, x: number, y: number, z: number): { x: number; y: number; z: number } {
  const pull = 1 - ((z * view.zoom) / DISTANCE) * 0.72;
  return { x: 3.5 + (x - 3.5) * pull, y: 3.5 + (y - 3.5) * pull + z * Math.tan(rad(view.pitch)) * 0.9, z };
}

/** How big a piece at `z` above a square looks, in squares of the board as the view shows it. */
const sizeAt = (view: View, x: number, y: number, z: number): number => {
  const at = aloft(view, x, y, z);
  return seen(view, at.x, at.y, at.z).scale / view.zoom;
};

/** Half of what a piece takes on the screen, in its own squares: its picture, leaning as far as it ever does. */
const REACH = 0.64;

/**
 * By how much the view must move, instant by instant, for the pieces in the
 * air to stay inside the window: in squares, to add to the view. The view
 * follows the piece only as far as it has to, and without a jerk: what each
 * instant needs is evened out with the instants around it, and then each is
 * given exactly what it still lacks.
 */
export function shiftToFit(
  frame: Frame,
  view: readonly View[],
  amount: readonly number[],
  times: readonly number[],
  bodies: readonly (readonly Pose[])[],
  margin = 6,
): { x: number; y: number }[] {
  type Shift = { x: number; y: number };
  const inAir = view.map((_, i) => (amount[i]! < 0.05 ? [] : bodies.map((b) => b[i]!).filter((p) => p.alpha > 0 && (p.z > 0.05 || p.thick > 0))));
  /** The nearest shift to `from` that keeps the pieces of this instant inside. */
  const fit = (i: number, from: Shift): Shift => {
    const poses = inAir[i]!;
    const v = view[i]!;
    const shift = { ...from };
    if (!poses.length) return shift;
    // How many pixels one square of the view is worth here, each way.
    const here = boxOf(frame, v, poses[0]!);
    const perX = Math.max(1, boxOf(frame, { ...v, x: v.x + 1 }, poses[0]!).left - here.left);
    const perY = Math.max(1, boxOf(frame, { ...v, y: v.y + 1 }, poses[0]!).top - here.top);
    for (let round = 0; round < 12; round++) {
      const moved = { ...v, x: v.x + shift.x, y: v.y + shift.y };
      const out = { left: 0, right: 0, up: 0, down: 0 };
      for (const pose of poses) {
        const box = boxOf(frame, moved, pose);
        out.left = Math.max(out.left, margin - box.left);
        out.right = Math.max(out.right, box.right - (frame.width - margin));
        out.up = Math.max(out.up, margin - box.top);
        out.down = Math.max(out.down, box.bottom - (frame.height - margin));
      }
      const dx = out.left - out.right;
      const dy = out.up - out.down;
      if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) break;
      // Too big for the window on both sides: the middle is the best there is.
      shift.x += (out.left > 0 && out.right > 0 ? dx / 2 : dx) / perX;
      shift.y += (out.up > 0 && out.down > 0 ? dy / 2 : dy) / perY;
    }
    return shift;
  };
  const evened = (shifts: Shift[]): Shift[] =>
    shifts.map((_, i) => {
      let x = 0;
      let y = 0;
      let n = 0;
      const add = (j: number): void => {
        x += shifts[j]!.x;
        y += shifts[j]!.y;
        n++;
      };
      for (let j = i; j >= 0 && times[i]! - times[j]! <= SPREAD; j--) add(j);
      for (let j = i + 1; j < shifts.length && times[j]! - times[i]! <= SPREAD; j++) add(j);
      return { x: x / n, y: y / n };
    });
  let shifts = view.map((_, i) => fit(i, { x: 0, y: 0 }));
  for (let round = 0; round < 5; round++) {
    shifts = evened(shifts).map((shift, i) =>
      // With nothing in the air the board goes back to its place as the view does.
      inAir[i]!.length ? fit(i, shift) : { x: shift.x * Math.min(1, amount[i]! * 1.2), y: shift.y * Math.min(1, amount[i]! * 1.2) },
    );
  }
  shifts[shifts.length - 1] = { x: 0, y: 0 };
  return shifts;
}

/** Over how long the view evens out what one instant needs of it, in milliseconds each way. */
const SPREAD = 160;

/** The rectangle a piece in the air takes in the window, in pixels: what must stay inside. */
export function boxOf(frame: Frame, view: View, pose: Pose): { left: number; top: number; right: number; bottom: number } {
  const side = frame.size / 8;
  const at = aloft(view, pose.x, pose.y, pose.z);
  const p = seen(view, at.x, at.y, at.z);
  const half = REACH * p.scale * pose.scale * side;
  const x = frame.left + frame.size / 2 + p.x * side;
  const y = frame.top + frame.size / 2 + p.y * side;
  return { left: x - half, top: y - half, right: x + half, bottom: y + half };
}

/** The shadow a piece at a height casts on the board. The light comes from above, a little from the left. */
function castOf(x: number, y: number, z: number, yaw: number, alpha: number): Cast {
  const grow = 1 + z * 0.09;
  return {
    x: x + z * 0.07,
    y: y + z * 0.25,
    wide: grow * Math.max(0.12, Math.abs(Math.cos(rad(yaw)))),
    long: grow,
    near: alpha * (1 - clamp(z / 1.6)),
    far: alpha * clamp(z / 1.2) * (0.62 - 0.3 * clamp(z / 7)),
  };
}

/** How high the piece is, from 0 to 1, along its flight `f` (0 at take-off, 1 at impact). */
function lift(f: number): number {
  const up = 1 - (1 - clamp((f - 0.1) / 0.38)) ** 3;
  const down = clamp((f - 0.76) / 0.24) ** 2.6;
  return up * (1 - down);
}

export interface FlightRequest {
  readonly role: Role;
  /** On the screen: the board may be turned. */
  readonly from: Cell;
  readonly to: Cell;
  readonly cut: Cut;
  readonly frame: Frame;
  /** The view stays where the flight leaves it, for what comes next (the king of a checkmate). */
  readonly hold?: boolean;
}

/** The pose of the piece at an instant of its flight, under a view. */
function poseIn(view: View, x: number, y: number, z: number, spin: { yaw: number; roll: number; pitch: number }, scale: number, thick: number): Pose {
  const capped = Math.min(z, 8 / view.zoom);
  // Low down it lies as the board does; higher up it turns to face the eye.
  const up = clamp(capped / 1.58);
  return {
    x,
    y,
    z: capped + 0.09 * thick,
    face: -view.turn * up,
    pitch: -view.pitch * 0.8 * up + spin.pitch,
    roll: spin.roll,
    yaw: spin.yaw,
    scale,
    thick,
    alpha: 1,
  };
}

/**
 * The flight of one piece from a square to another. It crouches (0–10%),
 * rises fast and slows at the top (10–48%), hangs while it ends its turn and
 * moves over its square (to 76%), and falls, faster and faster.
 */
export function flight({ role, from, to, cut, frame, hold = false }: FlightRequest): Flight {
  const character = CHARACTERS[role];
  const shape = CUTS[cut];
  const T = flightTime(role, cut);
  const ms = T + (hold ? 0 : SETTLE);
  const times = clock(ms, [T, T + 30]);
  const dx = to.col - from.col;
  // The shorter flight is one turn for every piece, the queen too.
  const turns = !shape.turns ? 0 : cut === 'short' ? 1 : character.turns;
  const shapeOfView: ViewShape = { zoom: VIEW.zoom * shape.view, pitch: VIEW.pitch * shape.view, turn: (dx >= 0 ? 4 : -5) * shape.view };
  const weight = character.weight * (cut === 'full' ? 1 : cut === 'short' ? 0.7 : 0.4);

  const amount = times.map((t) => smooth(t, 0, 520) * (hold ? 1 : 1 - smooth(t, T + 250, T + 850)));
  const ground = times.map((t) => {
    const m = smooth(t / T, 0.14, 0.84);
    return { x: mix(from.col, to.col, m), y: mix(from.row, to.row, m) };
  });
  // The blow dies out, and is wholly gone when the board is given back.
  const fades = (t: number): number => 1 - smooth(t, ms - 250, ms - 20);
  const view = times.map((t, i) => viewOf(ground[i]!, amount[i]!, shapeOfView, pulse((t - T) / 1000) * weight * (hold ? 1 : fades(t))));

  const target = 1 + (character.size - 1) * shape.rise;
  const height = (h: number, t: number): number => {
    const f = clamp(t / T);
    // It does not hang dead still: a breath of movement while it is up.
    const sway = f > 0.1 && f < 0.9 ? Math.sin((f - 0.1) * 9) * 0.14 * shape.rise : 0;
    return Math.max(0, h * lift(f) + sway);
  };
  // The height that makes it look as big as its character says, wherever on the board it flies.
  let low = 0;
  let high = 9;
  for (let round = 0; round < 18; round++) {
    const h = (low + high) / 2;
    let most = 0;
    for (let i = 0; i < times.length; i++) {
      const z = Math.min(height(h, times[i]!), 8 / view[i]!.zoom);
      most = Math.max(most, sizeAt(view[i]!, ground[i]!.x, ground[i]!.y, z));
    }
    if (most > target) high = h;
    else low = h;
  }
  const h = (low + high) / 2;

  const pose = times.map((t, i): Pose => {
    const f = clamp(t / T);
    const crouch = smooth(f, 0, 0.1) * (1 - smooth(f, 0.1, 0.18));
    const q = smooth(f, 0.16, 0.8);
    const spin = {
      yaw: turns ? 360 * turns * q : Math.sin(q * Math.PI * 2) * 24 * shape.rise * 2,
      roll: Math.sin(q * Math.PI) * (dx < 0 ? -13 : 13) * character.lean * shape.view ** 0.5,
      pitch: -Math.sin(q * Math.PI) * 12 * shape.rise,
    };
    // Thick as soon as it leaves the board, flat again as it touches it.
    const thick = smooth(t, 0, 110) * (1 - smooth(t, T - 70, T + 30));
    return poseIn(view[i]!, ground[i]!.x, ground[i]!.y, height(h, t), spin, 1 - 0.1 * crouch, t > T + 30 ? 0 : thick);
  });

  const shift = shiftToFit(frame, view, amount, times, [pose]);
  const placed = view.map((v, i) => ({ ...v, x: v.x + shift[i]!.x, y: v.y + shift[i]!.y }));

  return {
    ms,
    impact: T,
    times,
    view: placed,
    pose,
    cast: pose.map((p, i) => castOf(ground[i]!.x, ground[i]!.y, Math.max(0, p.z - 0.09 * p.thick), p.yaw, times[i]! > T + 30 ? 0 : 1)),
    blur: times.map((t) => smooth(t, 60, 560) * (1 - smooth(t, T - 150, T - 10)) * Math.min(1, shape.view * 2)),
    amount,
    weight,
  };
}

/**
 * A piece that has been hit: thrown off its square, rolling, and gone before
 * it comes down. `dx`, `dy` is the way the piece that hit it was going.
 * It starts at `impact`; before that it is not there.
 */
export function flung(times: readonly number[], impact: number, view: readonly View[], at: Cell, dx: number, dy: number, force = 1): Pose[] {
  const length = Math.hypot(dx, dy) || 1;
  // Away along the blow, and always a little up the board: off it, not across it.
  const wayX = (dx / length) * 2.1 * force + (dx === 0 ? 0.9 : 0);
  const wayY = (dy / length) * 1.5 * force - 1.1;
  const side = wayX < 0 ? -1 : 1;
  return times.map((t, i): Pose => {
    const u = (t - impact) / 1000;
    if (u < 0) return { x: at.col, y: at.row, z: 0, face: 0, pitch: 0, roll: 0, yaw: 0, scale: 1, thick: 0, alpha: 0 };
    const e = 1 - (1 - clamp(u / 0.9)) ** 2;
    const z = Math.sin(Math.PI * clamp(u / 0.95)) * 2.3 * force + 0.15;
    const v = view[i]!;
    // Off its square it faces whoever watches, whatever the board is doing, and turns only in ways its
    // thickness can show: rolling flat before the eye, and about its own axis. Leaning any other way
    // its layers would come apart like sheets of paper.
    const free = smooth(u, 0, 0.1);
    return {
      x: at.col + wayX * e,
      y: at.row + wayY * e,
      z,
      face: -v.turn * free,
      pitch: -v.pitch * free,
      roll: side * 250 * e,
      yaw: side * 170 * u,
      scale: 1,
      thick: smooth(u, 0, 0.05),
      alpha: 1 - smooth(u, 0.5, 0.85),
    };
  });
}

/** How long a piece that has been hit is in the air. */
export const FLUNG = 900;

/** The pieces near a blow start: how much each one jumps and how late, by its distance in squares. */
export function jolt(distance: number, weight: number): { delay: number; height: number } {
  return { delay: distance * 35, height: Math.exp(-distance * 0.38) * 0.1 * Math.min(1.6, weight) };
}

/* ---------- checkmate ---------- */

export interface MateRequest {
  readonly role: Role;
  readonly from: Cell;
  readonly to: Cell;
  readonly king: Cell;
  readonly cut: Cut;
  readonly frame: Frame;
}

export interface Mate extends Flight {
  /** The king: rises, turns once and falls flat. Before `rises` it is not in the air. */
  readonly king: readonly Pose[];
  readonly kingCast: readonly Cast[];
  readonly rises: number;
  /** When the king hits the board. */
  readonly falls: number;
  /** Which way the king lies, in degrees. */
  readonly lies: number;
  /** The second time the board goes out of focus, for the king. */
  readonly blurAgain: readonly number[];
}

/** After the blow the light runs to the king, and then the king goes. */
/** The king after the blow: how long he waits, and how long he is in the air. Shorter where the whole must be short. */
const KING = { full: { waits: 200, ms: 1150 }, short: { waits: 120, ms: 800 }, low: { waits: 120, ms: 800 } } as const;
/** A king that has fallen lies on its side. */
export const LIES = 86;

/**
 * Checkmate: the piece that gives it flies and lands, the view goes to the
 * king, the king rises, turns once and falls flat; then the board comes back.
 */
export function mate({ role, from, to, king, cut, frame }: MateRequest): Mate {
  const shape = CUTS[cut];
  // The piece that mates never takes longer than a knight: the king is still to fall.
  const T = Math.min(flightTime(role, cut), MATE_FLIGHT);
  const character = { ...CHARACTERS[role], ms: T };
  const rises = T + KING[cut].waits;
  const falls = rises + KING[cut].ms;
  const ms = falls + 620;
  const times = clock(ms, [T, T + 30, rises, falls]);
  const dx = to.col - from.col;
  const turns = shape.turns ? Math.min(1, character.turns) : 0;
  const weight = character.weight * (cut === 'full' ? 1 : 0.4);
  const side = king.col > 4 ? -1 : 1;

  const amount = times.map((t) => smooth(t, 0, 520) * (1 - smooth(t, falls + 150, falls + 600)));
  const ground = times.map((t) => {
    const m = smooth(t / T, 0.14, 0.84);
    return { x: mix(from.col, to.col, m), y: mix(from.row, to.row, m) };
  });
  // After the blow the view leaves the piece for the king.
  const eye = times.map((t, i) => {
    const q = smooth(t, T, T + 700);
    return { x: mix(ground[i]!.x, king.col, q), y: mix(ground[i]!.y, king.row, q), q };
  });
  const view = times.map((t, i) => {
    const kick = pulse((t - T) / 1000) * weight + pulse((t - falls) / 1000) * 0.9 * shape.view ** 0.5;
    return viewOf(eye[i]!, amount[i]!, { zoom: VIEW.zoom * shape.view, pitch: VIEW.pitch * shape.view, turn: mix(dx >= 0 ? 4 : -5, -4 * side, eye[i]!.q) * shape.view }, kick);
  });

  const target = 1 + (character.size - 1) * shape.rise;
  const height = (h: number, t: number): number => Math.max(0, h * lift(clamp(t / T)));
  let low = 0;
  let high = 9;
  for (let round = 0; round < 18; round++) {
    const h = (low + high) / 2;
    let most = 0;
    for (let i = 0; i < times.length && times[i]! <= T; i++) {
      most = Math.max(most, sizeAt(view[i]!, ground[i]!.x, ground[i]!.y, Math.min(height(h, times[i]!), 8 / view[i]!.zoom)));
    }
    if (most > target) high = h;
    else low = h;
  }
  const h = (low + high) / 2;
  const pose = times.map((t, i): Pose => {
    const f = clamp(t / T);
    const crouch = smooth(f, 0, 0.1) * (1 - smooth(f, 0.1, 0.18));
    const q = smooth(f, 0.16, 0.8);
    const spin = {
      yaw: turns ? 360 * turns * q : Math.sin(q * Math.PI * 2) * 48 * shape.rise,
      roll: Math.sin(q * Math.PI) * (dx < 0 ? -13 : 13) * character.lean * shape.view ** 0.5,
      pitch: -Math.sin(q * Math.PI) * 12 * shape.rise,
    };
    const thick = t > T + 30 ? 0 : smooth(t, 0, 110) * (1 - smooth(t, T - 70, T + 30));
    return { ...poseIn(view[i]!, ground[i]!.x, ground[i]!.y, height(h, t), spin, 1 - 0.1 * crouch, thick), alpha: t > T + 30 ? 0 : 1 };
  });

  // The king: up, one turn, and down on its side.
  const kingHeight = 2.9 * (0.35 + 0.65 * shape.rise);
  const kingPose = times.map((t, i): Pose => {
    const f = clamp((t - rises) / KING[cut].ms);
    if (t < rises) return { x: king.col, y: king.row, z: 0, face: 0, pitch: 0, roll: 0, yaw: 0, scale: 1, thick: 0, alpha: 0 };
    const z = Math.sin(Math.PI * f ** 0.8) * kingHeight;
    const fall = smooth(f, 0.55, 1) ** 1.5;
    const spin = { yaw: shape.turns ? 360 * smooth(f, 0.05, 0.7) : 0, roll: LIES * side * fall, pitch: 0 };
    const thick = smooth(f, 0, 0.08) * (1 - smooth(f, 0.95, 1));
    return { ...poseIn(view[i]!, king.col, king.row, z, spin, 1, thick), alpha: t > falls ? 0 : 1 };
  });

  const shift = shiftToFit(frame, view, amount, times, [pose, kingPose]);
  const placed = view.map((v, i) => ({ ...v, x: v.x + shift[i]!.x, y: v.y + shift[i]!.y }));

  return {
    ms,
    impact: T,
    times,
    view: placed,
    pose,
    cast: pose.map((p, i) => castOf(ground[i]!.x, ground[i]!.y, Math.max(0, p.z - 0.09 * p.thick), p.yaw, p.alpha)),
    blur: times.map((t) => smooth(t, 60, 560) * (1 - smooth(t, T - 150, T - 10)) * Math.min(1, shape.view * 2)),
    blurAgain: times.map((t) => smooth(t, rises, rises + 260) * (1 - smooth(t, falls - 150, falls - 10)) * Math.min(1, shape.view * 2)),
    amount,
    weight,
    king: kingPose,
    kingCast: kingPose.map((p) => castOf(king.col, king.row, Math.max(0, p.z - 0.09 * p.thick), p.yaw, p.alpha)),
    rises,
    falls,
    lies: LIES * side,
  };
}

/** The longest a mating piece is in the air: the king has his own turn after it. */
const MATE_FLIGHT = 1600;

/** When the piece of a move with a flight lands, after the move starts: the lamps of the room wait for it. */
export const impactTime = (role: Role, cut: Cut, mating = false): number => {
  const ms = flightTime(role, cut);
  return mating ? Math.min(MATE_FLIGHT, ms) : ms;
};
