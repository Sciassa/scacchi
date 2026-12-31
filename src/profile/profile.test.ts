import { describe, expect, it } from 'vitest';

import { SampleLichess } from '../demo/lichess';
import { chartPath, count, countsInWords, crossInWords, historyInWords, lastYear, mainHistory, playedInWords, progressText, readCross, readHistory, readProfile, seenInWords, sinceInWords, type History } from './profile';

/** The example of the documentation of Lichess, shortened. */
const GEORGES = {
  id: 'georges',
  username: 'Georges',
  perfs: {
    chess960: { games: 2945, rating: 1609, rd: 60, prog: -22, prov: true },
    blitz: { games: 2945, rating: 1609, rd: 60, prog: -22, prov: true },
    rapid: { games: 420, rating: 1702, rd: 60, prog: 8 },
    bullet: { games: 0, rating: 1500, rd: 500, prog: 0, prov: true },
    puzzle: { games: 2945, rating: 1900, rd: 60, prog: 0 },
    storm: { runs: 44, score: 61 },
  },
  title: 'NM',
  createdAt: 1290415680000,
  seenAt: 1522636452014,
  playTime: { total: 3296897, tv: 12134 },
  count: { all: 9265, rated: 7157, ai: 531, draw: 340, loss: 4480, win: 4440 },
  tosViolation: false,
};

describe('the public page of a player', () => {
  it('keeps what is shown, in the order of the app, and leaves out what was never played', () => {
    const profile = readProfile(GEORGES)!;
    expect(profile).toMatchObject({ id: 'georges', name: 'Georges', title: 'NM', since: 1290415680000, played: 3296897, closed: false, marked: false });
    expect(profile.perfs.map((perf) => perf.key)).toEqual(['rapid', 'blitz', 'puzzle']);
    expect(profile.perfs[1]).toEqual({ key: 'blitz', name: 'Blitz', rating: 1609, games: 2945, progress: -22, provisional: true });
    expect(profile.counts).toEqual({ all: 9265, win: 4440, draw: 340, loss: 4480 });
  });

  it('an answer that is not a player is nobody', () => {
    for (const raw of [null, 'x', {}, { id: 'a' }, { error: 'Not found' }]) expect(readProfile(raw)).toBeNull();
    expect(readProfile({ id: 'a', username: 'A' })).toMatchObject({ perfs: [], closed: false });
    expect(readProfile({ id: 'a', username: 'A', disabled: true, tosViolation: true })).toMatchObject({ closed: true, marked: true });
  });

  it('says dates and sums in words', () => {
    const now = new Date(2026, 11, 31, 18).getTime();
    expect(sinceInWords(new Date(2021, 2, 9).getTime())).toBe('Su Lichess da marzo 2021');
    expect(seenInWords(now - 3_600_000, now)).toBe('visto oggi');
    // Yesterday is a day of the calendar, not twenty-four hours.
    expect(seenInWords(new Date(2026, 11, 30, 23).getTime(), now)).toBe('visto ieri');
    expect(seenInWords(new Date(2026, 11, 28, 9).getTime(), now)).toBe('visto 3 giorni fa');
    expect(seenInWords(new Date(2024, 2, 1).getTime(), now)).toBe('visto a marzo 2024');
    expect(playedInWords(3296897)).toBe('916 ore di gioco');
    expect(playedInWords(2400)).toBe('40 minuti di gioco');
    expect(count(12480)).toBe('12.480');
    expect(countsInWords({ all: 9265, win: 4440, draw: 340, loss: 4480 })).toBe('9.265 partite: 4.440 vinte, 340 patte, 4.480 perse.');
    expect(countsInWords({ all: 0, win: 0, draw: 0, loss: 0 })).toBe('Nessuna partita.');
    expect([progressText(8), progressText(-12), progressText(0)]).toEqual(['+8', '−12', '']);
  });
});

