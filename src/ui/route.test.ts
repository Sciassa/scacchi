import { describe, expect, it } from 'vitest';

import { hrefFor, parseHash } from './route';
import { SECTIONS } from './sections';

describe('parseHash', () => {
  it('reads the view and what follows it', () => {
    expect(parseHash('#/aspetto')).toEqual({ view: 'aspetto', rest: [] });
    expect(parseHash('#/aspetto/abc123/19')).toEqual({ view: 'aspetto', rest: ['abc123', '19'] });
    expect(parseHash('#crediti')).toEqual({ view: 'crediti', rest: [] });
  });

  it('falls back to the first section', () => {
    for (const hash of ['', '#', '#/', '#/nonesiste', '#/../etc']) {
      expect(parseHash(hash)).toEqual({ view: 'gioca', rest: [] });
    }
  });

  it('does not open a section that is not built yet', () => {
    for (const section of SECTIONS.filter((s) => !s.ready)) {
      expect(parseHash(hrefFor(section.id)).view, section.id).toBe('gioca');
    }
  });

  it('round-trips with hrefFor', () => {
    for (const section of SECTIONS.filter((s) => s.ready)) {
      expect(parseHash(hrefFor(section.id)).view).toBe(section.id);
    }
  });
});
