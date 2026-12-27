import { describe, expect, it } from 'vitest';

import { SampleLichess } from '../demo/lichess';
import { themeName } from './themes';
import { angleFor, attempts, ENOUGH, weakThemes } from './weak';

const results = (nb: number, firstWins: number) => ({ results: { nb, firstWins, replayWins: 0, puzzleRatingAvg: 1500, performance: 1500 } });

describe('weak themes', () => {
  it('takes themes with at least ten attempts, the lowest share of first tries first', () => {
    const dashboard = { days: 30, global: results(120, 70).results, themes: { fork: { theme: 'Fork', ...results(40, 30) }, pin: { theme: 'Pin', ...results(30, 9) }, skewer: { theme: 'Skewer', ...results(ENOUGH - 1, 0) }, deflection: { theme: 'Deflection', ...results(ENOUGH, 4) } } };
    expect(weakThemes(dashboard).map((theme) => theme.key)).toEqual(['pin', 'deflection', 'fork']);
    expect(angleFor(dashboard)).toMatchObject({ angle: 'pin', weak: { name: 'Inchiodatura', nb: 30, firstWins: 9 } });
    // One of the three weakest, a different one each day.
    expect([0, 1, 2, 3].map((turn) => angleFor(dashboard, turn).angle)).toEqual(['pin', 'deflection', 'fork', 'pin']);
    expect(attempts(dashboard)).toBe(120);
  });

  it('falls back to mix, and knows it, when the dashboard says too little', () => {
    expect(angleFor({ days: 30, global: results(4, 2).results, themes: { fork: { theme: 'Fork', ...results(4, 2) } } })).toEqual({ angle: 'mix', weak: null });
    expect(angleFor(null)).toEqual({ angle: 'mix', weak: null });
    expect(angleFor({ themes: 'nonsense' })).toEqual({ angle: 'mix', weak: null });
  });

  it('reads the dashboard of the sample Lichess', () => {
    const sample = new SampleLichess();
    const answer = sample.answer({ method: 'GET', host: 'lichess', path: '/api/puzzle/dashboard/30', query: new URLSearchParams(), body: '' });
    const weak = weakThemes(answer!.json);
    expect(weak.length).toBeGreaterThan(5);
    for (let i = 1; i < weak.length; i++) expect(weak[i - 1]!.firstWins / weak[i - 1]!.nb).toBeLessThanOrEqual(weak[i]!.firstWins / weak[i]!.nb);
    expect(weak.every((theme) => theme.nb >= ENOUGH)).toBe(true);
  });

  it('names themes in Italian, and keeps the name of Lichess for one it does not know', () => {
    expect(themeName('pin')).toBe('Inchiodatura');
    expect(themeName('fork', 'Fork')).toBe('Forchetta');
    expect(themeName('somethingNew', 'Something new')).toBe('Something new');
    expect(themeName('somethingNew')).toBe('somethingNew');
  });
});
