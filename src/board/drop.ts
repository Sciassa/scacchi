/**
 * What a piece does when it is let go after being dragged: three ways of
 * landing, chosen in Aspetto. Pure numbers and keyframes; the board runs
 * them (`Board.land`), so that `stop()` can cancel them like everything else.
 *
 *   appoggio      comes down, presses the square a little, stops      230 ms
 *   oscillazione  leans while carried, then rocks on its base         460 ms
 *   rimbalzo      falls, squashes for an instant, bounces once        340 ms
 *
 * In every one the piece first glides to the centre of its square, in 90 to
 * 130 ms. Only `transform` moves. The glide and the landing are two
 * animations added together, because they have different lengths.
 */
export const DROP_STYLES = ['appoggio', 'oscillazione', 'rimbalzo'] as const;
export type DropStyle = (typeof DROP_STYLES)[number];
export const DEFAULT_DROP: DropStyle = 'oscillazione';

/** The setting shared by every board: written by the preferences, read when a piece is let go. */
export const drop: { style: DropStyle } = { style: DEFAULT_DROP };

/** How far a carried piece may lean, in degrees. */
export const MAX_TILT = 16;
/** The least a piece rocks when it is let go, even if it was held still. */
const LEAST_ROCK = 6;
/** How much bigger a piece is while it is in the hand. */
export const HELD_SCALE = 1.1;
/** The same at an intensity: the sober effects lift less. */
export const heldScale = (force = 1): number => 1 + (HELD_SCALE - 1) * force;
/**
 * A piece in the hand is drawn at its real size (a bigger box, not a scaled
 * picture: its edges stay sharp) and turns around its base, which stays
 * where it was: the piece grows upwards from the square.
 */
export const BASE = 0.88;
/** How long a piece takes to rise into the hand: it starts at the press of the button. */
export const LIFT_TIME = 140;

const round = (value: number): string => String(Math.round(value * 1000) / 1000);

/** Where the piece was when it was let go. */
export interface Release {
  /** Its distance, in pixels, from the square it was picked up from. */
  readonly x: number;
  readonly y: number;
  /** How much it was leaning, in degrees. */
  readonly tilt: number;
  /** The side of a square, in pixels. */
  readonly cell: number;
  /**
   * True only while whoever owns the board is being told of the move: a move
   * played later (after asking somebody) finds the piece back on its square.
   */
  fresh: boolean;
}

/** How far above its place a piece in the hand is, for a landing that turns around the middle of the square: in hundredths of the square. */
const PRESS_DROP = 2.6;

/** One class for each landing: they must not be the ones a drag or another effect uses. */
export const PIVOTS = ['cb-land-press', 'cb-land-rock', 'cb-land-bounce'] as const;

export interface Landing {
  /** The glide to the centre of the square, in milliseconds. */
  readonly glide: number;
  /** The whole landing, in milliseconds. */
  readonly duration: number;
  readonly easing: string;
  /** The class that sets the point the piece turns and scales around. */
  readonly pivot: (typeof PIVOTS)[number];
  /** Added on top of the glide. The last one is always `none`. */
  readonly frames: Keyframe[];
}

/**
 * How a piece rises when it is picked up, the reverse of the way it will land.
 * The piece is already drawn at the size it has in the hand, around its base:
 * the frames are added to whatever moves it (a drag that begins half way goes
 * on from there) and end on nothing.
 */
export function lifting(style: DropStyle, force = 1): { duration: number; easing: string; frames: Keyframe[] } {
  const rest = 1 / heldScale(force);
  if (style === 'appoggio') {
    // The press, backwards: it gathers itself on the square for an instant, then comes up.
    return {
      duration: LIFT_TIME,
      easing: 'cubic-bezier(.2,.8,.2,1)',
      frames: [{ transform: `scale(${round(rest)})` }, { transform: `scale(${round(rest - 0.025 * force)})`, offset: 0.22 }, { transform: 'none' }],
    };
  }
  if (style === 'rimbalzo') {
    // The bounce, backwards: squashed, then up a little past the hand.
    return {
      duration: LIFT_TIME,
      easing: 'linear',
      frames: [
        { transform: `scale(${round(rest)})`, easing: 'ease-out' },
        { transform: `scale(${round(rest * (1 + 0.05 * force))},${round(rest * (1 - 0.08 * force))})`, offset: 0.3, easing: 'ease-out' },
        { transform: `scale(${round(1 - 0.02 * force)},${round(1 + 0.035 * force)})`, offset: 0.72, easing: 'ease-in-out' },
        { transform: 'none' },
      ],
    };
  }
  // The swing, backwards: it comes up leaning a little, and is upright in the hand.
  return {
    duration: LIFT_TIME,
    easing: 'linear',
    frames: [
      { transform: `scale(${round(rest)})`, easing: 'ease-out' },
      { transform: `rotate(${round(-3 * force)}deg) scale(${round(rest + (1 - rest) * 0.7)})`, offset: 0.45, easing: 'ease-in-out' },
      { transform: `rotate(${round(1.2 * force)}deg)`, offset: 0.8, easing: 'ease-out' },
      { transform: 'none' },
    ],
  };
}

