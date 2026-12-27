import { describe, expect, it } from 'vitest';

import { KINDS, LABELLED_KINDS } from '../board/kinds';
import { BOARD_THEMES } from '../store/prefs';
import { blend, contrast, inkOn, readableOn, textOnLight } from './color';
import tokens from './tokens.css?raw';

const token = (name: string): string => {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens);
  if (!match) throw new Error(`token --${name} not found`);
  return match[1]!;
};

describe('contrast', () => {
  it('follows the WCAG formula', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrast('#123456', '#123456')).toBe(1);
  });

  it('picks the ink that reads better', () => {
    expect(inkOn('#ffffff')).toBe('#000000');
    expect(inkOn('#111316')).toBe('#ffffff');
  });
});

describe('readableOn', () => {
  it('keeps a colour that is already readable', () => {
    expect(readableOn('#ffffff', '#222222')).toBe('#222222');
  });

  it('reaches AA on every board theme, both ways', () => {
    for (const theme of BOARD_THEMES) {
      expect(contrast(theme.light, readableOn(theme.light, theme.dark))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.dark, readableOn(theme.dark, theme.light))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('reaches AA on colours the user might pick', () => {
    for (const [bg, wanted] of [['#808080', '#7f7f7f'], ['#ff0000', '#00ff00'], ['#000000', '#000000'], ['#ffffff', '#ffffff']] as const) {
      expect(contrast(bg, readableOn(bg, wanted))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('design tokens', () => {
  it('gives every move label a readable text colour', () => {
    for (const kind of LABELLED_KINDS) {
      const ink = KINDS[kind].darkText ? '#000000' : '#ffffff';
      expect(contrast(token(`k-${kind}`), ink), kind).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps text readable on the floor, on controls and on what floats above', () => {
    // Controls are white at 7% and 12.5% (--fill, --fill-2), wherever they stand.
    const surfaces = [token('floor'), token('sheet')].flatMap((under) => [
      under,
      blend(under, '#ffffff', 0x12 / 255),
      blend(under, '#ffffff', 0x20 / 255),
    ]);
    for (const surface of surfaces) {
      expect(contrast(surface, token('ink')), surface).toBeGreaterThanOrEqual(4.5);
      expect(contrast(surface, token('soft')), surface).toBeGreaterThanOrEqual(4.5);
    }
    expect(tokens).toContain('--fill: #ffffff12');
    expect(tokens).toContain('--fill-2: #ffffff20');
  });

  it('keeps the main action readable on every board, and on colours the user might pick', () => {
    for (const light of [...BOARD_THEMES.map((t) => t.light), '#000000', '#ffffff', '#3355aa', '#808080']) {
      expect(contrast(light, textOnLight(light)), light).toBeGreaterThanOrEqual(4.5);
    }
    expect(textOnLight('#ebecd0')).toBe(token('on-light'));
  });

  it('keeps error messages readable on the floor and on a sheet', () => {
    expect(contrast(token('floor'), token('danger-text'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('sheet'), token('danger-text'))).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the signs of the tablebase readable on their tiles', () => {
    expect(contrast(token('tb-win'), '#000000')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('tb-draw'), '#000000')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('tb-loss'), '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the low-time amber readable as text', () => {
    expect(contrast(token('floor'), token('amber'))).toBeGreaterThanOrEqual(4.5);
  });
});
