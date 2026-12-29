import { describe, expect, it } from 'vitest';

import { addGroup, comingLines, dueLines, emptyShelf, markStep, mergeShelf, nameProblem, place, readShelf, removeGroup, renameGroup, setProgress, setStatus, settle, shelfSize, takeRepertoire, toggleMember, toggleStar, vacate, withStatus, GROUPS_MAX, type Shelf } from './shelf';

const at = (due: number, tries = 1, learned = false) => ({ level: 1, due, learned, tries });

describe('the shelf of the openings', () => {
  it('stars, and how far I am: the same choice again takes it away', () => {
    let shelf = toggleStar(emptyShelf(), 'Ruy Lopez');
    expect(shelf.stars).toEqual(['Ruy Lopez']);
    expect(toggleStar(shelf, 'Ruy Lopez').stars).toEqual([]);
    shelf = setStatus(shelf, 'Ruy Lopez', 'todo');
    shelf = setStatus(shelf, 'Italian Game', 'doing');
    expect(withStatus(shelf, 'todo')).toEqual(['Ruy Lopez']);
    expect(setStatus(shelf, 'Ruy Lopez', 'known').status['Ruy Lopez']).toBe('known');
    expect(setStatus(shelf, 'Ruy Lopez', 'todo').status['Ruy Lopez']).toBeUndefined();
    expect(setStatus(shelf, 'Italian Game', null).status['Italian Game']).toBeUndefined();
  });

  it('groups of mine: made, renamed, removed; an opening can be in several', () => {
    let shelf = addGroup(emptyShelf(), '  Contro  1. e4 ', 'a');
    expect(shelf.groups[0]).toEqual({ id: 'a', name: 'Contro 1. e4', members: [] });
    expect(nameProblem(shelf, 'contro 1. e4')).toMatch(/già/);
    expect(nameProblem(shelf, '   ')).toMatch(/Scrivi/);
    expect(addGroup(shelf, 'contro 1. e4', 'b').groups.length).toBe(1);
    shelf = addGroup(shelf, 'Per il torneo', 'b');
    shelf = toggleMember(toggleMember(shelf, 'a', 'Sicilian Defense'), 'b', 'Sicilian Defense');
    expect(shelf.groups.map((group) => group.members)).toEqual([['Sicilian Defense'], ['Sicilian Defense']]);
    expect(toggleMember(shelf, 'a', 'Sicilian Defense').groups[0]!.members).toEqual([]);
    expect(renameGroup(shelf, 'a', 'Col Nero').groups[0]!.name).toBe('Col Nero');
    expect(renameGroup(shelf, 'a', 'Per il torneo').groups[0]!.name).toBe('Contro 1. e4');
    expect(removeGroup(shelf, 'a').groups.map((group) => group.id)).toEqual(['b']);
    let many = emptyShelf();
    for (let i = 0; i < GROUPS_MAX + 3; i++) many = addGroup(many, `Gruppo ${i}`, `g${i}`);
    expect(many.groups.length).toBe(GROUPS_MAX);
  });

  it('the lines that come back today: met before, not learned, due', () => {
    let shelf = setProgress(emptyShelf(), 'white', 'e2e4 e7e5', at(10));
    shelf = setProgress(shelf, 'black', 'd2d4 d7d5', at(12));
    shelf = setProgress(shelf, 'white', 'c2c4', at(5, 0));
    shelf = setProgress(shelf, 'white', 'g1f3', at(5, 3, true));
    expect(dueLines(shelf, 9)).toEqual([]);
    expect(dueLines(shelf, 10).map((line) => [line.color, line.id])).toEqual([['white', 'e2e4 e7e5']]);
    expect(dueLines(shelf, 20).map((line) => line.id)).toEqual(['e2e4 e7e5', 'd2d4 d7d5']);
    expect(dueLines(shelf, 20)[0]!.ucis).toEqual(['e2e4', 'e7e5']);
    expect(comingLines(shelf, 12)).toBe(1);
  });

  it('the old repertoire comes in as "In corso", with its calendar, and twice changes nothing', () => {
    const old = { color: 'white' as const, lines: [['e2e4', 'e7e5', 'g1f3'], ['d2d4']], progress: { 'e2e4 e7e5 g1f3': at(30, 4) } };
    const familyOf = (ucis: readonly string[]) => (ucis[0] === 'e2e4' ? "King's Knight Opening" : null);
    let shelf = setStatus(emptyShelf(), 'Ruy Lopez', 'known');
    shelf = takeRepertoire(shelf, old, familyOf);
    expect(shelf.lines).toEqual([
      { color: 'white', ucis: ['e2e4', 'e7e5', 'g1f3'] },
      { color: 'white', ucis: ['d2d4'] },
    ]);
    expect(shelf.status).toEqual({ 'Ruy Lopez': 'known', "King's Knight Opening": 'doing' });
    expect(shelf.progress.white['e2e4 e7e5 g1f3']).toEqual(at(30, 4));
    expect(takeRepertoire(shelf, old, familyOf)).toEqual(shelf);
    // What I said about an opening stays, and a calendar further on is not set back.
    const mine = setProgress(setStatus(emptyShelf(), "King's Knight Opening", 'known'), 'white', 'e2e4 e7e5 g1f3', at(50, 9));
    const kept = takeRepertoire(mine, old, familyOf);
    expect(kept.status["King's Knight Opening"]).toBe('known');
    expect(kept.progress.white['e2e4 e7e5 g1f3']).toEqual(at(50, 9));
  });

  it('reads anything without trusting it', () => {
    expect(readShelf(null)).toEqual(emptyShelf());
    expect(readShelf('x')).toEqual(emptyShelf());
    const read = readShelf({
      stars: ['Ruy Lopez', 'Ruy Lopez', 7, ''],
      status: { 'Ruy Lopez': 'doing', Bad: 'perhaps' },
      groups: [{ id: 'a', name: ' Uno ', members: ['Ruy Lopez', 3] }, { id: 'a', name: 'Doppio' }, { name: 'Senza id' }],
      lines: [{ color: 'white', ucis: ['e2e4'] }, { color: 'green', ucis: ['e2e4'] }, { color: 'black', ucis: ['nonsense'] }],
      progress: { white: { 'e2e4 e7e5': at(3), 'not a line': at(3), d2d4: { level: 'x' } }, black: 7 },
    });
    expect(read).toEqual({
      stars: ['Ruy Lopez'],
      status: { 'Ruy Lopez': 'doing' },
      groups: [{ id: 'a', name: 'Uno', members: ['Ruy Lopez'] }],
      lines: [{ color: 'white', ucis: ['e2e4'] }],
      progress: { white: { 'e2e4 e7e5': at(3) }, black: {} },
      slots: {},
      paths: {},
      settled: false,
    });
    expect(readShelf(JSON.parse(JSON.stringify(read)))).toEqual(read);
  });

  it('a file adds to the shelf and never takes away', () => {
    let mine = setStatus(toggleStar(emptyShelf(), 'Ruy Lopez'), 'Ruy Lopez', 'known');
    mine = toggleMember(addGroup(mine, 'Miei', 'a'), 'a', 'Ruy Lopez');
    mine = setProgress(mine, 'white', 'e2e4', at(9, 5));
    let theirs = setStatus(toggleStar(toggleStar(emptyShelf(), 'Ruy Lopez'), 'Italian Game'), 'Ruy Lopez', 'todo');
    theirs = setStatus(theirs, 'Italian Game', 'doing');
    theirs = toggleMember(addGroup(theirs, 'miei', 'z'), 'z', 'Italian Game');
    theirs = setProgress(setProgress(theirs, 'white', 'e2e4', at(3, 2)), 'black', 'd2d4 d7d5', at(4, 1));
    const { merged, taken } = mergeShelf(mine, theirs);
    expect(merged.stars).toEqual(['Ruy Lopez', 'Italian Game']);
    expect(merged.status).toEqual({ 'Ruy Lopez': 'known', 'Italian Game': 'doing' });
    expect(merged.groups).toEqual([{ id: 'a', name: 'Miei', members: ['Ruy Lopez', 'Italian Game'] }]);
    expect(merged.progress.white.e2e4).toEqual(at(9, 5));
    expect(merged.progress.black['d2d4 d7d5']).toEqual(at(4, 1));
    expect(taken).toBe(4);
    expect(mergeShelf(merged, theirs).taken).toBe(0);
    expect(shelfSize(emptyShelf())).toBe(0);
    expect(shelfSize(merged)).toBeGreaterThan(0);
  });
});

