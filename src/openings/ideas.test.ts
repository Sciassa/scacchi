import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';
import { describe, expect, it } from 'vitest';

import { toItalian } from '../board/notation';
import { buildCatalogue, type RawCatalogue } from './catalogue';
import raw from './data/catalogue.json';
import evidence from './data/evidence.json';
import file from './data/ideas.json';
import checked from './data/traps.json';
import { citedIn, sourceName, sourcesText, textsOf, WORDS, type Idea, type Ideas, type Own } from './ideas';

const ideas = file as unknown as Ideas;
const catalogue = buildCatalogue(raw as unknown as RawCatalogue);
const quotes = evidence as unknown as Record<string, Record<string, { quote: string; url: string }[]>>;
/** Every text there is: the families', and the courses written by hand. */
const all: [string, Idea][] = [...Object.entries(ideas.families), ...Object.entries(ideas.courses)];
const plain = (move: string): string => move.replace(/[+#]/g, '');
const split = (line: string): string[] => line.split(' ').filter(Boolean);

/** Plays moves in English notation from the start: each must be legal and written as the board writes it. */
function play(name: string, sans: readonly string[]): Chess {
  const pos = Chess.default();
  for (const san of sans) {
    const move = parseSan(pos, san);
    expect(move, `${name}: ${san} in "${sans.join(' ')}"`).toBeDefined();
    expect(makeSan(pos, move!), `${name}: ${san} in "${sans.join(' ')}"`).toBe(san);
    pos.play(move!);
  }
  return pos;
}

describe('the ideas of the openings', () => {
  it('every one is about a family of the catalogue, or a course written by hand on a family of it', () => {
    const names = new Set(catalogue.families.map((family) => family.name));
    expect(Object.keys(ideas.families).filter((name) => !names.has(name))).toEqual([]);
    for (const [name, own] of Object.entries(ideas.courses) as [string, Own][]) {
      expect(names.has(name), name).toBe(false);
      expect(names.has(own.family), name).toBe(true);
      expect(own.title.length, name).toBeGreaterThan(0);
    }
  });

  it('what who plays it does, what White wants and what Black wants are always said, briefly, with a source', () => {
    for (const [name, idea] of all) {
      expect(['white', 'black'], name).toContain(idea.side);
      expect(idea.gist.length, name).toBeGreaterThan(0);
      expect(idea.gist.length, `${name}: ${idea.gist}`).toBeLessThanOrEqual(170);
      // The short phrase of a row: a few words, lower case, to follow the word and a colon.
      if (idea.brief !== undefined) {
        expect(idea.brief.length, `${name}: ${idea.brief}`).toBeLessThanOrEqual(60);
        expect(idea.brief, name).toMatch(/^[a-zàèéìòù].*\.$/);
      }
      for (const text of [idea.white, idea.black]) {
        expect(text.length, name).toBeGreaterThan(0);
        expect(text.length, `${name}: ${text}`).toBeLessThanOrEqual(230);
      }
      if (idea.trap) expect(idea.trap.say.length, `${name}: ${idea.trap.say}`).toBeLessThanOrEqual(280);
      expect(idea.sources.length, name).toBeGreaterThan(0);
      for (const url of idea.sources) expect(url, name).toMatch(/^https:\/\/(en|it)\.(wikibooks|wikipedia)\.org\/wiki\//);
    }
  });

  it('the word is one of the four, and only where a passage of a source carries it', () => {
    for (const [name, idea] of all) {
      if (idea.word === undefined) continue;
      expect(WORDS, name).toContain(idea.word);
      expect(quotes[name]?.word?.length ?? 0, `${name}: the word has no passage`).toBeGreaterThan(0);
    }
  });

  it('every sentence has the passage it comes from, from one of its sources', () => {
    for (const [name, idea] of all) {
      for (const key of ['gist', 'white', 'black', ...(idea.trap ? ['trap'] : [])]) {
        const held = quotes[name]?.[key] ?? [];
        expect(held.length, `${name}: ${key} has no passage`).toBeGreaterThan(0);
        for (const quote of held) expect(idea.sources, `${name}: ${key}`).toContain(quote.url);
      }
    }
  });

  it('it is written for who has just started: Italian notation, no symbols of judgement', () => {
    for (const [name, idea] of all) {
      for (const text of textsOf(idea)) {
        expect(text, name).not.toMatch(/\b[NBQK][a-h]?x?[a-h][1-8]\b|\bO-O/);
        expect(text, name).not.toMatch(/[a-h][1-8][!?]|\d\.\.\./);
        expect(text, name).not.toMatch(/[A-Za-z]'[A-Za-z]/);
      }
    }
  });

  it('every move it cites is legal where it says, and written as the board would write it', () => {
    for (const [name, idea] of all) {
      for (const cited of idea.moves) {
        const before = split(cited.after);
        const pos = play(name, before);
        const move = parseSan(pos, cited.san);
        expect(move, `${name}: ${cited.san} after "${cited.after}"`).toBeDefined();
        expect(makeSan(pos, move!), `${name}: ${cited.say}`).toBe(cited.san);
        // The number and the side are the ones of the position; the letters are the Italian ones.
        const number = Math.floor(before.length / 2) + 1;
        const written = toItalian(cited.san).replace('O-O-O', '0-0-0').replace('O-O', '0-0');
        const said = before.length % 2 === 0 ? `${number}. ${written}` : `${number}… ${written}`;
        expect(plain(cited.say), `${name}: ${cited.say}`).toBe(plain(said));
      }
    }
  });

  it('no sentence cites a numbered move that was not checked', () => {
    for (const [name, idea] of all) {
      const checked = new Set(idea.moves.map((cited) => plain(cited.say)));
      for (const text of textsOf(idea)) {
        for (const cited of citedIn(text)) expect(checked.has(plain(cited)), `${name}: ${cited} in «${text}»`).toBe(true);
      }
    }
  });

  it('and every checked move is in a sentence', () => {
    for (const [name, idea] of all) {
      const said = textsOf(idea).join(' ');
      for (const cited of idea.moves) expect(said.includes(cited.say), `${name}: ${cited.say}`).toBe(true);
    }
  });

  it('a typical mistake can be played: the line, the mistake of who is said to make it, the punishment to its last move', () => {
    for (const [name, idea] of all) {
      const trap = idea.trap;
      if (!trap) continue;
      const before = play(name, split(trap.line));
      expect(before.turn, `${name}: who makes the mistake`).toBe(trap.by);
      const punish = split(trap.punish);
      expect(punish.length % 2, `${name}: the punishment ends with a move of who punishes`).toBe(1);
      expect(punish.length, name).toBeLessThanOrEqual(9);
      play(name, [...split(trap.line), trap.wrong, ...punish]);
      if (trap.right !== undefined) {
        expect(trap.right, name).not.toBe(trap.wrong);
        play(name, [...split(trap.line), trap.right]);
      }
    }
  });

  it('and Stockfish has confirmed it: the same moves, in `traps.json` (`tools/traps.mjs`)', () => {
    const confirmed = checked.traps as Record<string, { key: string; loss: number; slack: number; right?: number }>;
    for (const [name, idea] of all) {
      const trap = idea.trap;
      if (!trap) continue;
      const found = confirmed[name];
      expect(found, `${name}: not looked at by Stockfish`).toBeDefined();
      expect(found!.key, name).toBe([trap.line, trap.wrong, trap.punish, trap.right ?? ''].join(' | '));
      // The measure of the app: the wrong move is at least an Errore, the punishment and the right move at most an Ottima away from the best.
      expect(found!.loss, name).toBeGreaterThanOrEqual(checked.loses);
      expect(found!.slack, name).toBeLessThanOrEqual(checked.holds);
      if (found!.right !== undefined) expect(found!.right, name).toBeLessThanOrEqual(checked.holds);
    }
    expect(checked.loses).toBe(10);
    expect(checked.holds).toBe(5);
    // A mistake that was rejected is not shown.
    for (const [name, found] of Object.entries(checked.rejected as Record<string, { key: string }>)) {
      const trap = all.find(([entry]) => entry === name)?.[1].trap;
      if (trap) expect([trap.line, trap.wrong, trap.punish, trap.right ?? ''].join(' | '), name).not.toBe(found.key);
    }
  });

  it('the sources are named', () => {
    expect(sourceName('https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4')).toBe('Wikibooks');
    expect(sourcesText({ sources: ['https://en.wikibooks.org/wiki/a', 'https://en.wikipedia.org/wiki/b', 'https://en.wikibooks.org/wiki/c'] })).toBe('Wikibooks e Wikipedia');
  });
});
