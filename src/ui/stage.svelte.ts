/**
 * The one board of the app, and where it stands.
 *
 * The board never disappears: when the section changes it travels to its new
 * place and size, while the content around it takes turns. Views drive the
 * board through `stage.board`; they never create one of their own for the
 * main position.
 */
import type { Board } from '../board/Board';
import { motion } from '../board/motion';
import { journey, type Frame } from './frame';

export const stage: { board: Board | undefined; frame: Frame | undefined } = $state({
  board: undefined,
  frame: undefined,
});

/** How long the board takes to reach its new place. */
export const TRAVEL_MS = 620;
export const TRAVEL_EASING = 'cubic-bezier(0.2, 0.85, 0.2, 1)';

/** Everything that moves with the board: the board itself and its light. */
let travellers: HTMLElement[] = [];
let running: Animation[] = [];

/** Registers an element laid out on the board's frame, so it travels with it. */
export function travelsWithBoard(el: HTMLElement): () => void {
  travellers.push(el);
  return () => {
    travellers = travellers.filter((other) => other !== el);
  };
}

/**
 * Moves the board from where it is seen now to `to`, with one transform.
 * `from` must be read before the new frame is written to the page. Starting a
 * new journey halfway through another one is fine: it leaves from where the
 * board is at that moment.
 */
export function travel(from: Pick<Frame, 'x' | 'y' | 'size'>, to: Frame): void {
  for (const a of running) a.cancel();
  running = [];
  if (motion.calm || to.narrow) return;
  const start = journey(from, to);
  for (const el of travellers) {
    const a = el.animate([{ transform: start }, { transform: 'none' }], { duration: TRAVEL_MS, easing: TRAVEL_EASING });
    running.push(a);
  }
}
