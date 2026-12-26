import { describe, expect, it } from 'vitest';

import { tabState } from './tab';

describe('the tab of the browser', () => {
  it('says nothing when nothing is going on', () => {
    expect(tabState({ playing: false, myTurn: false, plies: 0, waiting: false })).toEqual({ title: '', alert: false });
  });

  it('says we are looking for an opponent', () => {
    expect(tabState({ playing: false, myTurn: false, plies: 0, waiting: true }).title).toBe('Cerco un avversario');
  });

  it('says the game has been found, then whose turn it is', () => {
    expect(tabState({ playing: true, myTurn: false, plies: 0, waiting: false })).toEqual({ title: 'Partita trovata', alert: false });
    expect(tabState({ playing: true, myTurn: true, plies: 0, waiting: false })).toEqual({ title: 'Tocca a te', alert: true });
    expect(tabState({ playing: true, myTurn: false, plies: 7, waiting: false })).toEqual({ title: 'In partita', alert: false });
    // A game beats a search still open.
    expect(tabState({ playing: true, myTurn: true, plies: 8, waiting: true }).title).toBe('Tocca a te');
  });
});
