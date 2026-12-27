import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFS, parsePrefs, sanitizePrefs } from './prefs';

describe('sanitizePrefs', () => {
  it('returns the defaults for anything that is not an object', () => {
    for (const raw of [null, undefined, 3, 'x', []]) expect(sanitizePrefs(raw)).toEqual(DEFAULT_PREFS);
  });

  it('keeps valid values', () => {
    const custom = {
      light: '#e3e6eb',
      dark: '#6c829b',
      pieces: 'kosal',
      motion: 'sobria',
      coords: false,
      sounds: false,
      volume: 0.25,
    };
    expect(sanitizePrefs(custom)).toEqual(custom);
  });

  it('resets both colours when one is broken', () => {
    const p = sanitizePrefs({ light: 'red', dark: '#000000' });
    expect([p.light, p.dark]).toEqual([DEFAULT_PREFS.light, DEFAULT_PREFS.dark]);
  });

  it('falls back on unknown piece sets and motion levels, and clamps the volume', () => {
    const p = sanitizePrefs({ pieces: '3d', motion: 'turbo', volume: 9 });
    expect(p.pieces).toBe('merida');
    expect(p.motion).toBe('piena');
    expect(p.volume).toBe(1);
  });
});

describe('parsePrefs', () => {
  it('survives missing or corrupted storage', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{not json')).toEqual(DEFAULT_PREFS);
  });
});
