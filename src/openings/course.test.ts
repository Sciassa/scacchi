import { describe, expect, it } from 'vitest';

import { buildCatalogue, type RawCatalogue } from './catalogue';
import { ANSWERS_MAX, answersOf, COURSE_LINE, courseAt, courseOf, courseRest, doneOf, isStarter, learnedInCourse, nextStep, progressText, sideOf, slotOf, STARTERS, stepName, stepOfSlug, stepsOf, STEP_SLUG, studiedOf, trapIsTheirs } from './course';
import raw from './data/catalogue.json';
import file from './data/ideas.json';
import type { Idea, Ideas } from './ideas';
import { isMine, lineOf } from './lines';
import { emptyShelf, markStep, readShelf, settle, SLOTS, STEP_IDS } from './shelf';

const catalogue = buildCatalogue(raw as unknown as RawCatalogue);
const ideas = file as unknown as Ideas;
const course = (name: string) => courseOf(catalogue, ideas, name)!;

describe('a course', () => {
  it('is a family of the catalogue, on the line that stands for it, from the side that chooses it', () => {
    const italian = course('Italian Game');
    expect(italian.title).toBe('Partita Italiana');
    expect(italian.color).toBe('white');
    expect(lineOf(italian.ucis)!.sans.join(' ')).toBe('e4 e5 Nf3 Nc6 Bc4');
    expect(course('Caro-Kann Defense').color).toBe('black');
    expect(courseOf(catalogue, ideas, 'No Such Opening')).toBeNull();
  });

  it('whose opening it is, is said with its texts: the line of the catalogue alone would get some wrong', () => {
    const family = catalogue.families.find((entry) => entry.name === "King's Indian Defense")!;
    // Its line in the catalogue ends with a move of White.
    expect(family.side).toBe('white');
    const said = { families: { "King's Indian Defense": { side: 'black' } as Idea }, courses: {} };
    expect(sideOf(family, said)).toBe('black');
    expect(sideOf(family, null)).toBe('white');
  });

  it('a line written by hand is a legal one, and belongs to who plays the course', () => {
    for (const [name, ucis] of Object.entries(COURSE_LINE)) {
      expect(lineOf(ucis), name).not.toBeNull();
      expect(isMine(ucis.length - 1, course(name).color), name).toBe(true);
    }
    expect(lineOf(course('London System').ucis)!.sans.join(' ')).toBe('d4 d5 Nf3 Nf6 Bf4');
  });

  it('the classical answer 1… e5 is a course of its own, found by its side and its line', () => {
    const open = course('Open Game');
    expect(open.color).toBe('black');
    expect(open.title).toBe('Risposta classica 1… e5');
    expect(open.family.name).toBe("King's Pawn Game");
    expect(courseAt(catalogue, ideas, 'black', ['e2e4', 'e7e5'])?.name).toBe('Open Game');
    // With White the same moves are the family they belong to.
    expect(courseAt(catalogue, ideas, 'white', ['e2e4', 'e7e5'])?.name).toBe("King's Pawn Game");
  });

  it('its address leads back to it, whichever line it is learned on', () => {
    for (const name of ['Italian Game', 'London System', 'Open Game', 'Sicilian Defense', 'Slav Defense']) {
      const one = course(name);
      const [mode, color, moves] = courseRest(one);
      expect(mode).toBe('impara');
      expect(courseAt(catalogue, ideas, color === 'nero' ? 'black' : 'white', moves!.split('-'))?.name, name).toBe(name);
    }
    expect(courseRest(course('Italian Game'), 'trap')).toEqual(['impara', 'bianco', 'e2e4-e7e5-g1f3-b8c6-f1c4', 'errore']);
    // Any line of a family leads to the course of the family.
    expect(courseAt(catalogue, ideas, 'black', ['e2e4', 'c7c5', 'g1f3', 'd7d6'])?.name).toBe('Sicilian Defense');
    for (const id of STEP_IDS) expect(stepOfSlug(STEP_SLUG[id])).toBe(id);
    expect(stepOfSlug('altro')).toBeNull();
  });

  it('has a place at the entrance: with White, against 1. e4, against 1. d4, or none', () => {
    expect(slotOf(course('Italian Game'))).toBe('white');
    expect(slotOf(course('Caro-Kann Defense'))).toBe('e4');
    expect(slotOf(course('Open Game'))).toBe('e4');
    expect(slotOf(course('Slav Defense'))).toBe('d4');
    expect(slotOf({ color: 'black', ucis: ['c2c4', 'e7e5'] })).toBeNull();
  });

  it('the ones for who starts are courses that exist, each in the place it is offered in', () => {
    for (const slot of SLOTS) {
      expect(STARTERS[slot].length).toBeGreaterThanOrEqual(2);
      for (const name of STARTERS[slot]) {
        expect(courseOf(catalogue, ideas, name), name).not.toBeNull();
        expect(slotOf(course(name)), name).toBe(slot);
        expect(isStarter(name)).toBe(true);
        // A row at the entrance says it in a few words.
        expect(course(name).idea?.brief, name).toBeTruthy();
      }
    }
    expect(isStarter('Sicilian Defense')).toBe(false);
  });
});

