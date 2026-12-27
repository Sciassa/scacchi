/**
 * A small board that flies from one place to another: how a position
 * leaves the main board for the row of solved ones, and how the next one
 * arrives. One `transform` and `opacity`, on a copy that is thrown away at
 * the end; cancelling it at any moment leaves nothing behind.
 */
import { Board } from '../board/Board';
import type { Shot } from '../train/shots';
import { TRAVEL_EASING } from './stage.svelte';

export const FLY_MS = 460;

type Box = Pick<DOMRect, 'left' | 'top' | 'width'>;

/** Returns a function that removes the copy at once. `fade`: it dissolves on arrival, to show what is underneath. */
export function fly(shot: Shot, from: Box, to: Box, fade = false): () => void {
  // Drawn at the larger of the two sizes, so that it is never enlarged past its own pixels.
  const big = from.width >= to.width ? from : to;
  const el = document.createElement('div');
  el.className = 'fly';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:fixed;z-index:6;left:${big.left}px;top:${big.top}px;width:${big.width}px;height:${big.width}px;transform-origin:0 0;pointer-events:none;border-radius:${big.width * 0.0068}px;overflow:hidden`;
  const host = document.createElement('div');
  el.append(host);
  document.body.append(el);
  const board = new Board(host, { mini: true, orientation: shot.orientation });
  board.setPosition(shot.fen, shot.move, 'good');
  const at = (box: Box): string => `translate(${box.left - big.left}px, ${box.top - big.top}px) scale(${box.width / big.width})`;
  const animation = el.animate(
    fade
      ? [
          { transform: at(from), opacity: 1, easing: TRAVEL_EASING },
          { transform: at(to), opacity: 1, offset: 0.7, easing: 'ease-out' },
          { transform: at(to), opacity: 0 },
        ]
      : [
          { transform: at(from), opacity: 1 },
          { transform: at(to), opacity: 1 },
        ],
    // The flight keeps the curve of every other journey; the dissolving comes after it.
    { duration: fade ? FLY_MS / 0.7 : FLY_MS, easing: fade ? 'linear' : TRAVEL_EASING, fill: 'forwards' },
  );
  let gone = false;
  const remove = (): void => {
    if (gone) return;
    gone = true;
    animation.cancel();
    board.destroy();
    el.remove();
  };
  animation.finished.then(remove, remove);
  return remove;
}
