/**
 * Learning an opening, one step at a time: its idea, its first moves, what
 * the other side answers most, the mistake to punish or to avoid, a game to
 * try it in. Pure: what a course is, which steps it has and where I am with
 * them. A step with nothing true to show is not there, and the count says so.
 *
 * A course is a family of the catalogue, learned from the side that chooses
 * it, on the line that stands for it; a few are named here by hand (the
 * classical answer 1… e5 is not one family of the catalogue). Three of them
 * have a place of their own at the entrance: one with White, one against
 * 1. e4, one against 1. d4.
 */
import { toItalian } from '../board/notation';
import { deepest, keysOfLine, openingById, repliesFrom, START_KEY, type Catalogue, type Family, type Opening } from './catalogue';
import type { Idea, Ideas, Own } from './ideas';
import { asks, isMine, type Color } from './lines';
import { SLUG } from './route';
import { STEP_IDS, type Shelf, type Slot, type StepId, type Studied } from './shelf';

export { SLOTS, STEP_IDS, type Slot, type StepId } from './shelf';

export const SLOT_TITLE: Readonly<Record<Slot, string>> = { white: 'Col Bianco', e4: 'Col Nero', d4: 'Col Nero' };
export const SLOT_NOTE: Readonly<Record<Slot, string>> = {
  white: 'cominci tu',
  e4: 'se lui apre col pedone di re, 1. e4',
  d4: 'se lui apre col pedone di donna, 1. d4',
};
/** As a screen reader names the place: the two of Black are told apart. */
export const SLOT_SAID: Readonly<Record<Slot, string>> = { white: 'Col Bianco', e4: 'Col Nero contro 1. e4', d4: 'Col Nero contro 1. d4' };

/** The address of each step, in Italian like the rest of the address. */
export const STEP_SLUG: Readonly<Record<StepId, string>> = { idea: 'idea', moves: 'mosse', replies: 'risposte', trap: 'errore', try: 'prova' };
export const stepOfSlug = (slug: string | undefined): StepId | null => STEP_IDS.find((id) => STEP_SLUG[id] === slug) ?? null;

export interface Course {
  /** What the shelf remembers it by: the English name of the family, or the name of a course of its own. */
  readonly name: string;
  /** As it is read. */
  readonly title: string;
  /** The side I play it with. */
  readonly color: Color;
  /** The line that is learned. */
  readonly ucis: readonly string[];
  /** The family of the catalogue its variations and my games are found under. */
  readonly family: Family;
  /** Its fixed texts, where there are sources for them. */
  readonly idea: Idea | null;
}

/**
 * The line a course is learned on, where it is not the one that stands for
 * the family in the catalogue. The London System of the catalogue is the
 * set-up against a king's fianchetto; who starts meets it against 1… d5.
 */
export const COURSE_LINE: Readonly<Record<string, readonly string[]>> = {
  'London System': ['d2d4', 'd7d5', 'g1f3', 'g8f6', 'c1f4'],
};

/** Whose opening a family is: said by hand with its texts, or else who plays the last move of its line. */
export const sideOf = (family: Family, ideas: Ideas | null): Color => ideas?.families[family.name]?.side ?? family.side;

function ofFamily(family: Family, ideas: Ideas | null): Course {
  return { name: family.name, title: family.italian, color: sideOf(family, ideas), ucis: COURSE_LINE[family.name] ?? family.root.ucis, family, idea: ideas?.families[family.name] ?? null };
}

function ofOwn(catalogue: Catalogue, name: string, own: Own): Course | null {
  const family = catalogue.families.find((entry) => entry.name === own.family);
  return family ? { name, title: own.title, color: own.side, ucis: own.ucis, family, idea: own } : null;
}

/** A course by the name the shelf keeps. */
export function courseOf(catalogue: Catalogue, ideas: Ideas | null, name: string): Course | null {
  const own = ideas?.courses[name];
  if (own) return ofOwn(catalogue, name, own);
  const family = catalogue.families.find((entry) => entry.name === name);
  return family ? ofFamily(family, ideas) : null;
}

