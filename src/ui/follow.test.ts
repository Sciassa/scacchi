import { describe, expect, it } from 'vitest';

import { scrollFor } from './follow';

describe('a list that keeps its move in view', () => {
  it('leaves the list alone while the move is in view', () => {
    expect(scrollFor(40, 30, 0, 200)).toBeNull();
    expect(scrollFor(170, 30, 0, 200)).toBeNull();
    expect(scrollFor(300, 30, 280, 60)).toBeNull();
  });

  it('a list made lower brings the move back, in the middle of what is left', () => {
    // Nine rows of 30 px, the last one on the board, and room for two.
    expect(scrollFor(240, 30, 0, 60)).toBe(225);
    // The move is above what is shown.
    expect(scrollFor(30, 30, 200, 60)).toBe(15);
  });

  it('never scrolls before the beginning', () => {
    expect(scrollFor(0, 30, 100, 200)).toBe(0);
  });
});
