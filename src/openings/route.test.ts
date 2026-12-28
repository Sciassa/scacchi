import { describe, expect, it } from 'vitest';

import { cardRest, pathOf, placeOf, restOf, studyRest } from './route';

describe('the addresses of Aperture', () => {
  it('the section opens on the catalogue', () => {
    expect(placeOf([])).toEqual({ mode: 'catalogue', color: 'white', path: [] });
    expect(placeOf(['scheda', 'e2e4-c7c5'])).toEqual({ mode: 'catalogue', color: 'white', path: ['e2e4', 'c7c5'] });
    expect(cardRest(['e2e4', 'c7c5'])).toEqual(['scheda', 'e2e4-c7c5']);
    expect(cardRest([])).toEqual([]);
  });

  it('a position three ways keeps its address, for either colour', () => {
    expect(placeOf(['bianco'])).toEqual({ mode: 'ways', color: 'white', path: [] });
    expect(placeOf(['nero', 'e2e4-c7c5'])).toEqual({ mode: 'ways', color: 'black', path: ['e2e4', 'c7c5'] });
    expect(restOf('white', [])).toEqual(['bianco']);
    expect(restOf('black', ['e2e4'])).toEqual(['nero', 'e2e4']);
  });

  it('a line being studied, and the lines of today', () => {
    expect(placeOf(studyRest('black', ['e2e4', 'c7c5']))).toEqual({ mode: 'study', color: 'black', path: ['e2e4', 'c7c5'] });
    expect(placeOf(['studia', 'bianco'])).toEqual({ mode: 'catalogue', color: 'white', path: [] });
    expect(placeOf(['ripasso'])).toEqual({ mode: 'review', color: 'white', path: [] });
  });

  it('the address of the old repertoire leads to the catalogue', () => {
    expect(placeOf(['repertorio', 'nero']).mode).toBe('catalogue');
  });

  it('moves that are not legal end the path, and castling is written as Lichess writes it', () => {
    expect(placeOf(['bianco', 'e2e4-e7e5-e4e6']).path).toEqual(['e2e4', 'e7e5']);
    expect(placeOf(['bianco', 'e2e4-e7e5-g1f3-b8c6-f1c4-f8c5-e1g1']).path.at(-1)).toBe('e1h1');
    expect(pathOf(['e4', 'e5', 'Nf3'], 2)).toEqual(['e2e4', 'e7e5']);
  });
});