describe('the places and the steps', () => {
  it('a course takes a place, another takes it over, and the steps done stay with the course', () => {
    let shelf = place(emptyShelf(), 'white', 'Italian Game');
    shelf = markStep(markStep(shelf, 'Italian Game', 'moves'), 'Italian Game', 'idea');
    // In the order of the steps, whichever was done first; and done twice changes nothing.
    expect(shelf.paths['Italian Game']).toEqual({ done: ['idea', 'moves'] });
    expect(markStep(shelf, 'Italian Game', 'idea')).toBe(shelf);
    expect(place(shelf, 'white', 'Italian Game')).toBe(shelf);
    shelf = place(shelf, 'white', 'London System');
    expect(shelf.slots).toEqual({ white: 'London System' });
    expect(shelf.paths['Italian Game']).toEqual({ done: ['idea', 'moves'] });
    shelf = vacate(shelf, 'white');
    expect(shelf.slots).toEqual({});
    expect(vacate(shelf, 'white')).toBe(shelf);
    expect(shelfSize(shelf)).toBe(1);
  });

  it('they are read back as written, and what is not a place or a step is left out', () => {
    const shelf = markStep(place(place(emptyShelf(), 'e4', 'Caro-Kann Defense'), 'd4', 'Slav Defense'), 'Slav Defense', 'try');
    expect(readShelf(JSON.parse(JSON.stringify(shelf)))).toEqual(shelf);
    const read = readShelf({ slots: { white: 7, e4: 'Open Game', c4: 'English Opening' }, paths: { A: { done: ['try', 'nothing', 'idea'] }, B: { done: [] }, C: 'x' }, settled: 'yes' });
    expect(read.slots).toEqual({ e4: 'Open Game' });
    expect(read.paths).toEqual({ A: { done: ['idea', 'try'] } });
    expect(read.settled).toBe(false);
  });

  it('a file adds places and steps and never takes any away', () => {
    const mine = markStep(place(emptyShelf(), 'white', 'Italian Game'), 'Italian Game', 'idea');
    let theirs = place(place(emptyShelf(), 'white', 'London System'), 'd4', 'Slav Defense');
    theirs = markStep(markStep(theirs, 'Italian Game', 'moves'), 'Slav Defense', 'idea');
    const { merged, taken } = mergeShelf(mine, theirs);
    expect(merged.slots).toEqual({ white: 'Italian Game', d4: 'Slav Defense' });
    expect(merged.paths).toEqual({ 'Italian Game': { done: ['idea', 'moves'] }, 'Slav Defense': { done: ['idea'] } });
    expect(taken).toBe(3);
    expect(mergeShelf(merged, theirs).taken).toBe(0);
  });
});

