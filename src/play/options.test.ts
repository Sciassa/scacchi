import { describe, expect, it } from 'vitest';

import {
  choicesFor,
  type Choices,
  controlById,
  controlOf,
  DEFAULT_CHOICES,
  DEFAULT_FAVOURITES,
  inQuickPool,
  MAX_FAVOURITES,
  NEAREST_RAPID,
  opponentFor,
  inWords,
  MODES,
  parseControl,
  PROPOSED,
  refusal,
  sanitizeChoices,
  sanitizeFavourites,
  speedOf,
  SPEEDS,
  toggleFavourite,
} from './options';

describe('how Lichess sorts a clock', () => {
  it('initial seconds plus forty increments, at each border', () => {
    // Bullet under 180.
    expect(speedOf(2, 1)).toBe('Bullet'); // 160
    expect(speedOf(2, 0)).toBe('Bullet');
    expect(speedOf(0, 4)).toBe('Bullet'); // 160
    expect(speedOf(1, 2)).toBe('Bullet'); // 140
    // Blitz from 180 to 479.
    expect(speedOf(3, 0)).toBe('Blitz'); // 180
    expect(speedOf(0, 5)).toBe('Blitz'); // 200
    expect(speedOf(5, 3)).toBe('Blitz'); // 420
    expect(speedOf(7, 1)).toBe('Blitz'); // 460
    // Rapid from 480 to 1499.
    expect(speedOf(8, 0)).toBe('Rapid'); // 480
    expect(speedOf(7, 2)).toBe('Rapid'); // 500
    expect(speedOf(5, 5)).toBe('Rapid'); // 500
    expect(speedOf(0, 12)).toBe('Rapid'); // 480
    expect(speedOf(15, 10)).toBe('Rapid'); // 1300
    expect(speedOf(24, 1)).toBe('Rapid'); // 1480
    // Classical from 1500.
    expect(speedOf(25, 0)).toBe('Classical'); // 1500
    expect(speedOf(30, 0)).toBe('Classical');
    expect(speedOf(30, 20)).toBe('Classical');
    expect(speedOf(180, 180)).toBe('Classical');
  });

  it('every proposed clock is in the category that offers it', () => {
    for (const speed of SPEEDS) {
      for (const control of [...PROPOSED[speed].main, ...PROPOSED[speed].faster]) expect(`${control.id} ${control.speed}`).toBe(`${control.id} ${speed}`);
    }
    expect(PROPOSED.Blitz.main.map((c) => c.id)).toEqual(['3+0', '3+2', '5+0', '5+3']);
    expect(PROPOSED.Rapid.main.map((c) => c.id)).toEqual(['10+0', '10+5', '15+10']);
    expect(PROPOSED.Rapid.faster.map((c) => c.id)).toEqual(['8+0', '7+2', '5+5']);
    expect(PROPOSED.Classical.main.map((c) => c.id)).toEqual(['30+0', '30+20']);
  });
});

describe('a clock by its name', () => {
  it('reads whole minutes and seconds within what Lichess takes', () => {
    expect(parseControl('10+0')).toEqual({ id: '10+0', label: '10+0', speed: 'Rapid', minutes: 10, increment: 0 });
    expect(parseControl('0+12')?.speed).toBe('Rapid');
    expect(parseControl('180+180')?.speed).toBe('Classical');
    expect(parseControl('2+1')?.speed).toBe('Bullet');
  });

  it('refuses anything else', () => {
    for (const id of ['0+0', '181+0', '10+181', '10', '10+', '+5', '½+0', '1.5+0', '010+0', '10+05', ' 10+0', '10+0 ', '-1+0', '', null, undefined, 10, {}]) expect(parseControl(id)).toBeNull();
  });

  it('a name that is not a clock falls back on 10+0', () => {
    expect(controlById('nonsense').id).toBe('10+0');
    expect(controlById('7+2').id).toBe('7+2');
  });

  it('a game Lichess tells about keeps the speed Lichess gave it', () => {
    expect(controlOf(600_000, 0, 'rapid')).toMatchObject({ id: '10+0', speed: 'Rapid' });
    expect(controlOf(30_000, 0, 'ultraBullet')).toMatchObject({ id: '½+0', label: '½+0', speed: 'UltraBullet' });
    // Without it, the speed is counted here.
    expect(controlOf(180_000, 2000).speed).toBe('Blitz');
  });
});

