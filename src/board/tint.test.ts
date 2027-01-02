import { describe, expect, it } from 'vitest';

import { BOARD_THEMES } from '../store/prefs';
import { contrast, luminance } from '../ui/color';
import { PIECE_CODES, PIECE_SET_IDS, pieceSource, pieceSvg, type PieceCode, type PieceSetId } from './pieces';
import { CLASSIC, coloursOf, DARK_MAX, darkTone, inkOf, LIGHT_MIN, lightTone, pairOf, PIECE_PAIRS, recolour, rimsFor, SEEN, standOff, tintOf, withRim } from './tint';

const SETS: readonly PieceSetId[] = PIECE_SET_IDS;
const CODES: readonly PieceCode[] = PIECE_CODES;
const drawing = pieceSource;

const PAIRS = PIECE_PAIRS.flatMap((pair) => (pair.tint ? [pair.tint] : []));
/** Colours nobody would call a light or a dark one: what «Colori tuoi» has to put right. */
const ODD = ['#ff0000', '#00ff00', '#0000ff', '#808080', '#000000', '#ffffff', '#739552', '#ffd400', '#123456', '#fedcba', '#7a1fa2', '#00bcd4'];

describe('the pairs', () => {
  it('are six, the first is the pieces as drawn', () => {
    expect(PIECE_PAIRS.map((pair) => pair.name)).toEqual(['Classico', 'Noce', 'Bordeaux', 'Notte', 'Ghiaccio', 'Ametista']);
    expect(PIECE_PAIRS[0]!.tint).toBeNull();
    expect(pairOf(null)?.id).toBe('classico');
    expect(pairOf({ light: '#f4e4da', dark: '#5f1a28' })?.id).toBe('bordeaux');
    expect(pairOf({ light: '#f4e4da', dark: '#1c2c58' })).toBeUndefined();
  });

  it('are used exactly as they were chosen: none of them needs its tone put right', () => {
    for (const pair of PAIRS) expect(tintOf(pair.light, pair.dark)).toEqual(pair);
  });
});

