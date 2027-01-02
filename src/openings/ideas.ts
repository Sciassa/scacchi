/**
 * The ideas of the openings: what who plays it does and why, what White
 * wants, what Black wants, one word for its character, the typical mistake
 * with its moves. Fixed texts, written by hand from pages that are named
 * (`data/FONTI.md`): nothing is generated while the app runs, and a sentence
 * without a source is not there. They are the sources' view, and the app
 * says whose.
 */
import type { Color } from './lines';

export interface CitedMove {
  /** As the sentence writes it: "2. Cf3", "3… Cf6". */
  readonly say: string;
  /** The moves before it, from the start, in English notation. */
  readonly after: string;
  readonly san: string;
}

/** The character of an opening in one word, where a source says it (the criteria are in `data/FONTI.md`). */
export const WORDS = ['Solida', 'Vivace', 'Classica', 'Diretta'] as const;
export type Word = (typeof WORDS)[number];

/** The typical mistake, with its moves in English notation: a source gives it, the rules replay it, Stockfish has checked it. */
export interface Trap {
  /** Who makes it. */
  readonly by: Color;
  /** The moves from the start to where it is made, separated by spaces. */
  readonly line: string;
  readonly wrong: string;
  /** How it is punished: the punisher's move first, then one each, ending with the punisher's. */
  readonly punish: string;
  /** What the source plays instead, where it says. */
  readonly right?: string;
  /** In words, for who has just started. */
  readonly say: string;
}

export interface Idea {
  /** Whose opening it is: who chooses it. */
  readonly side: Color;
  /** One sentence to who plays it: what you do, and why. */
  readonly gist: string;
  /** The gist in a few words, lower case, to stand after the word in a row: only for the openings to begin with. It says nothing the gist does not. */
  readonly brief?: string;
  readonly white: string;
  readonly black: string;
  readonly word?: Word;
  /** Absent where the sources describe no typical mistake with its moves. */
  readonly trap?: Trap;
  readonly moves: readonly CitedMove[];
  /** The pages it was written from. */
  readonly sources: readonly string[];
}

/** A course that is not one family of the catalogue: the classical answer 1… e5. */
export interface Own extends Idea {
  readonly title: string;
  /** Its line, in UCI. */
  readonly ucis: readonly string[];
  /** The family of the catalogue its variations are found under. */
  readonly family: string;
}

export interface Ideas {
  readonly families: Readonly<Record<string, Idea>>;
  readonly courses: Readonly<Record<string, Own>>;
}

/** Every sentence of an idea, as the checks read them. */
export const textsOf = (idea: Idea): string[] => [idea.gist, idea.white, idea.black, ...(idea.trap ? [idea.trap.say] : [])];

let loading: Promise<Ideas> | null = null;
/** The texts, fetched the first time a card asks for them. */
export function loadIdeas(): Promise<Ideas> {
  loading ??= import('./data/ideas.json').then((file) => ({ families: file.default.families, courses: file.default.courses }) as unknown as Ideas);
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
export function sourcesText(idea: Pick<Idea, 'sources'>): string {
  const names = [...new Set(idea.sources.map(sourceName))];
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

/** The numbered moves a sentence cites: "2. Cf3", "3… Cf6", "4. Dxf7#". */
export function citedIn(text: string): string[] {
  return [...text.matchAll(/\d+(?:\. |… )(?:0-0(?:-0)?|[CATDR]?[a-h]?[1-8]?x?[a-h][1-8](?:=[CATD])?)[+#]?/g)].map((match) => match[0]);
}