describe('who was already studying finds it in its place', () => {
  /** A shelf as the app wrote it before the places existed: read from what is in a browser today. */
  const today = (): Shelf =>
    readShelf({
      stars: ['Sicilian Defense'],
      status: { 'Italian Game': 'doing', 'Ruy Lopez': 'known', 'Caro-Kann Defense': 'doing', 'Slav Defense': 'todo', 'English Opening': 'doing' },
      groups: [{ id: 'a', name: 'Per il torneo', members: ['Italian Game'] }],
      lines: [{ color: 'white', ucis: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'] }],
      progress: { white: { 'e2e4 e7e5 g1f3 b8c6 f1c4': at(20_000, 4) }, black: { 'e2e4 c7c6': at(20_001, 1) } },
    });
  const studied = [
    { name: 'Italian Game', slot: 'white', tries: 4 },
    { name: 'Ruy Lopez', slot: 'white', tries: 0 },
    { name: 'Caro-Kann Defense', slot: 'e4', tries: 1 },
    { name: 'Sicilian Defense', slot: 'e4', tries: 0 },
    { name: 'Slav Defense', slot: 'd4', tries: 0 },
    { name: 'English Opening', slot: 'white', tries: 0 },
  ] as const;

  it('a shelf of today has no places, no steps, and has not been settled', () => {
    expect(today().slots).toEqual({});
    expect(today().paths).toEqual({});
    expect(today().settled).toBe(false);
  });

  it('each gets the steps it deserves: all of them for «Le so», idea and moves for a line played', () => {
    const shelf = settle(today(), studied);
    expect(shelf.paths['Ruy Lopez']).toEqual({ done: ['idea', 'moves', 'replies', 'trap', 'try'] });
    expect(shelf.paths['Italian Game']).toEqual({ done: ['idea', 'moves'] });
    expect(shelf.paths['Caro-Kann Defense']).toEqual({ done: ['idea', 'moves'] });
    // Only marked «In corso», never played: it starts from the first step. A star or «Da studiare» is not studying.
    expect(shelf.paths['English Opening']).toBeUndefined();
    expect(shelf.paths['Sicilian Defense']).toBeUndefined();
    expect(shelf.paths['Slav Defense']).toBeUndefined();
  });

  it('in each place goes the one I am furthest with; a place nobody earned stays empty', () => {
    const shelf = settle(today(), studied);
    expect(shelf.slots).toEqual({ white: 'Ruy Lopez', e4: 'Caro-Kann Defense' });
    // Between two equally far, the one played more.
    const two = settle(readShelf({}), [
      { name: 'A', slot: 'd4', tries: 2 },
      { name: 'B', slot: 'd4', tries: 5 },
    ]);
    expect(two.slots).toEqual({ d4: 'B' });
  });

  it('nothing is taken away: stars, statuses, groups, lines and calendar are the ones of before', () => {
    const before = today();
    const shelf = settle(before, studied);
    for (const key of ['stars', 'status', 'groups', 'lines', 'progress'] as const) expect(shelf[key]).toEqual(before[key]);
  });

  it('it happens once: a place I emptied afterwards is not filled again, and one I chose is not taken', () => {
    const settled = settle(today(), studied);
    expect(settled.settled).toBe(true);
    const emptied = vacate(settled, 'white');
    expect(settle(emptied, studied)).toBe(emptied);
    const chosen = settle(place(today(), 'white', 'London System'), studied);
    expect(chosen.slots.white).toBe('London System');
    expect(readShelf(JSON.parse(JSON.stringify(settled))).settled).toBe(true);
  });
});