describe('a light colour stays light and a dark one stays dark', () => {
  it('whatever is picked', () => {
    for (const colour of ODD) {
      expect(luminance(lightTone(colour)), `light ${colour}`).toBeGreaterThanOrEqual(LIGHT_MIN - 0.004);
      expect(luminance(darkTone(colour)), `dark ${colour}`).toBeLessThanOrEqual(DARK_MAX + 0.004);
    }
  });

  it('a tone that is already right is not touched', () => {
    expect(lightTone('#f2dfbd')).toBe('#f2dfbd');
    expect(darkTone('#55321D')).toBe('#55321d');
  });

  it('a tone put right keeps its hue', () => {
    const hue = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
      const max = Math.max(r, g, b);
      const d = max - Math.min(r, g, b);
      if (d === 0) return -1;
      const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return h * 60;
    };
    const near = (a: number, b: number): boolean => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) <= 6;
    for (const colour of ODD.filter((c) => hue(c) >= 0)) {
      expect(near(hue(lightTone(colour)), hue(colour)), `light ${colour} → ${lightTone(colour)}`).toBe(true);
      expect(near(hue(darkTone(colour)), hue(colour)), `dark ${colour} → ${darkTone(colour)}`).toBe(true);
    }
  });

  it('the two of a pair are always told from each other', () => {
    for (const light of ODD) for (const dark of ODD) {
      const tint = tintOf(light, dark);
      expect(contrast(tint.light, tint.dark), `${light} ${dark}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the drawings in the colours of a pair', () => {
  it('there are five sets of twelve pieces', () => {
    expect([...SETS].sort()).toEqual(['cburnett', 'chessnut', 'kosal', 'merida', 'novecento']);
    expect(CODES).toHaveLength(12);
  });

  it('every colour a drawing states is one of the pair, or between them: nothing of the old colours is left', () => {
    for (const pair of PAIRS) {
      const ink = inkOf(pair.dark);
      const deep = luminance(ink) - 0.001;
      for (const set of SETS) for (const code of CODES) {
        const after = recolour(drawing(set, code), code[0] === 'w', pair);
        const colours = coloursOf(after);
        expect(colours.length, `${set}/${code}`).toBeGreaterThan(0);
        for (const colour of colours) {
          const l = luminance(colour);
          expect(l, `${set}/${code} ${colour}`).toBeGreaterThanOrEqual(Math.min(deep, luminance(pair.dark) * 0.2));
          expect(l, `${set}/${code} ${colour}`).toBeLessThanOrEqual(luminance(pair.light) + 0.001);
        }
      }
    }
  });

  it('a light piece has the light colour for its body and a dark one the dark colour', () => {
    for (const pair of PAIRS) for (const set of SETS) for (const code of CODES) {
      const colours = coloursOf(recolour(drawing(set, code), code[0] === 'w', pair));
      expect(colours, `${set}/${code}`).toContain(code[0] === 'w' ? pair.light : pair.dark);
    }
  });

  it('the black a drawing uses without saying it is coloured too', () => {
    // Chessnut's black knight is a shape with no fill at all.
    const source = drawing('chessnut', 'bn');
    expect(coloursOf(source)).toContain('#000000');
    const after = recolour(source, false, PAIRS[0]!);
    expect(after).toMatch(/<svg fill="#55321d"/);
    // A drawing whose shapes all state a fill gets none on the whole.
    expect(recolour(drawing('merida', 'bn'), false, PAIRS[0]!)).not.toMatch(/<svg fill=/);
  });

  it('only colours change: the shapes are the same', () => {
    const shapes = (svg: string): string[] => [...svg.matchAll(/\bd="[^"]*"/g)].map((found) => found[0]);
    for (const set of SETS) for (const code of CODES) {
      const source = drawing(set, code);
      const after = recolour(source, code[0] === 'w', PAIRS[2]!);
      expect(shapes(after)).toEqual(shapes(source));
      expect(after.length - source.length).toBeLessThan(40);
    }
  });

  it('shading keeps its order: what was lighter in a drawing is lighter still', () => {
    for (const pair of PAIRS) for (const set of SETS) for (const code of CODES) {
      const source = drawing(set, code);
      const before = coloursOf(source);
      const after = coloursOf(recolour(source, code[0] === 'w', pair));
      // The black nobody wrote is the last of `before`, and in `after` it is written first, on the drawing as a whole.
      const unsaid = after.length > 0 && /^<svg fill=/.test(recolour(source, code[0] === 'w', pair).slice(source.indexOf('<svg')));
      const said = unsaid ? before.slice(0, -1) : before;
      const mapped = unsaid ? after.slice(1) : after;
      expect(mapped.length, `${set}/${code}`).toBe(said.length);
      const full = (hex: string): string => (hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex);
      for (let i = 0; i < said.length; i++) for (let j = 0; j < said.length; j++) {
        if (luminance(full(said[i]!)) < luminance(full(said[j]!))) {
          expect(luminance(mapped[i]!), `${set}/${code} ${said[i]} < ${said[j]}`).toBeLessThanOrEqual(luminance(mapped[j]!) + 0.0005);
        }
      }
    }
  });
});

describe('«Classico»', () => {
  it('is the drawings as they are in the repository, character by character', () => {
    const plain = { tint: null, rims: { white: null, black: null } };
    for (const set of SETS) for (const code of CODES) expect(pieceSvg(set, code, plain)).toBe(pieceSource(set, code));
  });

  it('a pair changes every picture, and a line around the dark pieces changes only theirs', () => {
    const tint = PIECE_PAIRS[1]!.tint!;
    for (const set of SETS) for (const code of CODES) {
      const tinted = pieceSvg(set, code, { tint, rims: { white: null, black: null } });
      expect(tinted, `${set}/${code}`).not.toBe(pieceSource(set, code));
      const rimmed = pieceSvg(set, code, { tint, rims: { white: null, black: tint.light } });
      expect(rimmed === tinted, `${set}/${code}`).toBe(code[0] === 'w');
    }
  });
});

describe('pieces are told from the squares', () => {
  const boards = [
    ...BOARD_THEMES.map((theme) => [theme.light, theme.dark] as const),
    // «Colori tuoi» of the board: anything at all.
    ...ODD.flatMap((a) => ODD.map((b) => [a, b] as const)),
  ];
  const looks = [null, ...PAIRS, ...ODD.slice(0, 6).flatMap((a) => ODD.slice(6).map((b) => tintOf(a, b)))];

  it('with every board and every pair, both colours stand off both squares', () => {
    for (const tint of looks) for (const [light, dark] of boards) {
      const rims = rimsFor(tint, light, dark);
      for (const square of [light, dark]) for (const white of [true, false]) {
        expect(standOff(white, tint, rims, square), `${JSON.stringify(tint)} ${white ? 'white' : 'black'} on ${square}`).toBeGreaterThanOrEqual(SEEN);
      }
    }
  });

  it('the boards of the app need no line around the pieces as drawn', () => {
    for (const theme of BOARD_THEMES) expect(rimsFor(null, theme.light, theme.dark)).toEqual({ white: null, black: null });
  });

  it('dark pieces on squares too close to them take a line of the light colour', () => {
    const notte = PAIRS[2]!;
    expect(rimsFor(notte, '#aab2bb', '#56606c')).toEqual({ white: null, black: notte.light });
    expect(rimsFor(notte, '#ebecd0', '#739552')).toEqual({ white: null, black: null });
    expect(rimsFor(null, '#808080', '#101010').black).toBe(CLASSIC.light);
  });

  it('the line is drawn inside the picture, under the drawing, and leaves the drawing as it is', () => {
    const source = drawing('merida', 'bn');
    const rimmed = withRim(source, '#e6ecf7');
    expect(rimmed).toContain('flood-color="#e6ecf7"');
    expect(rimmed).toContain('<feMergeNode in="SourceGraphic"/>');
    const inside = /<g filter="url\(#cb-rim\)">(.*)<\/g><\/svg>$/s.exec(rimmed)?.[1];
    expect(source).toContain(inside);
  });
});
