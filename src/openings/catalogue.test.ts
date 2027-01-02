import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { describe, expect, it } from 'vitest';

import { buildCatalogue, deepest, find, fold, movesOf, movesText, namedAt, positionKey, repliesFrom, rowText, START_KEY, lineName, variationName, type RawCatalogue } from './catalogue';
import raw from './data/catalogue.json';
import { FAMILIES } from './italian';

const catalogue = buildCatalogue(raw as unknown as RawCatalogue);
const family = (name: string) => catalogue.families.find((entry) => entry.name === name)!;
const names = (query: string, more = {}) => find(catalogue, { query, ...more }).map((hit) => hit.family.name);

/** The key of the position after some moves in English notation. */
function keyAfter(...sans: string[]): number {
  const pos = Chess.default();
  for (const san of sans) pos.play(parseSan(pos, san)!);
  return positionKey(pos);
}

describe('the catalogue', () => {
  it('holds every named opening of Lichess, in its families, each with an Italian name', () => {
    expect(catalogue.openings.length).toBe(3865);
    expect(catalogue.families.length).toBe(149);
    expect(new Set(catalogue.openings.map((opening) => opening.id)).size).toBe(3865);
    expect(catalogue.families.filter((entry) => !FAMILIES[entry.name]).map((entry) => entry.name)).toEqual([]);
    expect(catalogue.counted).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('orders by the games of the masters that stay in a family, and draws no number where Lichess has none', () => {
    const counts = catalogue.families.map((entry) => entry.own ?? -1);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
    // By the count of the root alone the names of a whole first move would come before every opening: here they do not.
    const order = catalogue.families.map((entry) => entry.name);
    expect(order[0]).toBe('Sicilian Defense');
    expect(order.indexOf("King's Pawn Game")).toBeGreaterThan(order.indexOf('Ruy Lopez'));
    expect(order.indexOf("King's Knight Opening")).toBeGreaterThan(order.indexOf('Italian Game'));
    for (const entry of catalogue.families) expect(entry.own ?? 0).toBeLessThanOrEqual(entry.root.masters ?? 0);
    expect(family('Sicilian Defense').masters).toBeGreaterThan(100_000);
    expect(catalogue.openings.some((opening) => opening.masters === null)).toBe(true);
    expect(catalogue.openings.every((opening) => opening.masters === null || opening.masters > 0)).toBe(true);
  });

  it('knows whose choice a family is, and how it begins', () => {
    expect(family('Sicilian Defense').side).toBe('black');
    expect(family('Ruy Lopez').side).toBe('white');
    expect(family('Ruy Lopez').root.sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(family('Sicilian Defense').first).toBe('e4');
    expect(family("Queen's Gambit").first).toBe('d4');
    expect(family('English Opening').first).toBe('c4');
    expect(family('Réti Opening').first).toBe('Nf3');
    expect(family('Bird Opening').first).toBe('other');
  });

  it('finds by name, in Italian or in English, with or without accents', () => {
    expect(names('najdorf')).toEqual(['Sicilian Defense']);
    expect(names('siciliana')).toContain('Sicilian Defense');
    // The family first; then the families that have a «Variante Spagnola» of their own.
    expect(names('spagnola')[0]).toBe('Ruy Lopez');
    expect(names('spagnola')).toContain('Four Knights Game');
    expect(names('ruy lopez')).toEqual(['Ruy Lopez']);
    expect(names('reti')).toContain('Réti Opening');
    expect(names('grunfeld')).toContain('Grünfeld Defense');
    expect(names('variante del dragone')).toContain('Sicilian Defense');
    // A variation said in Italian is still found by the name Lichess gives it, and by its own.
    expect(names('two pawns attack')).toContain('Alekhine Defense');
    expect(names('attacco dei due pedoni')).toContain('Alekhine Defense');
    expect(names('zzzz')).toEqual([]);
    const hit = find(catalogue, { query: 'najdorf' })[0]!;
    expect(hit.narrowed).toBe(true);
    expect(hit.lines.every((line) => /Najdorf/.test(line.name))).toBe(true);
    expect(rowText(hit)).toMatch(/Variante Najdorf/);
  });

  it('finds by ECO code', () => {
    expect(names('B90')).toEqual(['Sicilian Defense']);
    expect(find(catalogue, { query: 'C60' })[0]!.family.name).toBe('Ruy Lopez');
  });

  it('finds by moves, in Italian and in English notation', () => {
    const sicilian = names('1. e4 c5');
    expect(sicilian).toContain('Sicilian Defense');
    expect(names('1.e4 c5')).toEqual(sicilian);
    expect(names('e4 c5')).toEqual(sicilian);
    expect(names('1. e4 e5 2. Cf3 Cc6 3. Ab5')).toEqual(names('1. e4 e5 2. Nf3 Nc6 3. Bb5'));
    expect(names('1. e4 e5 2. Cf3 Cc6 3. Ab5')).toContain('Ruy Lopez');
    expect(names('1. e4 e5 2. Cf3 Cc6 3. Ab5')).not.toContain('Italian Game');
    expect(movesOf('najdorf')).toBeNull();
    expect(movesOf('1. e4 c5 2. Cf3')).toEqual(['e4', 'c5', 'Cf3']);
    expect(movesOf('1.d4 Nf6 2.c4')).toEqual(['d4', 'Nf6', 'c4']);
  });

  it('filters by side, by first move and by gambits', () => {
    expect(find(catalogue, { side: 'white' }).every((hit) => hit.family.side === 'white')).toBe(true);
    expect(find(catalogue, { side: 'white' }).length + find(catalogue, { side: 'black' }).length).toBe(149);
    expect(find(catalogue, { first: 'c4' }).every((hit) => hit.family.root.sans[0] === 'c4')).toBe(true);
    const gambits = find(catalogue, { gambits: true });
    expect(gambits.length).toBeGreaterThan(20);
    expect(gambits.every((hit) => hit.lines.every((line) => /gambit/i.test(line.name)))).toBe(true);
    expect(find(catalogue, { among: new Set(['Ruy Lopez']) }).map((hit) => hit.family.name)).toEqual(['Ruy Lopez']);
  });

  it('a position narrows the list to what passes through it, by any order of moves', () => {
    const open = find(catalogue, { position: keyAfter('e4', 'e5') }).map((hit) => hit.family.name);
    expect(open).toContain('Ruy Lopez');
    expect(open).toContain('Italian Game');
    expect(open).not.toContain('Sicilian Defense');
    expect(open.length).toBeLessThan(60);
    // 1. Nf3 d5 2. d4 and 1. d4 d5 2. Nf3: the same position.
    expect(keyAfter('Nf3', 'd5', 'd4')).toBe(keyAfter('d4', 'd5', 'Nf3'));
    expect(keyAfter('e4')).not.toBe(keyAfter('e3'));
    expect(find(catalogue, { position: START_KEY })).toEqual([]);
  });

  it('names the opening a game has reached, and the moves known from a position', () => {
    const italian = catalogue.openings.find((opening) => opening.name === 'Italian Game')!;
    expect(namedAt(catalogue, italian.keys.at(-1)!)?.family).toBe('Italian Game');
    expect(deepest(catalogue, [...italian.keys, 1, 2])?.family).toBe('Italian Game');
    expect(deepest(catalogue, [1, 2, 3])).toBeNull();
    const replies = repliesFrom(catalogue, keyAfter('e4', 'e5', 'Nf3'));
    const sans = replies.map((reply) => reply.san);
    expect(sans).toContain('Nc6');
    expect(sans).toContain('Nf6');
    expect(replies.find((reply) => reply.san === 'Nf6')!.opening.family).toMatch(/Petrov|Russian/);
    expect(new Set(sans).size).toBe(sans.length);
    expect(repliesFrom(catalogue, START_KEY).map((reply) => reply.san)).toContain('e4');
  });

  it('writes moves and names in Italian', () => {
    expect(movesText(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])).toBe('1. e4 e5 2. Cf3 Cc6 3. Ab5');
    expect(fold('Réti Grünfeld d’Alfiere')).toBe("reti grunfeld d'alfiere");
    const najdorf = catalogue.openings.find((opening) => opening.name === 'Sicilian Defense: Najdorf Variation')!;
    expect(variationName(najdorf)).toBe('Variante Najdorf');
    expect(variationName(family('Sicilian Defense').root)).toBe('Linea principale');
    // Lichess calls more than one line «Sicilian Defense»: in the list each says how far it goes.
    const sicilian = family('Sicilian Defense');
    const plain = sicilian.lines.filter((line) => line.variation === '');
    expect(plain.length).toBeGreaterThan(1);
    const names = plain.map((line) => lineName(line, sicilian.root));
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('Linea principale');
    expect(names).toContain('Linea principale, fino a 2. Cf3');
    expect(lineName(najdorf, sicilian.root)).toBe('Variante Najdorf');
  });
});
