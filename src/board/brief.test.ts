import { describe, expect, it } from 'vitest';

import { BRIEF_LIMIT, briefRate, fullTime, type MoveShape } from './brief';

const shape = (over: Partial<MoveShape>): MoveShape => ({ distance: 1, capture: false, promotion: false, castle: false, dropped: false, ...over });

describe('the short version of a move', () => {
  it('leaves a short quiet move as it is', () => {
    expect(briefRate(shape({}))).toBe(1);
    expect(briefRate(shape({ distance: 2, dropped: true }))).toBe(1);
  });

  it('ends every move within the limit, however long', () => {
    for (const distance of [1, 2, 4, 7, Math.hypot(7, 7)]) {
      for (const capture of [false, true]) {
        for (const promotion of [false, true]) {
          for (const dropped of [false, true]) {
            const s = shape({ distance, capture, promotion, dropped });
            expect(fullTime(s) / briefRate(s), JSON.stringify(s)).toBeLessThanOrEqual(BRIEF_LIMIT - 20);
          }
        }
      }
    }
    const castle = shape({ distance: 2, castle: true });
    expect(fullTime(castle) / briefRate(castle)).toBeLessThanOrEqual(BRIEF_LIMIT - 20);
  });

  it('speeds up a long capture, and never slows anything down', () => {
    expect(briefRate(shape({ distance: 7, capture: true }))).toBeGreaterThan(1.3);
    expect(briefRate(shape({ distance: 0, dropped: true }))).toBe(1);
  });
});
