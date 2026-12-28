import { describe, expect, it } from 'vitest';

import { arrangementOf, frameFor, journey, remFor } from './frame';

/** The sizes of the layout skill. */
const WIDE: readonly [number, number][] = [
  [2560, 1080],
  [3440, 1440],
  [2560, 960],
  [3440, 1320],
  [2140, 1080],
  [1720, 1080],
  [2290, 1440],
  [1920, 1080],
  [1366, 768],
];
const NARROW: readonly [number, number][] = [
  [800, 900],
  [390, 844],
];

describe('frameFor', () => {
  it('gives the board at least 90% of the height wherever zones fit beside it', () => {
    for (const arrangement of ['centre', 'left'] as const) {
      for (const [w, h] of WIDE) {
        const f = frameFor(arrangement, w, h);
        expect(f.narrow, `${arrangement} ${w}×${h}`).toBe(false);
        expect(f.size, `${arrangement} ${w}×${h}`).toBeGreaterThanOrEqual(h * 0.9);
        expect(f.size).toBeLessThanOrEqual(h);
      }
    }
  });

  it('keeps the board as large in a window docked beside another one', () => {
    for (const arrangement of ['centre', 'left'] as const) {
      const full = frameFor(arrangement, 2560, 1080).size;
      expect(frameFor(arrangement, 2140, 1080).size).toBe(full);
      expect(frameFor(arrangement, 1720, 1080).size).toBe(full);
      expect(frameFor(arrangement, 2290, 1440).size).toBe(frameFor(arrangement, 3440, 1440).size);
    }
  });

  it('leaves room for the zones and stays inside the window', () => {
    for (const arrangement of ['centre', 'left', 'review'] as const) {
      for (const [w, h] of WIDE) {
        const f = frameFor(arrangement, w, h);
        expect(f.x).toBeGreaterThanOrEqual(f.rail);
        expect(f.x + f.size).toBeLessThanOrEqual(w);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.y + f.size).toBeLessThanOrEqual(h);
        if (arrangement === 'centre') {
          expect(f.x - f.rail, `${w}×${h}`).toBeGreaterThanOrEqual(15.5 * f.rem - 1);
          expect(w - f.x - f.size).toBeGreaterThanOrEqual(15.5 * f.rem - 1);
        } else if (arrangement === 'left') {
          expect(w - f.x - f.size).toBeGreaterThanOrEqual(19 * f.rem);
        }
      }
    }
  });

  it('puts every square on whole pixels', () => {
    for (const [w, h] of WIDE) {
      const f = frameFor('centre', w, h);
      expect(f.size % 8).toBe(0);
      expect(Number.isInteger(f.x) && Number.isInteger(f.y)).toBe(true);
    }
  });

  it('stacks everything in one column when nothing fits beside the board', () => {
    for (const [w, h] of NARROW) {
      const f = frameFor('centre', w, h);
      expect(f.narrow, `${w}×${h}`).toBe(true);
      expect(f.size).toBe(w);
    }
  });

  it('shrinks the board before giving up, so clocks and moves stay beside it', () => {
    for (const [w, h] of [[1100, 700], [1280, 1080]] as const) {
      const f = frameFor('centre', w, h);
      expect(f.narrow, `${w}×${h}`).toBe(false);
      expect(f.size).toBeGreaterThan(h * 0.62);
    }
  });

  it('makes room for the strip below the board in Rivedi', () => {
    const f = frameFor('review', 2560, 1080);
    expect(f.narrow).toBe(false);
    expect(f.y + f.size).toBeLessThan(1080 * 0.81);
  });
});

describe('arrangementOf', () => {
  it('follows what a section is showing', () => {
    expect(arrangementOf('rivedi', [])).toBe('left');
    expect(arrangementOf('rivedi', ['abcdefgh', '12'])).toBe('review');
    // Allenati: the proposal and the report beside a large board, a run or an ending with the board in the middle.
    expect(arrangementOf('allenati', [])).toBe('left');
    expect(arrangementOf('allenati', ['tempo'])).toBe('left');
    expect(arrangementOf('allenati', ['sessione'])).toBe('centre');
    expect(arrangementOf('allenati', ['finali', 'lucena'])).toBe('centre');
    // Aperture: the three columns beside a large board, the training of the repertoire with the board in the middle.
    expect(arrangementOf('aperture', [])).toBe('table');
    expect(arrangementOf('aperture', ['nero', 'e2e4-c7c5'])).toBe('table');
    expect(arrangementOf('aperture', ['studia', 'bianco', 'e2e4-e7e5'])).toBe('table');
  });

  it('a zone with a table keeps the board as large on a wide screen, and takes room from it in a narrow window', () => {
    for (const [w, h] of [[2560, 1080], [3440, 1440], [1720, 1080], [1366, 768]] as const) {
      expect(frameFor('table', w, h)).toEqual(frameFor('left', w, h));
    }
    const half = frameFor('table', 1280, 1080);
    expect(half.narrow).toBe(false);
    expect(half.size).toBeLessThan(frameFor('left', 1280, 1080).size);
    // What is left beside the board holds the three columns.
    expect(1280 - half.x - half.size).toBeGreaterThanOrEqual(33 * half.rem);
  });
});

describe('remFor', () => {
  it('follows the size of the window, within 15 and 30 pixels', () => {
    expect(remFor(2560, 1080)).toBeCloseTo(18, 1);
    expect(remFor(3440, 1440)).toBeCloseTo(24, 1);
    expect(remFor(390, 844)).toBe(15);
    expect(remFor(7680, 3200)).toBe(30);
  });
});

describe('journey', () => {
  it('starts where the board was and ends where it is', () => {
    expect(journey({ x: 100, y: 20, size: 500 }, { x: 300, y: 40, size: 1000 })).toBe('translate(-200px, -20px) scale(0.5)');
    expect(journey({ x: 5, y: 5, size: 80 }, { x: 5, y: 5, size: 80 })).toBe('translate(0px, 0px) scale(1)');
  });
});