describe('how the rating went', () => {
  const now = Date.UTC(2026, 11, 31);
  const raw = [
    { name: 'Bullet', points: [] },
    { name: 'Blitz', points: [[2026, 10, 1, 1500]] },
    {
      name: 'Rapid',
      points: [
        [2024, 0, 8, 1840],
        [2025, 5, 1, 1760],
        [2026, 2, 14, 1790],
        [2026, 11, 30, 1823],
      ],
    },
    { name: 'Chess960', points: [[2026, 0, 1, 1500]] },
  ];

  it('reads the points of Lichess: the month counts from zero', () => {
    const list = readHistory(raw);
    expect(list.map((history) => history.key)).toEqual(['bullet', 'blitz', 'rapid']);
    expect(list[2]!.points[2]).toEqual({ at: Date.UTC(2026, 2, 14), rating: 1790 });
    expect(readHistory({ error: 'x' })).toEqual([]);
  });

  it('shows the speed asked for when it can be drawn, otherwise the one played most', () => {
    const list = readHistory(raw);
    expect(mainHistory(list, 'rapid')?.key).toBe('rapid');
    // One point of Blitz is no line.
    expect(mainHistory(list, 'blitz')?.key).toBe('rapid');
    expect(mainHistory(list)?.key).toBe('rapid');
    expect(mainHistory(readHistory([{ name: 'Blitz', points: [[2026, 10, 1, 1500]] }]))).toBeNull();
  });

  it('the last twelve months start from the rating there was a year ago', () => {
    const rapid = mainHistory(readHistory(raw), 'rapid')!;
    const points = lastYear(rapid, now);
    expect(points.map((point) => point.rating)).toEqual([1760, 1790, 1823]);
    expect(points[0]!.at).toBe(now - 365 * 86_400_000);
    expect(historyInWords(rapid, now)).toBe('Rapid, ultimi 12 mesi: da 1760 a 1823. Il punto più alto è 1840.');
  });

  it('the line goes from left to right and has the highest rating at the top', () => {
    const points = [
      { at: 0, rating: 1500 },
      { at: 50, rating: 1600 },
      { at: 100, rating: 1550 },
    ];
    expect(chartPath(points, 200, 40)).toBe('M0 40 L100 0 L200 20');
    expect(chartPath(points.slice(0, 1), 200, 40)).toBe('');
    // A rating that never moved is a line, not a division by zero.
    expect(chartPath([{ at: 0, rating: 1500 }, { at: 10, rating: 1500 }], 100, 40)).toBe('M0 40 L100 40');
  });

  it('a player seen long ago shows the last games, and says so', () => {
    const old: History = { key: 'rapid', name: 'Rapid', points: [{ at: Date.UTC(2020, 0, 1), rating: 1500 }, { at: Date.UTC(2020, 1, 1), rating: 1540 }] };
    expect(historyInWords(old, now)).toBe('Rapid, le ultime partite: da 1500 a 1540. Il punto più alto è 1540.');
  });
});

describe('two players', () => {
  it('reads the score by the ids, whatever the case of the names', () => {
    expect(readCross({ users: { neio: 201.5, thibault: 144.5 }, nbGames: 346 }, 'Neio', 'Thibault')).toEqual({ games: 346, mine: 201.5, theirs: 144.5 });
    expect(readCross({ users: { neio: 1 }, nbGames: 1 }, 'neio', 'other')).toBeNull();
  });

  it('says it from my side', () => {
    expect(crossInWords({ games: 0, mine: 0, theirs: 0 })).toBe('Non vi siete mai incontrati.');
    expect(crossInWords({ games: 3, mine: 2, theirs: 1 })).toBe('Tra voi 3 partite: 2 a 1 per te.');
    expect(crossInWords({ games: 2, mine: 0.5, theirs: 1.5 })).toBe('Tra voi 2 partite: 1,5 a 0,5 per l’avversario.');
    expect(crossInWords({ games: 1, mine: 0.5, theirs: 0.5 })).toBe('Tra voi una partita: 0,5 pari.');
  });
});

describe('the sample Lichess answers like the real one', () => {
  const sample = new SampleLichess({ now: () => Date.UTC(2026, 11, 31) });
  const get = (path: string): unknown => sample.answer({ method: 'GET', host: 'lichess', path, query: new URLSearchParams(), body: '' })?.json;
  const opponent = sample.games.all().flatMap((game) => [game.players.white, game.players.black]).find((player) => player.user && player.user.id !== '@me')!.user!;

  it('the sample player has a page, with the ratings of the account', () => {
    const me = readProfile(get('/api/user/Tu'))!;
    expect(me).toMatchObject({ id: 'tu', name: 'Tu' });
    expect(me.perfs.map((perf) => perf.key)).toEqual(['rapid', 'classical', 'puzzle']);
    expect(me.counts!.win + me.counts!.draw + me.counts!.loss).toBe(me.counts!.all);
  });

  it('an opponent of the recorded games has the rating of those games', () => {
    const profile = readProfile(get(`/api/user/${opponent.name}`))!;
    expect(profile.name).toBe(opponent.name);
    expect(profile.perfs.length).toBeGreaterThan(0);
    expect(profile.counts!.win + profile.counts!.draw + profile.counts!.loss).toBe(profile.counts!.all);
  });

  it('my history is the rating I had in the recorded games, one point a day', () => {
    const rapid = mainHistory(readHistory(get('/api/user/tu/rating-history')), 'rapid')!;
    expect(rapid.points.length).toBeGreaterThan(5);
    expect(new Set(rapid.points.map((point) => point.at)).size).toBe(rapid.points.length);
    expect(historyInWords(rapid, Date.UTC(2026, 11, 31))).toMatch(/^Rapid, ultimi 12 mesi: /);
  });

  it('the score between two players counts the recorded games between them', () => {
    const cross = readCross(get(`/api/crosstable/tu/${opponent.name}`), 'tu', opponent.name)!;
    const together = sample.games.all().filter((game) => [game.players.white.user?.id, game.players.black.user?.id].includes(opponent.id)).length;
    expect(cross.games).toBe(together);
    expect(cross.mine + cross.theirs).toBe(cross.games);
    expect(readCross(get('/api/crosstable/tu/nobody-at-all'), 'tu', 'nobody-at-all')).toEqual({ games: 0, mine: 0, theirs: 0 });
  });
});
