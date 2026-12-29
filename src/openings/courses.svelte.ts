/**
 * What every screen of Aperture needs before it can say anything: the
 * catalogue, the fixed texts of the openings, my shelf. Here, so that each
 * is asked for once and a screen taken away and put back finds them.
 */
import type { Catalogue } from './catalogue';
import { courseOf, studiedOf, type Course } from './course';
import { loadIdeas, type Ideas } from './ideas';
import { library, openCatalogue } from './library.svelte';
import { bringRepertoire, openShelf, settleShelf, shelves } from './shelf.svelte';

let ideas = $state.raw<Ideas | null>(null);
/** The texts have been asked for and have arrived, or will not: without them the courses have fewer steps, not none. */
let tried = $state(false);
let opening: Promise<void> | null = null;

export const courses = {
  get ideas(): Ideas | null {
    return ideas;
  },
  get book(): Catalogue | null {
    return library.catalogue;
  },
  /** Everything is here: what is said now is not going to change under the eyes. */
  get ready(): boolean {
    return library.catalogue !== null && tried && shelves.ready;
  },
};

/** Asks for the catalogue, the texts and the shelf. Safe to call often. */
export function openCourses(): Promise<void> {
  void openShelf();
  opening ??= Promise.all([
    openCatalogue().catch(() => null),
    loadIdeas().then(
      (loaded) => void (ideas = loaded),
      () => {},
    ),
  ]).then(() => {
    tried = true;
    // The catalogue did not arrive: the next visit asks again.
    if (!library.catalogue) opening = null;
  });
  return opening;
}

/**
 * Once the catalogue can name the lines: the old repertoire comes to the
 * shelf, and what I was studying finds its place among the three. Returns
 * how many lines of the old repertoire arrived now.
 */
export function settleCourses(): number {
  const book = library.catalogue;
  if (!book || !tried || !shelves.ready) return 0;
  const lines = bringRepertoire(book);
  settleShelf((shelf) => studiedOf(book, ideas, shelf));
  return lines;
}

/** A course by its name; null until the catalogue is here. */
export const courseBy = (name: string | undefined): Course | null => (name && library.catalogue ? courseOf(library.catalogue, ideas, name) : null);
