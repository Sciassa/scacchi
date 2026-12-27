import { clearNotice } from './notice.svelte';
import { hrefFor, parseHash, type Route } from './route';
import type { ViewId } from './sections';

export const route: { current: Route } = $state({ current: parseHash(location.hash) });

export function initRouter(): void {
  // The address may have been put back in order after a login.
  route.current = parseHash(location.hash);
  addEventListener('hashchange', () => {
    route.current = parseHash(location.hash);
    // A message belongs to the screen it appeared on.
    clearNotice();
    scrollTo(0, 0);
  });
}

export function go(view: ViewId, ...rest: readonly (string | number)[]): void {
  location.hash = hrefFor(view, ...rest);
}

/**
 * Writes where one is inside a screen (the move of a game) into the address,
 * without adding a step to the history: a reload, or a screen that closes
 * and opens again, comes back to the same place.
 */
export function remember(view: ViewId, ...rest: readonly (string | number)[]): void {
  const href = hrefFor(view, ...rest);
  if (location.hash === href) return;
  history.replaceState(history.state, '', href);
  route.current = parseHash(location.hash);
}
