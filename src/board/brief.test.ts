import { describe, expect, it } from 'vitest';

import { BRIEF_LIMIT, briefRate, fullTime, type MoveShape } from './brief';
import { DROP_STYLES, landingTime } from './drop';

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

  it('a piece let go lands within the limit too, whichever way it lands', () => {
    for (const style of DROP_STYLES) {
      for (const capture of [false, true]) {
        const s = shape({ distance: 3, capture, dropped: true, landing: landingTime(style) });
        expect(fullTime(s)).toBeGreaterThanOrEqual(landingTime(style));
        expect(fullTime(s) / briefRate(s), JSON.stringify(s)).toBeLessThanOrEqual(BRIEF_LIMIT - 20);
      }
    }
    // The two short ones run at their own speed; the long one is the only one hurried.
    expect(briefRate(shape({ dropped: true, landing: landingTime('appoggio') }))).toBe(1);
    expect(briefRate(shape({ dropped: true, landing: landingTime('rimbalzo') }))).toBe(1);
    expect(briefRate(shape({ dropped: true, landing: landingTime('oscillazione') }))).toBeGreaterThan(1.2);
    // A move that was not dragged has no landing to count.
    expect(fullTime(shape({ landing: 460 }))).toBe(fullTime(shape({})));
  });

  it('speeds up a long capture, and never slows anything down', () => {
    expect(briefRate(shape({ distance: 7, capture: true }))).toBeGreaterThan(1.3);
    expect(briefRate(shape({ distance: 0, dropped: true }))).toBe(1);
  });
});
