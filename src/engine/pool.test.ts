import { describe, expect, it } from 'vitest';

import { enginesFor } from './pool';

describe('how many engines', () => {
  it('cores minus two, from one to six', () => {
    expect(enginesFor(undefined, false)).toBe(1);
    expect(enginesFor(1, false)).toBe(1);
    expect(enginesFor(2, false)).toBe(1);
    expect(enginesFor(4, false)).toBe(2);
    expect(enginesFor(8, false)).toBe(6);
    expect(enginesFor(32, false)).toBe(6);
  });

  it('two at most on a phone', () => {
    expect(enginesFor(8, true)).toBe(2);
    expect(enginesFor(2, true)).toBe(1);
  });
});