describe('a clock and a mode in words', () => {
  it('says what the two numbers mean', () => {
    expect(inWords(controlById('10+0'))).toBe('10 minuti a testa per tutta la partita.');
    expect(inWords(controlById('15+10'))).toBe('15 minuti a testa, più 10 secondi a ogni mossa.');
    expect(inWords(controlById('1+1'))).toBe('1 minuto a testa, più 1 secondo a ogni mossa.');
    expect(inWords(controlById('0+30'))).toBe('Nessun minuto di partenza: 30 secondi in più a ogni mossa.');
  });

  it('every mode shown says what it is, with the limits by which Lichess sorts a clock', () => {
    expect(Object.keys(MODES)).toEqual([...SPEEDS]);
    // Blitz ends where Rapid begins, at 8 minutes; Rapid ends at 25.
    expect(speedOf(7, 59 / 40)).toBe('Blitz');
    expect(speedOf(8, 0)).toBe('Rapid');
    expect(speedOf(25, 0)).toBe('Classical');
    expect(MODES.Blitz.about).toContain('meno di 8 minuti');
    expect(MODES.Rapid.about).toContain('tra 8 e 25 minuti');
    expect(MODES.Classical.about).toContain('25 minuti');
    // What the Blitz line promises is what `refusal` does.
    expect(refusal(controlById('5+3'), 'random')).not.toBeNull();
    expect(refusal(controlById('5+3'), 'friend')).toBeNull();
    expect(refusal(controlById('5+3'), 'computer')).toBeNull();
  });
});

describe('what can be played from an app that is not Lichess', () => {
  const rapid = parseControl('10+0')!;
  const fast = parseControl('5+5')!;
  const classical = parseControl('30+20')!;
  const blitz = parseControl('3+0')!;
  const bullet = parseControl('1+0')!;

  it('a stranger only at Rapid and Classical', () => {
    expect(refusal(rapid, 'random')).toBeNull();
    expect(refusal(fast, 'random')).toBeNull();
    expect(refusal(classical, 'random')).toBeNull();
    expect(refusal(blitz, 'random')).toBe('Lichess non lo permette dalle altre app.');
    expect(refusal(parseControl('7+1')!, 'random')).not.toBeNull();
    expect(refusal(parseControl('8+0')!, 'random')).toBeNull();
  });

  it('a friend and the computer from Blitz', () => {
    for (const opponent of ['friend', 'computer'] as const) {
      expect(refusal(blitz, opponent)).toBeNull();
      expect(refusal(rapid, opponent)).toBeNull();
      expect(refusal(classical, opponent)).toBeNull();
    }
  });

  it('Bullet never, against anybody', () => {
    for (const opponent of ['random', 'friend', 'computer'] as const) expect(refusal(bullet, opponent)).toMatch(/Bullet/);
    for (const opponent of ['random', 'friend', 'computer'] as const) expect(refusal(parseControl('2+1')!, opponent)).toMatch(/Bullet/);
  });

  it('a challenge takes 60 seconds a move at most, a seek 180', () => {
    const long = parseControl('10+90')!;
    expect(refusal(long, 'random')).toBeNull();
    expect(refusal(long, 'friend')).toMatch(/60 secondi/);
    expect(refusal(long, 'computer')).toMatch(/60 secondi/);
    expect(refusal(parseControl('10+60')!, 'friend')).toBeNull();
  });

  it('the nearest clock for who wanted a Blitz against a stranger is one a stranger can be met with', () => {
    const near = parseControl(NEAREST_RAPID)!;
    expect(near.speed).toBe('Rapid');
    expect(refusal(near, 'random')).toBeNull();
    expect(PROPOSED.Rapid.faster.map((c) => c.id)).toContain(NEAREST_RAPID);
  });

  it('with a Blitz the choice moves to the friend or the computer, the last used, and comes back with a Rapid', () => {
    expect(opponentFor(blitz, 'random', 'computer')).toBe('computer');
    expect(opponentFor(blitz, 'random', 'friend')).toBe('friend');
    expect(opponentFor(rapid, 'random', 'friend')).toBe('random');
    expect(opponentFor(classical, 'random', 'computer')).toBe('random');
    // A choice that is allowed stays what it is.
    expect(opponentFor(blitz, 'friend', 'computer')).toBe('friend');
    expect(opponentFor(blitz, 'computer', 'friend')).toBe('computer');
    // Bullet: nothing can be played, and the choice is not moved about.
    expect(opponentFor(bullet, 'random', 'computer')).toBe('random');
  });

  it('only the clocks of the quick pairing of Lichess find an opponent in seconds', () => {
    expect(['10+0', '10+5', '15+10', '30+0', '30+20'].every((id) => inQuickPool(parseControl(id)!))).toBe(true);
    expect(['8+0', '7+2', '5+5', '20+10', '45+15'].some((id) => inQuickPool(parseControl(id)!))).toBe(false);
  });
});

