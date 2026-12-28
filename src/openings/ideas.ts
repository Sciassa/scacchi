/**
 * The ideas of the most played openings: what White wants, what Black
 * wants, the typical mistake. Fixed texts, written by hand from pages that
 * are named (`data/FONTI.md`): nothing is generated while the app runs, and
 * a sentence without a source is not there. They are the sources' view, and
 * the card says whose.
 */
export interface CitedMove {
  /** As the sentence writes it: "2. Cf3", "3…Cf6". */
  readonly say: string;
  /** The moves before it, from the start, in English notation. */
  readonly after: string;
  readonly san: string;
}

export interface Idea {
  readonly white: string;
  readonly black: string;
  /** Absent where the sources describe no typical mistake. */
  readonly error?: string;
  readonly moves: readonly CitedMove[];
  /** The pages it was written from. */
  readonly sources: readonly string[];
}

export type Ideas = Readonly<Record<string, Idea>>;

let loading: Promise<Ideas> | null = null;
/** The texts, fetched the first time a card asks for them. */
export function loadIdeas(): Promise<Ideas> {
  loading ??= import('./data/ideas.json').then((file) => file.default.families as Ideas);
  loading.catch(() => (loading = null));
  return loading;
}

/** Who says it, from the address of a page: "Wikibooks", "Wikipedia". */
export function sourceName(url: string): string {
  if (/wikibooks\.org/.test(url)) return 'Wikibooks';
  if (/wikipedia\.org/.test(url)) return 'Wikipedia';
  return new URL(url).hostname;
}

/** "Wikibooks e Wikipedia": the sources of an idea, each named once. */
export function sourcesText(idea: Idea): string {
  const names = [...new Set(idea.sources.map(sourceName))];
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

/** The numbered moves a sentence cites: "2. Cf3", "3…Cf6", "4. Dxf7#". */
export function citedIn(text: string): string[] {
  return [...text.matchAll(/\d+(?:\. |…)(?:0-0(?:-0)?|[CATDR]?[a-h]?[1-8]?x?[a-h][1-8](?:=[CATD])?)[+#]?/g)].map((match) => match[0]);
}
