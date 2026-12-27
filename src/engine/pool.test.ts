import { describe, expect, it } from 'vitest';

import { enginesFor, fullEnginesFor } from './pool';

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

  it('of the complete edition: three at most, two with 8 GB or when the browser does not say, one with less', () => {
    expect(fullEnginesFor(16, 32)).toBe(3);
    expect(fullEnginesFor(16, 16)).toBe(3);
    expect(fullEnginesFor(16, 8)).toBe(2);
    expect(fullEnginesFor(16, undefined)).toBe(2);
    expect(fullEnginesFor(16, 4)).toBe(1);
    expect(fullEnginesFor(16, 0.5)).toBe(1);
  });

  it('of the complete edition: never more than the cores allow', () => {
    expect(fullEnginesFor(4, 32)).toBe(2);
    expect(fullEnginesFor(2, 32)).toBe(1);
    expect(fullEnginesFor(undefined, 32)).toBe(1);
  });
});
