import { describe, expect, it } from 'vitest';

import { addGroup, comingLines, dueLines, emptyShelf, mergeShelf, nameProblem, readShelf, removeGroup, renameGroup, setProgress, setStatus, shelfSize, takeRepertoire, toggleMember, toggleStar, withStatus, GROUPS_MAX } from './shelf';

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
