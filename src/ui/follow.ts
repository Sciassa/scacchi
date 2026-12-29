/*
 * A list that follows a move keeps it in view when the list itself changes
 * height: a window made lower leaves a few rows, and they must be the ones
 * around the move on the board, not the first of the game. Who owns the list
 * still scrolls it when the move changes; this only answers a change of size.
 */

/**
 * Where a box should scroll so that what is `height` tall at `top` (measured
 * inside the content) is in view, in the middle; null when it already is.
 */
export function scrollFor(top: number, height: number, scrollTop: number, clientHeight: number): number | null {
  if (top >= scrollTop && top + height <= scrollTop + clientHeight) return null;
  return Math.max(0, top - (clientHeight - height) / 2);
}

/**
 * An attachment: `<ol {@attach follow}>`. The current row is the one marked
 * `.here` or `aria-current`; a list without one stays at its end (`data-end`),
 * or where it is.
 */
export function follow(node: HTMLElement): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  const sizes = new ResizeObserver(() => {
    const here = node.querySelector<HTMLElement>('.here, [aria-current]');
    if (!here) {
      if (node.hasAttribute('data-end')) node.scrollTop = node.scrollHeight;
      return;
    }
    const top = here.getBoundingClientRect().top - node.getBoundingClientRect().top + node.scrollTop;
    const to = scrollFor(top, here.offsetHeight, node.scrollTop, node.clientHeight);
    if (to !== null) node.scrollTop = to;
  });
  sizes.observe(node);
  return () => sizes.disconnect();
}
