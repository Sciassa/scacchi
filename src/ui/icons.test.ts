import { describe, expect, it } from 'vitest';

import { filled, iconPaths, pathsOf } from './icons';

describe('icons', () => {
  it('reads the paths of a Phosphor file', () => {
    expect(pathsOf('<svg viewBox="0 0 256 256"><path d="M1,2Z"/><path opacity="0.2" d="M3,4Z"/></svg>')).toEqual([
      'M1,2Z',
      'M3,4Z',
    ]);
  });

  it('carries a drawing for every icon', () => {
    for (const name of ['sword', 'palette', 'cpu-fill', 'corners-out'] as const) {
      expect(iconPaths(name).length).toBeGreaterThan(0);
    }
  });

  it('knows the filled twin, and falls back to the outline', () => {
    expect(filled('sword')).toBe('sword-fill');
    expect(filled('flag')).toBe('flag');
  });
});