/** The course an address leads to: a course of its own by its side and line, or the family the moves belong to. */
export function courseAt(catalogue: Catalogue, ideas: Ideas | null, color: Color, ucis: readonly string[]): Course | null {
  const id = ucis.join('-');
  for (const [name, own] of Object.entries(ideas?.courses ?? {})) if (own.side === color && own.ucis.join('-') === id) return ofOwn(catalogue, name, own);
  const opening: Opening | null = openingById(catalogue, id) ?? deepest(catalogue, keysOfLine(ucis));
  const family = opening ? catalogue.families.find((entry) => entry.name === opening.family) : undefined;
  return family ? ofFamily(family, ideas) : null;
}

/** What follows `aperture` in the address of a course, and of one of its steps. */
export function courseRest(course: Pick<Course, 'name' | 'color' | 'ucis'> & { family: Pick<Family, 'root' | 'name'> }, step?: StepId): string[] {
  // A family is found again by the line that stands for it in the catalogue, whichever line is learned.
  const moves = course.name === course.family.name ? course.family.root.ucis : course.ucis;
  return ['impara', SLUG[course.color], moves.join('-'), ...(step ? [STEP_SLUG[step]] : [])];
}

/** The place a course has at the entrance; null for what is neither with White nor an answer to 1. e4 or 1. d4. */
export function slotOf(course: Pick<Course, 'color' | 'ucis'>): Slot | null {
  if (course.color === 'white') return 'white';
  return course.ucis[0] === 'e2e4' ? 'e4' : course.ucis[0] === 'd2d4' ? 'd4' : null;
}

/** The ones that suit who starts: a fixed list, in the order they are offered. */
export const STARTERS: Readonly<Record<Slot, readonly string[]>> = {
  white: ['Italian Game', 'London System', "Queen's Gambit"],
  e4: ['Caro-Kann Defense', 'Scandinavian Defense', 'Open Game'],
  d4: ["Queen's Gambit Declined", 'Slav Defense'],
};
export const isStarter = (name: string): boolean => Object.values(STARTERS).some((names) => names.includes(name));

/* ---------- step 3: what the other side answers ---------- */

export interface Answer {
  /** The other side's move, and the named opening it leads to. */
  readonly uci: string;
  readonly san: string;
  readonly opening: Opening;
  /** Games of the masters that went this way, where the catalogue counts them. */
  readonly masters: number | null;
  /** The line to play: the course's up to there, the answer, and what follows it in the catalogue. */
  readonly ucis: readonly string[];
}

export const ANSWERS_MAX = 3;
/** How many moves follow the other side's answer, at most: mine, theirs, mine. */
export const ANSWER_TAIL = 3;

/**
 * The answers of the other side at the end of the course's line: the named
 * moves of the catalogue from there, the most played first, each with the
 * moves that follow it in its most played line, as far as a move of mine.
 * One the main line already plays (`played`) is not "another answer". An
 * answer after which the catalogue has no move of mine is left out: there
 * would be nothing to play.
 */