describe('favourites', () => {
  it('at the first visit there is 10+0', () => {
    expect(DEFAULT_FAVOURITES).toEqual(['10+0']);
    expect(sanitizeFavourites(undefined)).toEqual(['10+0']);
    expect(sanitizeFavourites('10+0')).toEqual(['10+0']);
  });

  it('an empty list is a choice, and stays empty', () => {
    expect(sanitizeFavourites([])).toEqual([]);
  });

  it('keeps valid clocks, each once, four at most', () => {
    expect(sanitizeFavourites(['10+0', '10+0', 'x', '3+2', 7, '0+0', '15+10', '30+0', '5+5'])).toEqual(['10+0', '3+2', '15+10', '30+0']);
    expect(MAX_FAVOURITES).toBe(4);
  });

  it('a star adds at the end and takes away, and a fifth does not fit', () => {
    expect(toggleFavourite(['10+0'], '15+10')).toEqual(['10+0', '15+10']);
    expect(toggleFavourite(['10+0', '15+10'], '10+0')).toEqual(['15+10']);
    expect(toggleFavourite(['10+0'], '10+0')).toEqual([]);
    const four = ['10+0', '15+10', '3+2', '30+0'];
    expect(toggleFavourite(four, '5+5')).toEqual(four);
    expect(toggleFavourite(four, '3+2')).toEqual(['10+0', '15+10', '30+0']);
    expect(toggleFavourite([], 'nonsense')).toEqual([]);
  });
});

describe('the choices found in storage', () => {
  it('the choice of today is not lost: every clock of before is still a clock', () => {
    for (const control of ['10+0', '10+5', '15+10', '30+0', '30+20']) {
      expect(sanitizeChoices({ control, opponent: 'random', rated: true, level: 1, friend: '' }).control).toBe(control);
    }
  });

  it('a clock of my own is kept; a broken one becomes 10+0', () => {
    expect(sanitizeChoices({ control: '7+2' }).control).toBe('7+2');
    expect(sanitizeChoices({ control: '0+0' }).control).toBe('10+0');
    expect(sanitizeChoices({ control: 12 }).control).toBe('10+0');
    expect(sanitizeChoices(null).control).toBe('10+0');
  });

  it('who is played when a stranger cannot be: the last one used, the computer at first', () => {
    expect(sanitizeChoices({}).other).toBe('computer');
    expect(sanitizeChoices({ other: 'friend' }).other).toBe('friend');
    expect(sanitizeChoices({ opponent: 'friend' }).other).toBe('friend');
    expect(sanitizeChoices({ other: 'random' }).other).toBe('computer');
  });
});

describe('the choices of two accounts in one browser', () => {
  const saved: Choices = { ...DEFAULT_CHOICES, control: '15+10', opponent: 'friend', other: 'friend', friend: 'amica', owner: 'anna' };
  it('keeps everything for the account that made them', () => {
    expect(choicesFor(saved, 'anna')).toEqual(saved);
  });
  it('forgets the friend, and only the friend, for another account', () => {
    expect(choicesFor(saved, 'bruno')).toEqual({ ...saved, friend: '', opponent: DEFAULT_CHOICES.opponent, owner: 'bruno' });
  });
  it('choices saved before the owner was written are of whoever logs in first', () => {
    expect(choicesFor({ ...saved, owner: '' }, 'bruno')).toEqual({ ...saved, owner: 'bruno' });
  });
  it('reads the owner from storage, and drops one that cannot be an id', () => {
    expect(sanitizeChoices({ friend: 'amica', owner: 'anna' }).owner).toBe('anna');
    expect(sanitizeChoices({ owner: 7 }).owner).toBe('');
    expect(sanitizeChoices({ owner: 'x'.repeat(41) }).owner).toBe('');
  });
});
