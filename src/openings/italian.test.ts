import { describe, expect, it } from 'vitest';

import { buildCatalogue, type RawCatalogue } from './catalogue';
import raw from './data/catalogue.json';
import { italianOf, movesInItalian } from './italian';

const catalogue = buildCatalogue(raw as unknown as RawCatalogue);

describe('a move inside the name of an opening', () => {
  it('is written as everywhere else, C A T D R', () => {
    expect(italianOf('Old Indian Defense: Czech Variation, with Nc3')).toMatch(/con Cc3$/);
    expect(movesInItalian("with Bc4 and h6")).toBe('con Ac4 e h6');
    expect(movesInItalian('Anti-Qxd4 Move Order')).toBe('Anti-Dxd4 Move Order');
    expect(movesInItalian('Re3 Variation')).toBe('Te3 Variation');
    expect(movesInItalian('with e3')).toBe('con e3');
    expect(movesInItalian('with .. d6')).toBe('con .. d6');
  });

  it('never touches a word: no name without a move changes', () => {
    expect(movesInItalian('Nimzowitsch Variation')).toBe('Nimzowitsch Variation');
    expect(movesInItalian('Rubinstein Attack')).toBe('Rubinstein Attack');
    expect(movesInItalian('Keres Defense')).toBe('Keres Defense');
    expect(movesInItalian('B4 System')).toBe('B4 System');
  });

  it('holds for every name of the catalogue: none keeps N, B, Q or K before a square', () => {
    const english = /(?<![A-Za-zÀ-ÿ0-9])[NBQK][a-h]?[1-8]?x?[a-h][1-8](?![A-Za-z])/;
    const left = catalogue.openings.map((opening) => italianOf(opening.name)).filter((name) => english.test(name));
    expect(left).toEqual([]);
  });
});
