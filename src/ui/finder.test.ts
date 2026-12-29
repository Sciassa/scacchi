import { describe, expect, it } from 'vitest';

import type { GameSummary } from '../review/game';
import { search } from './commands';
import { foundGames, foundOpenings, foundOpponents, isAccount } from './finder';

const game = (id: string, over: Partial<GameSummary> = {}): GameSummary => ({
  id,
  at: Date.UTC(2026, 11, 1),
  me: 'white',
  result: 'win',
  status: 'mate',
  opponent: 'rivale',
  opening: 'Italian Game',
  eco: 'C50',
  time: '10+0',
  speed: 'rapid',
  rated: true,
  plies: 40,
  analysed: true,
  ...over,
});

const LIST = [
  game('a', { at: Date.UTC(2026, 11, 3), opponent: 'Rivale', result: 'loss' }),
  game('b', { at: Date.UTC(2026, 11, 5), opponent: 'altro_1', opening: 'Sicilian Defense', result: 'draw' }),
  game('c', { at: Date.UTC(2026, 11, 1), opponent: 'rivale' }),
  game('d', { at: Date.UTC(2026, 11, 4), opponent: 'Computer, livello 3', opening: '' }),
  game('e', { at: Date.UTC(2026, 11, 2), opponent: 'Anonimo', opening: 'Sicilian Defense', result: 'none' }),
];

describe('what the search finds in my games', () => {
  it('lists the games newest first, with opponent, result and opening', () => {
    const found = foundGames(LIST);
    expect(found.map((f) => f.ref)).toEqual(['b', 'd', 'a', 'e', 'c']);
    expect(found[0]!.title).toBe('altro_1 · patta · Difesa Siciliana');
    expect(found[1]!.title).toBe('Computer, livello 3 · vinta');
    expect(found[2]!.title).toBe('Rivale · persa · Partita Italiana');
    expect(found[3]!.title).toBe('Anonimo · annullata · Difesa Siciliana');
    expect(found[0]!.group).toBe('Partita · 5 dic 2026');
  });

  it('lists who I played, the most frequent first, and only accounts', () => {
    expect(foundOpponents(LIST)).toEqual([
      { kind: 'opponent', ref: 'Rivale', title: 'Sfida Rivale', group: 'Avversario · 2 partite' },
      { kind: 'opponent', ref: 'altro_1', title: 'Sfida altro_1', group: 'Avversario · 1 partita' },
    ]);
    expect(isAccount('Computer, livello 3')).toBe(false);
    expect(isAccount('Anonimo')).toBe(false);
    expect(isAccount('a')).toBe(false);
    expect(isAccount('Tu-96_x')).toBe(true);
  });

  it('lists the openings in Italian, found by the name of Lichess too, with the most recent game of each', () => {
    expect(foundOpenings(LIST)).toEqual([
      { kind: 'opening', ref: 'b', title: 'Difesa Siciliana', group: 'Apertura · 2 partite', also: 'Sicilian Defense' },
      { kind: 'opening', ref: 'a', title: 'Partita Italiana', group: 'Apertura · 2 partite', also: 'Italian Game' },
    ]);
  });
});

describe('searching', () => {
  const base = [
    { title: 'Vai a Rivedi', group: 'Sezioni' },
    { title: 'Schermo intero', group: 'Finestra' },
  ];
  const shelves = [
    { items: foundOpponents(LIST), max: 3 },
    { items: foundOpenings(LIST), max: 4 },
    { items: foundGames(LIST), max: 2 },
  ];

  it('with nothing typed shows the commands only', () => {
    expect(search(base, shelves, '')).toEqual(base);
    expect(search(base, shelves, '   ')).toEqual(base);
  });

  it('finds a section, an opponent, an opening and games, each kept short', () => {
    expect(search(base, shelves, 'rive').map((f) => f.title)).toEqual(['Vai a Rivedi']);
    expect(search(base, shelves, 'rivale').map((f) => f.title)).toEqual(['Sfida Rivale', 'Rivale · persa · Partita Italiana', 'rivale · vinta · Partita Italiana']);
    expect(search(base, shelves, 'sicil').map((f) => f.title)).toEqual(['Difesa Siciliana', 'altro_1 · patta · Difesa Siciliana', 'Anonimo · annullata · Difesa Siciliana']);
    // Many games match "partita": only the newest two are listed.
    expect(search(base, shelves, 'partita').filter((f) => f.group.startsWith('Partita'))).toHaveLength(2);
  });

  it('finds games by their result and by their day', () => {
    expect(search(base, shelves, 'persa').map((f) => f.title)).toEqual(['Rivale · persa · Partita Italiana']);
    expect(search(base, shelves, '5 dic').map((f) => f.title)).toEqual(['altro_1 · patta · Difesa Siciliana']);
  });
});
