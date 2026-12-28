import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';
import { describe, expect, it } from 'vitest';

import { toItalian } from '../board/notation';
import { buildCatalogue, type RawCatalogue } from './catalogue';
import raw from './data/catalogue.json';
import file from './data/ideas.json';
import { citedIn, sourceName, sourcesText, type Idea } from './ideas';

const ideas = file.families as Record<string, Idea>;
const catalogue = buildCatalogue(raw as unknown as RawCatalogue);
const plain = (move: string): string => move.replace(/[+#]/g, '');

describe('the ideas of the openings', () => {
  it('the forty most played families have theirs', () => {
    const top = catalogue.families.slice(0, 40).map((family) => family.name);
    expect(top.filter((name) => !ideas[name])).toEqual([]);
  });

  it('every one is about a family of the catalogue', () => {
    const names = new Set(catalogue.families.map((family) => family.name));
    expect(Object.keys(ideas).filter((name) => !names.has(name))).toEqual([]);
  });

  it('what White wants and what Black wants are always said, briefly, with a source', () => {
    for (const [name, idea] of Object.entries(ideas)) {
      for (const text of [idea.white, idea.black, idea.error ?? 'x']) {
        expect(text.length, name).toBeGreaterThan(0);
        expect(text.length, `${name}: ${text}`).toBeLessThanOrEqual(200);
      }
      expect(idea.sources.length, name).toBeGreaterThan(0);
      for (const url of idea.sources) expect(url, name).toMatch(/^https:\/\/(en|it)\.(wikibooks|wikipedia)\.org\/wiki\//);
    }
  });

  it('every move it cites is legal where it says, and written as the board would write it', () => {
    for (const [name, idea] of Object.entries(ideas)) {
      for (const cited of idea.moves) {
        const pos = Chess.default();
        const before = cited.after.split(' ').filter(Boolean);
        for (const san of before) {
          const move = parseSan(pos, san);
          expect(move, `${name}: ${san} in "${cited.after}"`).toBeDefined();
          expect(makeSan(pos, move!), `${name}: ${san} in "${cited.after}"`).toBe(san);
          pos.play(move!);
        }
        const move = parseSan(pos, cited.san);
        expect(move, `${name}: ${cited.san} after "${cited.after}"`).toBeDefined();
        expect(makeSan(pos, move!), `${name}: ${cited.say}`).toBe(cited.san);
        // The number and the side are the ones of the position; the letters are the Italian ones.
        const number = Math.floor(before.length / 2) + 1;
        const said = before.length % 2 === 0 ? `${number}. ${toItalian(cited.san)}` : `${number}…${toItalian(cited.san)}`;
        expect(plain(cited.say), `${name}: ${cited.say}`).toBe(plain(said));
      }
    }
  });

  it('no sentence cites a numbered move that was not checked', () => {
    for (const [name, idea] of Object.entries(ideas)) {
      const checked = new Set(idea.moves.map((cited) => plain(cited.say)));
      for (const text of [idea.white, idea.black, idea.error ?? '']) {
        for (const cited of citedIn(text)) expect(checked.has(plain(cited)), `${name}: ${cited} in «${text}»`).toBe(true);
      }
    }
  });

  it('and every checked move is in a sentence', () => {
    for (const [name, idea] of Object.entries(ideas)) {
      const said = [idea.white, idea.black, idea.error ?? ''].join(' ');
      for (const cited of idea.moves) expect(said.includes(cited.say), `${name}: ${cited.say}`).toBe(true);
    }
  });

  it('the sources are named', () => {
    expect(sourceName('https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4')).toBe('Wikibooks');
    expect(sourcesText({ white: '', black: '', moves: [], sources: ['https://en.wikibooks.org/wiki/a', 'https://en.wikipedia.org/wiki/b', 'https://en.wikibooks.org/wiki/c'] })).toBe('Wikibooks e Wikipedia');
  });
});
