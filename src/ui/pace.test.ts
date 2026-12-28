import { afterEach, describe, expect, it } from 'vitest';

import { FACTOR, pace, paced, sanitizeSpeed, setSpeed, SPEEDS, unhurried } from './pace.svelte';

afterEach(() => setSpeed('normale'));

describe('the pace of what moves by itself', () => {
  it('normal is the pace there was, slow about half of it, fast about twice', () => {
    expect(FACTOR.normale).toBe(1);
    expect(FACTOR.lenta).toBe(2);
    expect(FACTOR.veloce).toBe(0.5);
    expect(SPEEDS.map((speed) => speed.name)).toEqual(['Lenta', 'Normale', 'Veloce']);
    expect(pace.speed).toBe('normale');
    expect(paced(950)).toBe(950);
    setSpeed('lenta');
    expect(paced(950)).toBe(1900);
    setSpeed('veloce');
    expect(paced(950)).toBe(475);
  });

  it('a wait that covers an effect is never shorter than the effect', () => {
    setSpeed('veloce');
    expect(unhurried(3200)).toBe(3200);
    setSpeed('lenta');
    expect(unhurried(3200)).toBe(6400);
  });

  it('anything else that was saved is the normal pace', () => {
    expect(sanitizeSpeed('veloce')).toBe('veloce');
    expect(sanitizeSpeed('lenta')).toBe('lenta');
    expect(sanitizeSpeed('fast')).toBe('normale');
    expect(sanitizeSpeed(null)).toBe('normale');
    expect(sanitizeSpeed(2)).toBe('normale');
  });
});
