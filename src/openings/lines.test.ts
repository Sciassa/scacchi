import { describe, expect, it } from 'vitest';

import { asks, isMine, lineOf, movesText, startsWith } from './lines';

describe('a line of moves', () => {
  it('is its moves, written the one way', () => {
    const line = lineOf(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1h1'])!;
    expect(line.id).toBe('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1h1');
    expect(line.sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']);
    expect(lineOf(['e2e4', 'e2e4'])).toBeNull();
    expect(lineOf([])).toEqual({ id: '', ucis: [], sans: [] });
  });

  it('is read in Italian, with the number where a reader needs it', () => {
    expect(movesText(['e4', 'e5', 'Nf3', 'Nc6'])).toBe('1. e4 e5 2. Cf3 Cc6');
    expect(movesText(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 3)).toBe('2… Cc6 3. Ab5');
    expect(movesText([])).toBe('');
  });

  it('knows whose move each ply is, and whether it asks anything of a side', () => {
    expect(isMine(0, 'white')).toBe(true);
    expect(isMine(1, 'white')).toBe(false);
    expect(isMine(1, 'black')).toBe(true);
    expect(asks(['e2e4'], 'white')).toBe(true);
    expect(asks(['e2e4'], 'black')).toBe(false);
    expect(startsWith(['e2e4', 'e7e5'], ['e2e4'])).toBe(true);
    expect(startsWith(['e2e4'], ['e2e4', 'e7e5'])).toBe(false);
  });
});