export function answersOf(catalogue: Catalogue, course: Pick<Course, 'color' | 'ucis'>, played: string | null = null, order: ReadonlyMap<string, number> | null = null): Answer[] {
  // From the position after my last move: there it is the other side's turn.
  let end = course.ucis.length;
  while (end > 0 && !isMine(end - 1, course.color)) end--;
  const base = course.ucis.slice(0, end);
  if (base.length === 0 && course.color === 'white') return [];
  const from = base.length === 0 ? START_KEY : keysOfLine(base).at(-1);
  if (from === undefined) return [];
  const found: Answer[] = [];
  for (const reply of repliesFrom(catalogue, from)) {
    if (reply.uci === played) continue;
    // The most played line of the catalogue through that answer says what comes next.
    const through = catalogue.openings
      .filter((opening) => opening.ucis.length > base.length + 1 && opening.ucis[base.length] === reply.uci && base.every((uci, i) => opening.ucis[i] === uci))
      .sort((a, b) => (b.masters ?? -1) - (a.masters ?? -1) || a.ucis.length - b.ucis.length)[0];
    if (!through) continue;
    let length = Math.min(through.ucis.length, base.length + 1 + ANSWER_TAIL);
    while (length > base.length + 1 && !isMine(length - 1, course.color)) length--;
    if (length <= base.length + 1) continue;
    found.push({ uci: reply.uci, san: reply.san, opening: reply.opening, masters: reply.masters ?? through.masters, ucis: through.ucis.slice(0, length) });
  }
  // Where my level has been counted, its order; otherwise the masters', as the catalogue has it.
  if (order) found.sort((a, b) => (order.get(b.uci) ?? -1) - (order.get(a.uci) ?? -1));
  return found.slice(0, ANSWERS_MAX);
}

/* ---------- the steps ---------- */

export const STEP_NAME: Readonly<Record<StepId, string>> = {
  idea: 'L’idea',
  moves: 'Gioca le prime mosse',
  replies: 'Se lui risponde diversamente',
  trap: 'L’errore da punire',
  try: 'Provala',
};

/** The mistake is the other side's to make, and mine to punish; or mine, to avoid. */
export const trapIsTheirs = (course: Pick<Course, 'color' | 'idea'>): boolean => course.idea?.trap !== undefined && course.idea.trap.by !== course.color;

export const stepName = (course: Pick<Course, 'color' | 'idea'>, step: StepId): string => (step === 'trap' && !trapIsTheirs(course) ? 'L’errore da evitare' : STEP_NAME[step]);

/** The steps a course really has, in order. */
export function stepsOf(course: Pick<Course, 'color' | 'ucis' | 'idea'>, answers: number): StepId[] {
  const steps: StepId[] = [];
  if (course.idea) steps.push('idea');
  if (asks(course.ucis, course.color)) steps.push('moves');
  if (answers > 0) steps.push('replies');
  if (course.idea?.trap) steps.push('trap');
  steps.push('try');
  return steps;
}

/** The steps of a course I have done, among the ones it has. */
export const doneOf = (shelf: Shelf, name: string, steps: readonly StepId[]): StepId[] => steps.filter((step) => shelf.paths[name]?.done.includes(step));

/** The step to do next: the first one not done. Null when the course is finished. */
export const nextStep = (shelf: Shelf, name: string, steps: readonly StepId[]): StepId | null => steps.find((step) => !shelf.paths[name]?.done.includes(step)) ?? null;

