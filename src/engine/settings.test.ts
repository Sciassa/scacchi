import { describe, expect, it } from 'vitest';

import { parseSettings } from './settings';

describe('what is saved about the engine', () => {
  it('reads the switch of the old games and the edition', () => {
    expect(parseSettings('{"old":false,"edition":"lite"}')).toEqual({ old: false, edition: 'lite' });
    expect(parseSettings('{"edition":"full"}')).toEqual({ edition: 'full' });
  });

  it('what was saved before the editions existed is still read', () => {
    expect(parseSettings('{"old":true}')).toEqual({ old: true });
  });

  it('drops what it does not know', () => {
    expect(parseSettings('{"old":"yes","edition":"huge","more":1}')).toEqual({});
    expect(parseSettings('not json')).toEqual({});
    expect(parseSettings(null)).toEqual({});
    expect(parseSettings('[]')).toEqual({});
  });
});
