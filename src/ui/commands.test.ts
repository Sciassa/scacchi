import { describe, expect, it } from 'vitest';

import { filterCommands } from './commands';

const list = [
  { title: 'Vai a Gioca', group: 'Sezioni' },
  { title: 'Animazioni: sobrie', group: 'Aspetto' },
  { title: 'Schermo intero', group: 'Finestra' },
  { title: 'Apri la mia musica', group: 'Finestra' },
];

describe('filterCommands', () => {
  it('returns everything for an empty query', () => {
    expect(filterCommands(list, '  ')).toHaveLength(4);
  });
  it('matches every word, in any order, ignoring case', () => {
    expect(filterCommands(list, 'SOBRIE anim').map((c) => c.title)).toEqual(['Animazioni: sobrie']);
  });
  it('searches the group too', () => {
    expect(filterCommands(list, 'finestra')).toHaveLength(2);
  });
  it('ignores accents', () => {
    expect(filterCommands([{ title: 'Apertura Réti', group: 'Aperture' }], 'reti')).toHaveLength(1);
  });
});
