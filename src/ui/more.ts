/*
 * A box that scrolls says so. Where its content goes on below (or above) the
 * edge, the box carries `data-more="down"` (`up`, `up down`) and the style
 * sheet fades that edge: what is cut by a fade reads as "there is more",
 * what is cut by a line reads as a mistake. Nothing is animated: the fade is
 * there or it is not.
 *
 * The layout is read once a frame at most, and only after a scroll, a change
 * of size or a change of content.
 */

/** Which edges hide something, from the three measures of a scrolling box. A pixel or two of rounding is nothing. */
export function moreOf(scrollTop: number, clientHeight: number, scrollHeight: number): string {
  const up = scrollTop > 2;
  const down = scrollTop + clientHeight < scrollHeight - 2;
  return up && down ? 'up down' : up ? 'up' : down ? 'down' : '';
}

/** An attachment: `<div {@attach more}>`. What it returns undoes it. */
export function more(node: HTMLElement): () => void {
  let frame = 0;
  const read = (): void => {
    frame = 0;
    const value = moreOf(node.scrollTop, node.clientHeight, node.scrollHeight);
    if (value === '') node.removeAttribute('data-more');
    else if (node.getAttribute('data-more') !== value) node.setAttribute('data-more', value);
  };
  const ask = (): void => {
    if (frame === 0) frame = requestAnimationFrame(read);
  };
  node.addEventListener('scroll', ask, { passive: true });
  // The box itself and what it holds: either can change height (a window made lower, a list that fills).
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(ask);
  const watch = (): void => {
    if (!sizes) return;
    sizes.disconnect();
    sizes.observe(node);
    for (const child of node.children) sizes.observe(child);
  };
  watch();
  const kids = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
    watch();
    ask();
  });
  kids?.observe(node, { childList: true });
  ask();
  return () => {
    node.removeEventListener('scroll', ask);
    sizes?.disconnect();
    kids?.disconnect();
    if (frame !== 0) cancelAnimationFrame(frame);
  };
}