/** "Passo 2 di 5: gioca le prime mosse", or what is said of a finished one. */
export function progressText(course: Pick<Course, 'color' | 'idea'>, steps: readonly StepId[], next: StepId | null): string {
  if (next === null) return 'Imparata. Ora la ripassi ogni tanto';
  const name = stepName(course, next);
  return `Passo ${steps.indexOf(next) + 1} di ${steps.length}: ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}

/** How long a step takes, about: said beside its name, never measured. */
export const STEP_MINUTES: Readonly<Record<StepId, number>> = { idea: 2, moves: 2, replies: 3, trap: 2, try: 5 };

/* ---------- who was already studying ---------- */

/**
 * What the shelf of before says of each opening, for `settle`: the times I
 * went through its lines with the side that chooses it, and the place it
 * would have. The lines are named by the catalogue: the deepest opening
 * each one passes through.
 */
export function studiedOf(catalogue: Catalogue, ideas: Ideas | null, shelf: Shelf): Studied[] {
  const tries = new Map<string, number>();
  for (const color of ['white', 'black'] as const) {
    for (const [id, progress] of Object.entries(shelf.progress[color])) {
      const family = deepest(catalogue, keysOfLine(id.split(' ')))?.family;
      const course = family ? courseOf(catalogue, ideas, family) : null;
      if (!course || course.color !== color) continue;
      tries.set(course.name, (tries.get(course.name) ?? 0) + progress.tries);
    }
  }
  const studied: Studied[] = [];
  for (const name of new Set([...tries.keys(), ...Object.keys(shelf.status)])) {
    const course = courseOf(catalogue, ideas, name);
    if (course) studied.push({ name, slot: slotOf(course), tries: tries.get(name) ?? 0 });
  }
  return studied;
}

/** My side of a line up to my last move: where the other side chooses. */
function mySide(color: Color, ucis: readonly string[]): readonly string[] {
  let end = ucis.length;
  while (end > 0 && !isMine(end - 1, color)) end--;
  return ucis.slice(0, end);
}

/**
 * A line that comes back was learned in a course when it starts as a course
 * I have begun does: it is asked again as it was learned, not made longer
 * with moves I have never been shown.
 */
export function learnedInCourse(catalogue: Catalogue, ideas: Ideas | null, shelf: Shelf, color: Color, ucis: readonly string[]): boolean {
  for (const name of Object.keys(shelf.paths)) {
    const course = courseOf(catalogue, ideas, name);
    if (!course || course.color !== color) continue;
    const start = mySide(color, course.ucis);
    if (start.length > 0 && start.length <= ucis.length && start.every((uci, i) => ucis[i] === uci)) return true;
  }
  return false;
}

/* ---------- in words ---------- */

/** A move as it is read: "3. Ac4", "3… Cf6". `ply` counts from 0. */
export const moveSaid = (san: string, ply: number): string => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '. ' : '… '}${toItalian(san)}`;

/** My moves of a line, one after the other: "1. e4, 2. Cf3, 3. Ac4". */
export const myMovesSaid = (sans: readonly string[], color: Color): string =>
  sans
    .map((san, ply) => (isMine(ply, color) ? moveSaid(san, ply) : ''))
    .filter(Boolean)
    .join(', ');

/** What each step is, in a line, under its name. */
export function stepAbout(course: Pick<Course, 'color' | 'idea'>, step: StepId, sans: readonly string[], answers: number): string {
  if (step === 'idea') return 'Guarda le mosse e cosa vogliono i due colori.';
  if (step === 'moves') return `${myMovesSaid(sans, course.color)}: ${sans.filter((_, ply) => isMine(ply, course.color)).length === 1 ? 'la fai' : 'le fai'} tu sulla scacchiera.`;
  if (step === 'replies') return answers === 1 ? 'La risposta che vedrai più spesso.' : `Le ${answers === 2 ? 'due' : 'tre'} risposte che vedrai più spesso.`;
  if (step === 'trap') return trapIsTheirs(course) ? 'Un errore tipico dell’avversario, e come si punisce.' : 'Un errore tipico, e come si evita.';
  return 'Una partita di prova che parte da qui.';
}

/** What happens in a step, said to who is about to start it. */
export function stepPromise(course: Pick<Course, 'color' | 'idea'>, step: StepId): string {
  const side = course.color === 'white' ? 'Bianco' : 'Nero';
  if (step === 'idea') return 'Scorri le mosse al tuo ritmo e leggi che cosa vogliono il Bianco e il Nero.';
  if (step === 'moves') return `Giochi col ${side}, l’avversario risponde da solo. Se sbagli ti faccio vedere la mossa e riprovi.`;
  if (step === 'replies') return 'L’avversario non gioca sempre la stessa mossa. Guardi come si risponde, poi lo fai tu.';
  if (step === 'trap') return trapIsTheirs(course) ? 'L’avversario sbaglia e tu lo punisci: prima guardi, poi lo fai tu.' : 'Guardi che cosa succede a chi sbaglia qui, poi giochi la mossa giusta.';
  return 'Contro Stockfish che gioca piano, in questo browser: senza orologio e senza punteggio, e non finisce tra le tue partite. Smetti quando vuoi.';
}
