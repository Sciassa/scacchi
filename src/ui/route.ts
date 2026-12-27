/** Hash navigation: GitHub Pages serves one file, so the address lives after the #. */
import { DEFAULT_VIEW, isOpen, PAGE_IDS, SECTION_IDS, type ViewId } from './sections';

export interface Route {
  readonly view: ViewId;
  /** Whatever follows the view in the address, for views that need it. */
  readonly rest: readonly string[];
}

const VIEWS: readonly string[] = [...SECTION_IDS, ...PAGE_IDS];

/** An unknown address, or a section not built yet, opens the default view. */
export function parseHash(hash: string): Route {
  const [view = '', ...rest] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return VIEWS.includes(view) && isOpen(view as ViewId) ? { view: view as ViewId, rest } : { view: DEFAULT_VIEW, rest: [] };
}

/** The address of a view, with whatever it needs after its name: `#/rivedi/abcd1234`. */
export const hrefFor = (view: ViewId, ...rest: readonly (string | number)[]): string => `#/${[view, ...rest].map((part) => encodeURIComponent(String(part))).join('/')}`;