describe('what the other side answers', () => {
  it('the named moves from the end of my line, the most played first, each with a move of mine to play', () => {
    const italian = course('Italian Game');
    const answers = answersOf(catalogue, italian);
    expect(answers.length).toBeGreaterThanOrEqual(2);
    expect(answers.length).toBeLessThanOrEqual(ANSWERS_MAX);
    expect(answers.map((answer) => answer.san)).toContain('Bc5');
    expect(answers.map((answer) => answer.san)).toContain('Nf6');
    for (const answer of answers) {
      // The course's line, then the answer, then at least a move of mine; and it ends with one.
      expect(answer.ucis.slice(0, italian.ucis.length)).toEqual(italian.ucis);
      expect(answer.ucis[italian.ucis.length]).toBe(answer.uci);
      expect(answer.ucis.length).toBeGreaterThan(italian.ucis.length + 1);
      expect(isMine(answer.ucis.length - 1, 'white')).toBe(true);
      expect(lineOf(answer.ucis)).not.toBeNull();
    }
    const games = answers.map((answer) => answer.masters ?? -1);
    expect([...games].sort((a, b) => b - a)).toEqual(games);
  });

  it('with Black they are the moves of White after mine', () => {
    const answers = answersOf(catalogue, course('Caro-Kann Defense'));
    expect(answers[0]!.san).toBe('d4');
    for (const answer of answers) expect(isMine(answer.ucis.length - 1, 'black')).toBe(true);
  });

  it('a line that ends with the other side’s move is taken back to my last one', () => {
    // 1. d4 Nf6 2. c4 g6 3. Nc3, learned with Black: the answers are White's third moves.
    const answers = answersOf(catalogue, { color: 'black', ucis: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3'] });
    expect(answers.length).toBeGreaterThan(0);
    for (const answer of answers) expect(answer.ucis.slice(0, 4)).toEqual(['d2d4', 'g8f6', 'c2c4', 'g7g6']);
  });

  it('the move the main line already plays is not another answer; my level, where counted, gives the order', () => {
    const italian = course('Italian Game');
    const all = answersOf(catalogue, italian);
    const without = answersOf(catalogue, italian, all[0]!.uci);
    expect(without.map((answer) => answer.uci)).not.toContain(all[0]!.uci);
    const last = all.at(-1)!;
    const mine = answersOf(catalogue, italian, null, new Map([[last.uci, 1000]]));
    expect(mine[0]!.uci).toBe(last.uci);
  });

  it('where the catalogue has nothing after my line there are none: the step is not there', () => {
    expect(answersOf(catalogue, { color: 'white', ucis: ['a2a4', 'h7h5', 'h2h4', 'a7a5', 'b2b3'] })).toEqual([]);
    expect(answersOf(catalogue, { color: 'white', ucis: [] })).toEqual([]);
  });
});

describe('the steps', () => {
  const idea = { side: 'white', gist: 'x', white: 'x', black: 'x', moves: [], sources: ['s'] } as Idea;
  const trap = { by: 'black', line: 'e4 e5', wrong: 'f6', punish: 'Nxe5', say: 'x' } as const;

  it('a step with nothing true to show is not there, and the count says so', () => {
    const line = ['e2e4', 'e7e5', 'g1f3'];
    expect(stepsOf({ color: 'white', ucis: line, idea: { ...idea, trap } }, 2)).toEqual(['idea', 'moves', 'replies', 'trap', 'try']);
    expect(stepsOf({ color: 'white', ucis: line, idea }, 2)).toEqual(['idea', 'moves', 'replies', 'try']);
    expect(stepsOf({ color: 'white', ucis: line, idea: null }, 0)).toEqual(['moves', 'try']);
    // With Black, a line of one move asks nothing of me.
    expect(stepsOf({ color: 'black', ucis: ['e2e4'], idea: null }, 0)).toEqual(['try']);
    const four = stepsOf({ color: 'white', ucis: line, idea }, 2);
    expect(progressText({ color: 'white', idea }, four, 'moves')).toBe('Passo 2 di 4: gioca le prime mosse');
  });

  it('the mistake is to punish when the other side makes it, to avoid when it is mine', () => {
    expect(trapIsTheirs({ color: 'white', idea: { ...idea, trap } })).toBe(true);
    expect(stepName({ color: 'white', idea: { ...idea, trap } }, 'trap')).toBe('L’errore da punire');
    expect(stepName({ color: 'black', idea: { ...idea, trap } }, 'trap')).toBe('L’errore da evitare');
    expect(progressText({ color: 'black', idea: { ...idea, trap } }, ['idea', 'trap', 'try'], 'trap')).toBe('Passo 2 di 3: l’errore da evitare');
  });

  it('no step is locked: the next one is the first not done, in whatever order I did the others', () => {
    const steps = stepsOf({ color: 'white', ucis: ['e2e4'], idea: { ...idea, trap } }, 1);
    let shelf = emptyShelf();
    expect(nextStep(shelf, 'X', steps)).toBe('idea');
    shelf = markStep(shelf, 'X', 'trap');
    shelf = markStep(shelf, 'X', 'idea');
    expect(doneOf(shelf, 'X', steps)).toEqual(['idea', 'trap']);
    expect(nextStep(shelf, 'X', steps)).toBe('moves');
    for (const step of steps) shelf = markStep(shelf, 'X', step);
    expect(nextStep(shelf, 'X', steps)).toBeNull();
    expect(progressText({ color: 'white', idea }, steps, null)).toBe('Imparata. Ora la ripassi ogni tanto');
    // A step done that the course no longer has does not count, and does not get in the way.
    expect(doneOf(shelf, 'X', ['moves', 'try'])).toEqual(['moves', 'try']);
  });
});

describe('who was already studying', () => {
  const at = (tries: number) => ({ level: 1, due: 20_000, learned: false, tries });
  /** A shelf as a browser holds it today: statuses and the calendar of the lines, no places and no steps. */
  const today = readShelf({
    status: { 'Ruy Lopez': 'known', 'Slav Defense': 'doing', 'Sicilian Defense': 'todo' },
    progress: {
      // The Giuoco Piano, three times, and the Italian itself once: both lines of the Italian Game.
      white: { 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5': at(3), 'e2e4 e7e5 g1f3 b8c6 f1c4': at(1) },
      // The Caro-Kann with Black; and the Italian with Black, which is not choosing it.
      black: { 'e2e4 c7c6': at(2), 'e2e4 e7e5 g1f3 b8c6 f1c4': at(5) },
    },
  });

  it('the lines of the calendar are named by the catalogue, and count for who chooses the opening', () => {
    const studied = studiedOf(catalogue, ideas, today);
    const by = new Map(studied.map((entry) => [entry.name, entry]));
    expect(by.get('Italian Game')).toEqual({ name: 'Italian Game', slot: 'white', tries: 4 });
    expect(by.get('Caro-Kann Defense')).toEqual({ name: 'Caro-Kann Defense', slot: 'e4', tries: 2 });
    expect(by.get('Ruy Lopez')).toEqual({ name: 'Ruy Lopez', slot: 'white', tries: 0 });
    expect(by.get('Slav Defense')?.slot).toBe('d4');
  });

  it('each finds its place, with the steps it deserves, and nothing of before is lost', () => {
    const shelf = settle(today, studiedOf(catalogue, ideas, today));
    // «Le so» comes before a line played; a status alone, where nobody did more, takes the place and starts from the first step.
    expect(shelf.slots).toEqual({ white: 'Ruy Lopez', e4: 'Caro-Kann Defense', d4: 'Slav Defense' });
    expect(shelf.paths['Italian Game']).toEqual({ done: ['idea', 'moves'] });
    expect(shelf.paths['Slav Defense']).toBeUndefined();
    expect(shelf.status).toEqual(today.status);
    expect(shelf.progress).toEqual(today.progress);
  });

  it('a line learned in a course is asked again as it was learned; any other is made longer as before', () => {
    const shelf = markStep(emptyShelf(), 'Italian Game', 'moves');
    const italian = course('Italian Game').ucis;
    expect(learnedInCourse(catalogue, ideas, shelf, 'white', italian)).toBe(true);
    // One of its answers, played in the third step.
    expect(learnedInCourse(catalogue, ideas, shelf, 'white', [...italian, 'f8c5', 'c2c3'])).toBe(true);
    expect(learnedInCourse(catalogue, ideas, shelf, 'black', italian)).toBe(false);
    expect(learnedInCourse(catalogue, ideas, shelf, 'white', ['d2d4', 'd7d5', 'c2c4'])).toBe(false);
    expect(learnedInCourse(catalogue, ideas, emptyShelf(), 'white', italian)).toBe(false);
  });
});
