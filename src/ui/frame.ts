/**
 * Where the one board of the app stands, for each kind of screen.
 *
 * The board takes the height of the window; what is left goes to the zones
 * beside it. A window docked next to another one keeps the board as large
 * and gives up zone width instead. Pure numbers: no DOM here.
 */
import type { ViewId } from './sections';

/** How a screen arranges itself around the board. */
export type Arrangement =
  /** Board in the middle, a zone on each side. */
  | 'centre'
  /** Board against the bar, one wide zone to its right. */
  | 'left'
  /** As `left`, for a zone that holds a table: in a window too narrow for both, the board gives up some size. */
  | 'table'
  /** Board smaller and higher, with a full-width strip below it. */
  | 'review';

export interface Frame {
  /** Left edge, top edge and side of the board, in CSS pixels. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** True when zones do not fit beside the board: everything stacks in one column. */
  readonly narrow: boolean;
  /** Width of the bar, and the size of 1rem, at this window size. */
  readonly rail: number;
  readonly rem: number;
}

export const ARRANGEMENT: Readonly<Record<ViewId, Arrangement>> = {
  gioca: 'centre',
  rivedi: 'review',
  allenati: 'centre',
  aperture: 'table',
  osserva: 'left',
  aspetto: 'left',
  crediti: 'left',
};

/**
 * A section may arrange itself in more than one way: Rivedi keeps the board
 * large while a game is being chosen, and makes room below it once one is open.
 */
export function arrangementOf(view: ViewId, rest: readonly string[]): Arrangement {
  if (view === 'rivedi') return rest.length > 0 ? 'review' : 'left';
  // Allenati opens on a proposal beside a large board; a run or an ending has the board in the middle.
  if (view === 'allenati') return rest.length > 0 && rest[0] !== 'tempo' ? 'centre' : 'left';
  // Aperture keeps the board large beside the three columns; training the repertoire has it in the middle.
  if (view === 'aperture') return rest[0] === 'repertorio' ? 'centre' : 'table';
  return ARRANGEMENT[view];
}

/** The size of 1rem: the same formula as `html { font-size }` in tokens.css. */
export const remFor = (width: number, height: number): number =>
  Math.min(30, Math.max(15, Math.min(height * 0.01667, width * 0.0094)));

/** Width of the rail in rem, as in tokens.css. */
const RAIL = 5.6;
/** The least a zone needs to hold its text, in rem. */
const ZONE_MIN: Readonly<Record<Arrangement, number>> = { centre: 2 * 15.5, left: 20, table: 34, review: 2 * 15.5 };
/** Below this share of the height the board is too small to sit beside anything. */
const SMALLEST = 0.62;

/** A whole number of pixels per square, so that no square falls between two pixels. */
const snap = (size: number): number => Math.floor(size / 8) * 8;

export function frameFor(arrangement: Arrangement, width: number, height: number): Frame {
  const rem = remFor(width, height);
  const rail = RAIL * rem;
  const room = width - rail;
  const tall = arrangement === 'review' ? Math.min(height * 0.755, width * 0.4) : height * 0.955;
  const size = snap(Math.min(tall, room - ZONE_MIN[arrangement] * rem));

  if (size < height * SMALLEST * (arrangement === 'review' ? 0.755 : 1)) {
    return { x: 0, y: 0, size: width, narrow: true, rail, rem };
  }
  if (arrangement === 'review') {
    const share = width / height > 2 ? 0.4 : 0.42;
    return { x: Math.round(rail + (room - size) * share), y: Math.round(height * 0.022), size, narrow: false, rail, rem };
  }
  const y = Math.round((height - size) / 2);
  const x = arrangement === 'centre' ? Math.round(rail + (room - size) / 2) : Math.round(rail + rem * 0.6);
  return { x, y, size, narrow: false, rail, rem };
}

/**
 * The transform that makes a box at `to` look as if it were still at `from`:
 * the start of the journey. The origin of the transform is the top left corner.
 */
export function journey(from: Pick<Frame, 'x' | 'y' | 'size'>, to: Pick<Frame, 'x' | 'y' | 'size'>): string {
  const scale = from.size / to.size;
  return `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${scale})`;
}
