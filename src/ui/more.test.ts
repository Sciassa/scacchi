import { describe, expect, it } from 'vitest';
import { moreOf } from './more';

describe('a box that scrolls says where there is more', () => {
  it('says nothing when everything is in view', () => {
    expect(moreOf(0, 400, 400)).toBe('');
    expect(moreOf(0, 400, 401)).toBe('');
  });
  it('says down at the top of a longer content', () => {
    expect(moreOf(0, 400, 900)).toBe('down');
  });
  it('says both in the middle', () => {
    expect(moreOf(120, 400, 900)).toBe('up down');
  });
  it('says up at the end, whatever the rounding', () => {
    expect(moreOf(500, 400, 900)).toBe('up');
    expect(moreOf(498.6, 400, 900)).toBe('up');
  });
});
