/**
 * The short version of a move, for games in progress: everything that
 * moves ends within 400 ms. Nothing is cut: the same animations run
 * faster, by one common rate.
 */
export const BRIEF_LIMIT = 400;
/** What is aimed for, a little under the limit: timers are not exact. */
const TARGET = 370;

export interface MoveShape {
  /** How far the piece travels, in squares. */
  readonly distance: number;
  readonly capture: boolean;
  readonly promotion: boolean;
  readonly castle: boolean;
  /** The piece was dragged there: there is no slide. */
  readonly dropped: boolean;
  /** How long the piece takes to land after being let go, in milliseconds: 0 or absent when it does not. */
  readonly landing?: number;
}

/** How long the slide of a piece lasts at full length, in milliseconds. */
export const slideTime = (distance: number): number => 170 + distance * 22;

/** How long an ordinary move lasts at full length, until its last animation ends. */
export function fullTime({ distance, capture, promotion, castle, dropped, landing = 0 }: MoveShape): number {
  const slide = dropped ? 0 : slideTime(distance);
  return Math.max(
    slide,
    // The captured piece leaves when the slide is nearly over, and flies for 330 ms.
    capture ? slide * 0.78 + 330 : 0,
    // The pawn turns into the new piece after the slide.
    promotion ? slide + 400 : 0,
    castle ? 380 : 0,
    dropped ? landing : 0,
  );
}

/** By how much a move must be sped up to end in time. Never slower than normal. */
export const briefRate = (shape: MoveShape): number => Math.max(1, fullTime(shape) / TARGET);
