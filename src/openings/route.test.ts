import { describe, expect, it } from 'vitest';

import { cardRest, exploreRest, pathOf, placeOf, restOf, studyRest } from './route';

describe('the addresses of Aperture', () => {
  it('the section opens on my openings; the catalogue and the card of an opening are one level below', () => {
    expect(placeOf([])).toEqual({ mode: 'mine', color: 'white', path: [] });
    expect(placeOf(['esplora'])).toEqual({ mode: 'explore', color: 'white', path: [], only: '' });
    expect(placeOf(exploreRest('e4'))).toEqual({ mode: 'explore', color: 'white', path: [], only: 'e4' });
    expect(placeOf(['esplora', 'altro'])).toEqual({ mode: 'explore', color: 'white', path: [], only: '' });
    expect(placeOf(['scheda', 'e2e4-c7c5'])).toEqual({ mode: 'card', color: 'white', path: ['e2e4', 'c7c5'] });
    expect(cardRest(['e2e4', 'c7c5'])).toEqual(['scheda', 'e2e4-c7c5']);
    // A card of nothing is the catalogue.
    expect(cardRest([])).toEqual(['esplora']);
    expect(placeOf(['scheda']).mode).toBe('explore');
  });

  it('an opening being learned, and one of its steps', () => {
    expect(placeOf(['impara', 'bianco', 'e2e4-e7e5-g1f3'])).toEqual({ mode: 'learn', color: 'white', path: ['e2e4', 'e7e5', 'g1f3'], step: '', part: '' });
    expect(placeOf(['impara', 'nero', 'e2e4-c7c6', 'risposte', 'd2d4'])).toEqual({ mode: 'learn', color: 'black', path: ['e2e4', 'c7c6'], step: 'risposte', part: 'd2d4' });
    expect(placeOf(['impara', 'nero']).mode).toBe('mine');
  });

  it('a position three ways keeps its address, for either colour', () => {
    expect(placeOf(['bianco'])).toEqual({ mode: 'ways', color: 'white', path: [] });
    expect(placeOf(['nero', 'e2e4-c7c5'])).toEqual({ mode: 'ways', color: 'black', path: ['e2e4', 'c7c5'] });
    expect(restOf('white', [])).toEqual(['bianco']);
    expect(restOf('black', ['e2e4'])).toEqual(['nero', 'e2e4']);
  });

  it('a line being studied, and the lines of today', () => {
    expect(placeOf(studyRest('black', ['e2e4', 'c7c5']))).toEqual({ mode: 'study', color: 'black', path: ['e2e4', 'c7c5'] });
    expect(placeOf(['studia', 'bianco'])).toEqual({ mode: 'mine', color: 'white', path: [] });
    expect(placeOf(['ripasso'])).toEqual({ mode: 'review', color: 'white', path: [] });
  });

  it('the addresses of before lead where their things are now', () => {
    expect(placeOf(['repertorio', 'nero']).mode).toBe('mine');
    expect(placeOf(['scheda', 'e2e4-e7e5-g1f3-b8c6-f1c4']).mode).toBe('card');
    expect(placeOf(['studia', 'bianco', 'e2e4']).mode).toBe('study');
    expect(placeOf(['bianco', 'e2e4']).mode).toBe('ways');
  });

  it('moves that are not legal end the path, and castling is written as Lichess writes it', () => {
    expect(placeOf(['bianco', 'e2e4-e7e5-e4e6']).path).toEqual(['e2e4', 'e7e5']);
    expect(placeOf(['bianco', 'e2e4-e7e5-g1f3-b8c6-f1c4-f8c5-e1g1']).path.at(-1)).toBe('e1h1');
    expect(pathOf(['e4', 'e5', 'Nf3'], 2)).toEqual(['e2e4', 'e7e5']);
  });
});