export const GLIDE_EASING = 'cubic-bezier(.2,.8,.2,1)';
const GLIDE: Readonly<Record<DropStyle, number>> = { appoggio: 130, oscillazione: 110, rimbalzo: 90 };
export const LANDING_TIME: Readonly<Record<DropStyle, number>> = { appoggio: 230, oscillazione: 460, rimbalzo: 340 };
/** How long a landing lasts, with its glide: what a move in a game has to fit in. */
export const landingTime = (style: DropStyle): number => Math.max(GLIDE[style], LANDING_TIME[style]);

/**
 * The landing of a style. `tilt` is how the piece was leaning; `force` is
 * the intensity of the effects (1, or 0.45 for the sober ones): it brings
 * every angle, height and scale closer to rest, and leaves the times alone.
 */
export function landing(style: DropStyle, tilt: number, force = 1): Landing {
  const scale = (factor: number): number => 1 + (factor - 1) * force;
  const base = { glide: GLIDE[style], duration: LANDING_TIME[style] };
  if (style === 'appoggio') {
    return {
      ...base,
      easing: 'ease-out',
      pivot: 'cb-land-press',
      frames: [
        // In the hand it stood on its base, a little above the square: it comes down from there.
        { transform: `translateY(${round(-PRESS_DROP * force)}%) scale(${round(scale(1.12))})` },
        { transform: `scale(${round(scale(0.95))})`, offset: 0.55 },
        { transform: `scale(${round(scale(1.015))})`, offset: 0.8 },
        { transform: 'none' },
      ],
    };
  }
  if (style === 'rimbalzo') {
    return {
      ...base,
      easing: 'linear',
      pivot: 'cb-land-bounce',
      frames: [
        { transform: `translateY(${round(-9 * force)}%) scale(${round(scale(1.1))})`, easing: 'ease-in' },
        { transform: `scale(${round(scale(1.09))},${round(scale(0.87))})`, offset: 0.28, easing: 'ease-out' },
        { transform: `translateY(${round(-7 * force)}%) scale(${round(scale(0.97))},${round(scale(1.04))})`, offset: 0.56, easing: 'ease-in' },
        { transform: `scale(${round(scale(1.03))},${round(scale(0.97))})`, offset: 0.8, easing: 'ease-out' },
        { transform: 'none' },
      ],
    };
  }
  // A damped swing on the base: two full rockings, each smaller, and upright at the end.
  const side = tilt < 0 ? -1 : 1;
  const most = Math.max(LEAST_ROCK, Math.min(MAX_TILT, Math.abs(tilt))) * force;
  const frames: Keyframe[] = [];
  const STEPS = 24;
  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS;
    const angle = side * most * Math.exp(-3.6 * u) * Math.cos(u * Math.PI * 4) * (1 - u);
    const grow = 1 + (heldScale(force) - 1) * (1 - u) ** 6;
    frames.push(i === STEPS ? { transform: 'none' } : { transform: `rotate(${round(angle)}deg) scale(${round(grow)})` });
  }
  return { ...base, easing: 'linear', pivot: 'cb-land-rock', frames };
}

/** How a carried piece leans: it follows the speed of the hand, and comes upright when the hand stops. */
export interface Lean {
  /** The speed remembered, in squares: it fades by itself. */
  speed: number;
  /** The angle now, in degrees. */
  angle: number;
}

/** A frame of 60 Hz: the constants below are per frame at that rate, and are scaled to the real one. */
const FRAME = 1000 / 60;

/** The hand moved sideways by `squares`. */
export function push(lean: Lean, squares: number): void {
  lean.speed += squares * 45;
}

/**
 * One frame of leaning, `ms` after the one before: the same motion at 60 or
 * at 240 Hz. Returns true while there is still something to draw.
 */
export function sway(lean: Lean, ms: number, force = 1): boolean {
  const frames = Math.min(6, Math.max(0, ms / FRAME));
  lean.speed *= 0.86 ** frames;
  const target = Math.max(-MAX_TILT, Math.min(MAX_TILT, lean.speed * 1.1)) * force;
  lean.angle += (target - lean.angle) * (1 - 0.78 ** frames);
  if (Math.abs(lean.speed) < 0.02 && Math.abs(lean.angle) < 0.02) {
    lean.speed = 0;
    lean.angle = 0;
    return false;
  }
  return true;
}
