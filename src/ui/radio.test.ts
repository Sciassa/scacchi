import { describe, expect, it } from 'vitest';

import { nextChoice } from './radio';

describe('nextChoice', () => {
  it('moves with the arrows and wraps around', () => {
    expect(nextChoice('ArrowDown', 0, 5)).toBe(1);
    expect(nextChoice('ArrowRight', 4, 5)).toBe(0);
    expect(nextChoice('ArrowUp', 0, 5)).toBe(4);
    expect(nextChoice('ArrowLeft', 3, 5)).toBe(2);
  });

  it('jumps to the ends', () => {
    expect(nextChoice('Home', 3, 5)).toBe(0);
    expect(nextChoice('End', 1, 5)).toBe(4);
  });

  it('leaves other keys alone', () => {
    expect(nextChoice('Enter', 1, 5)).toBeNull();
    expect(nextChoice('a', 1, 5)).toBeNull();
    expect(nextChoice('ArrowDown', 0, 0)).toBeNull();
  });
});
