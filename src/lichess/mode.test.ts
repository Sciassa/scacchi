import { describe, expect, it } from 'vitest';

import { currentMode, demoRequested } from './mode';

describe('mode', () => {
  it('reads ?demo from the address', () => {
    expect(demoRequested('?demo')).toBe(true);
    expect(demoRequested('?demo=1&x=2')).toBe(true);
    expect(demoRequested('')).toBe(false);
    expect(demoRequested('?demonstration')).toBe(false);
  });

  it('is demo without a session, and with ?demo even when logged in', () => {
    expect(currentMode('', false)).toBe('demo');
    expect(currentMode('', true)).toBe('live');
    expect(currentMode('?demo', true)).toBe('demo');
  });
});
