import { hrefFor, parseHash, type Route } from './route';
import type { ViewId } from './sections';

export const route: { current: Route } = $state({ current: parseHash(location.hash) });

export function initRouter(): void {
  // The address may have been put back in order after a login.
  route.current = parseHash(location.hash);
  addEventListener('hashchange', () => {
    route.current = parseHash(location.hash);
    scrollTo(0, 0);
  });
}

export function go(view: ViewId): void {
  location.hash = hrefFor(view);
}
