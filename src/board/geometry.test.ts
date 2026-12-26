import { parseSquare } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { cellFromPoint, cellIndex, cellOf, isDarkCell, ringDistances, squareAt } from './geometry';

const sq = (name: string): number => parseSquare(name)!;

describe('cells and squares', () => {
  it('puts a1 bottom left for White and top right for Black', () => {
    expect(cellOf(sq('a1'), 'white')).toEqual({ col: 0, row: 7 });
    expect(cellOf(sq('h8'), 'white')).toEqual({ col: 7, row: 0 });
    expect(cellOf(sq('a1'), 'black')).toEqual({ col: 7, row: 0 });
    expect(cellOf(sq('e2'), 'black')).toEqual({ col: 3, row: 1 });
  });

  it('round-trips every square in both orientations', () => {
    for (const color of ['white', 'black'] as const) {
      for (let s = 0; s < 64; s++) expect(squareAt(cellOf(s, color), color)).toBe(s);
    }
  });

  it('keeps a1 dark and h1 light whatever the orientation', () => {
    for (const color of ['white', 'black'] as const) {
      expect(isDarkCell(cellOf(sq('a1'), color))).toBe(true);
      expect(isDarkCell(cellOf(sq('h1'), color))).toBe(false);
      expect(isDarkCell(cellOf(sq('d1'), color))).toBe(false);
    }
  });
});

describe('cellFromPoint', () => {
  const rect = { left: 100, top: 50, width: 800, height: 800 };
  it('finds the cell under a point', () => {
    expect(cellFromPoint(100, 50, rect)).toEqual({ col: 0, row: 0 });
    expect(cellFromPoint(899, 849, rect)).toEqual({ col: 7, row: 7 });
    expect(cellFromPoint(450, 450, rect)).toEqual({ col: 3, row: 4 });
  });
  it('returns null outside the board', () => {
    expect(cellFromPoint(99, 60, rect)).toBeNull();
    expect(cellFromPoint(900, 60, rect)).toBeNull();
  });
});

describe('ringDistances', () => {
  it('measures king moves from the origin', () => {
    const d = ringDistances({ col: 1, row: 3 });
    expect(d[cellIndex({ col: 1, row: 3 })]).toBe(0);
    expect(d[cellIndex({ col: 2, row: 4 })]).toBe(1);
    expect(d[cellIndex({ col: 7, row: 3 })]).toBe(6);
    expect(Math.max(...d)).toBe(6);
  });
});
