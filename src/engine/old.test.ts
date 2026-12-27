import { describe, expect, it } from 'vitest';

import { LAST, nextOld } from './old.svelte';

const game = (id: string, analysed: boolean, plies = 40) => ({ id, analysed, plies });

describe('the games of before', () => {
  it('takes the most recent game that nobody has analysed', () => {
    const list = [game('a', true), game('b', false), game('c', false)];
    expect(nextOld(list, {})).toBe('b');
    expect(nextOld(list, { b: true })).toBe('c');
    expect(nextOld(list, { b: true, c: true })).toBeNull();
  });

  it('looks at the last twenty only, and never at a game too short to analyse', () => {
    const many = Array.from({ length: 30 }, (_, i) => game(`g${i}`, i < LAST));
    expect(nextOld(many, {})).toBeNull();
    expect(nextOld([game('short', false, 1), game('whole', false)], {})).toBe('whole');
  });
});
