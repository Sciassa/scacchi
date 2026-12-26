import { describe, expect, it } from 'vitest';

import { hrefFor, parseHash } from './route';

describe('parseHash', () => {
  it('reads the view and what follows it', () => {
    expect(parseHash('#/aspetto')).toEqual({ view: 'aspetto', rest: [] });
    expect(parseHash('#/rivedi/abc123/19')).toEqual({ view: 'rivedi', rest: ['abc123', '19'] });
    expect(parseHash('#crediti')).toEqual({ view: 'crediti', rest: [] });
  });

  it('falls back to the first section', () => {
    for (const hash of ['', '#', '#/', '#/nonesiste', '#/../etc']) {
      expect(parseHash(hash)).toEqual({ view: 'gioca', rest: [] });
    }
  });

  it('round-trips with hrefFor', () => {
    expect(parseHash(hrefFor('allenati')).view).toBe('allenati');
  });
});
