import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFS, lookOf, parsePrefs, sanitizePrefs, tintIn } from './prefs';

describe('sanitizePrefs', () => {
  it('returns the defaults for anything that is not an object', () => {
    for (const raw of [null, undefined, 3, 'x', []]) expect(sanitizePrefs(raw)).toEqual(DEFAULT_PREFS);
  });

  it('keeps valid values', () => {
    const custom = {
      light: '#e3e6eb',
      dark: '#6c829b',
      pieces: 'kosal',
      pieceLight: '#f4e4da',
      pieceDark: '#5f1a28',
      motion: 'sobria',
      drop: 'rimbalzo',
      coords: false,
      sounds: false,
      volume: 0.25,
    };
    expect(sanitizePrefs(custom)).toEqual(custom);
  });

  it('who never chose the colours of the pieces stays with «Classico»', () => {
    expect(DEFAULT_PREFS.pieceLight).toBe('');
    expect(DEFAULT_PREFS.pieceDark).toBe('');
    const old = sanitizePrefs({ pieces: 'kosal', light: '#e3e6eb', dark: '#6c829b' });
    expect([old.pieceLight, old.pieceDark]).toEqual(['', '']);
    expect(tintIn(old)).toBeNull();
    expect(lookOf(old)).toEqual({ tint: null, rims: { white: null, black: null } });
  });

  it('the colours of the pieces are a pair or nothing', () => {
    for (const odd of [{ pieceLight: '#f4e4da' }, { pieceDark: '#5f1a28' }, { pieceLight: 'red', pieceDark: '#5f1a28' }, { pieceLight: 7, pieceDark: null }]) {
      const p = sanitizePrefs(odd);
      expect([p.pieceLight, p.pieceDark]).toEqual(['', '']);
    }
  });

  it('a light colour that is not light, or a dark one that is not dark, is put right and saved as it is used', () => {
    const p = sanitizePrefs({ pieceLight: '#5f1a28', pieceDark: '#f4e4da' });
    expect(p.pieceLight).not.toBe('#5f1a28');
    expect(p.pieceDark).not.toBe('#f4e4da');
    // Put right once: reading it again changes nothing.
    expect(sanitizePrefs(p)).toEqual(p);
    expect(tintIn(p)).toEqual({ light: p.pieceLight, dark: p.pieceDark });
  });

  it('dark pieces take a line around them only on a board that would hide them', () => {
    const notte = { pieceLight: '#e6ecf7', pieceDark: '#1c2c58' };
    expect(lookOf({ ...notte, light: '#ebecd0', dark: '#739552' }).rims.black).toBeNull();
    expect(lookOf({ ...notte, light: '#aab2bb', dark: '#56606c' }).rims.black).toBe('#e6ecf7');
  });

  it('resets both colours when one is broken', () => {
    const p = sanitizePrefs({ light: 'red', dark: '#000000' });
    expect([p.light, p.dark]).toEqual([DEFAULT_PREFS.light, DEFAULT_PREFS.dark]);
  });

  it('falls back on unknown piece sets, motion levels and landings, and clamps the volume', () => {
    const p = sanitizePrefs({ pieces: '3d', motion: 'turbo', drop: 'capriola', volume: 9 });
    expect(p.pieces).toBe('merida');
    expect(p.motion).toBe('piena');
    expect(p.drop).toBe('oscillazione');
    expect(p.volume).toBe(1);
  });

  it('knows the Novecento pieces, and keeps Merida as the default', () => {
    expect(sanitizePrefs({ pieces: 'novecento' }).pieces).toBe('novecento');
    expect(DEFAULT_PREFS.pieces).toBe('merida');
  });

  it('drops what an older version saved and no longer exists: the music link', () => {
    const old = sanitizePrefs({ pieces: 'kosal', musicUrl: 'https://example.com/playlist' });
    expect(old.pieces).toBe('kosal');
    expect('musicUrl' in old).toBe(false);
    expect(parsePrefs(JSON.stringify({ musicUrl: 'javascript:alert(1)' }))).toEqual(DEFAULT_PREFS);
  });
});

describe('parsePrefs', () => {
  it('survives missing or corrupted storage', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{not json')).toEqual(DEFAULT_PREFS);
  });
});
