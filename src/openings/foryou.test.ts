import { describe, expect, it } from 'vitest';

import { againstOnes, crossroads, mineSentence, nearOnes, points, tally, weakOnes, type Played } from './foryou';

const SIDE: Record<string, 'white' | 'black'> = { 'Italian Game': 'white', 'Sicilian Defense': 'black', 'French Defense': 'black', "Queen's Gambit": 'white' };
const sideOf = (family: string) => SIDE[family] ?? null;

let serial = 0;
function game(family: string, me: 'white' | 'black', result: 'win' | 'draw' | 'loss', sans: string[] = []): Played {
  const winner = result === 'draw' ? undefined : result === 'win' ? me : me === 'white' ? 'black' : 'white';
  return { id: `g${++serial}`, at: serial, me, winner, family, sans };
}
const many = (n: number, make: () => Played): Played[] => Array.from({ length: n }, make);

describe('Per te', () => {
  it('counts my games by opening, and apart the ones where the choice was mine', () => {
    const games = [game('Italian Game', 'white', 'win'), game('Italian Game', 'white', 'loss'), game('Italian Game', 'black', 'draw'), game('Unknown Thing', 'white', 'win')];
    const mine = tally(games, sideOf);
    expect([...mine.keys()]).toEqual(['Italian Game']);
    const row = mine.get('Italian Game')!;
    expect([row.games, row.wins, row.draws, row.losses]).toEqual([3, 1, 1, 1]);
    expect(row.chosen).toEqual({ games: 2, wins: 1, draws: 0, losses: 1 });
    expect(row.met).toEqual({ games: 1, wins: 0, draws: 1, losses: 0 });
    expect(row.ids[0]).toBe(games[2]!.id);
    expect(points(row)).toBe(50);
  });

  it('with fewer than three games it only says the count', () => {
    expect(mineSentence(undefined)).toBe('Nelle tue partite non c’è ancora.');
    expect(mineSentence({ games: 2, wins: 2, draws: 0, losses: 0 })).toBe('Nelle tue partite c’è 2 volte: troppo poche per dire come ti va.');
    expect(mineSentence({ games: 1, wins: 0, draws: 0, losses: 1 })).toBe('Nelle tue partite c’è 1 volta: troppo poco per dire come ti va.');
    expect(mineSentence({ games: 5, wins: 2, draws: 1, losses: 2 })).toBe('Nelle tue partite c’è 5 volte: 2 vinte, 1 patta, 2 perse.');
  });

  it('rule 1: what I choose often and score worse with, said with its numbers', () => {
    const games = [
      ...many(1, () => game('Italian Game', 'white', 'win')),
      ...many(4, () => game('Italian Game', 'white', 'loss')),
      ...many(6, () => game('Sicilian Defense', 'black', 'win')),
      ...many(2, () => game('Sicilian Defense', 'black', 'loss')),
      // Two games are not enough to say anything, however badly they went.
      ...many(2, () => game("Queen's Gambit", 'white', 'loss')),
    ];
    const picks = weakOnes(tally(games, sideOf));
    expect(picks.map((pick) => pick.family)).toEqual(['Italian Game']);
    expect(picks[0]!.text).toBe('La scegli spesso e rendi meno: 5 partite, 1 vinta, 4 perse, il 20% dei punti. Nelle altre tue 10 partite: il 60%.');
    // The reason is about my games with White: the card opens from there.
    expect(picks[0]!.color).toBe('white');
  });

  it('rule 1 wants five games and ten points of distance: below, nothing is concluded', () => {
    const others = [...many(6, () => game('Sicilian Defense', 'black', 'win')), ...many(4, () => game('Sicilian Defense', 'black', 'loss'))];
    // Four games, all lost: too few.
    expect(weakOnes(tally([...many(4, () => game('Italian Game', 'white', 'loss')), ...others], sideOf))).toEqual([]);
    // Five games at 50% against 60% elsewhere: ten points, said.
    const ten = [...many(2, () => game('Italian Game', 'white', 'win')), ...many(2, () => game('Italian Game', 'white', 'draw')), ...many(1, () => game('Italian Game', 'white', 'loss')), ...many(1, () => game('Italian Game', 'white', 'loss'))];
    expect(points(tally(ten, sideOf).get('Italian Game')!.chosen)).toBe(50);
    expect(weakOnes(tally([...ten, ...others], sideOf)).map((pick) => pick.family)).toEqual(['Italian Game']);
    // Ten games at 55% against 60%: five points are not a difference to speak of.
    const five = [...many(5, () => game('Italian Game', 'white', 'win')), ...many(1, () => game('Italian Game', 'white', 'draw')), ...many(4, () => game('Italian Game', 'white', 'loss'))];
    expect(points(tally(five, sideOf).get('Italian Game')!.chosen)).toBe(55);
    expect(weakOnes(tally([...five, ...others], sideOf))).toEqual([]);
    // And the other games must be five as well, or there is nothing to compare with.
    expect(weakOnes(tally([...many(6, () => game('Italian Game', 'white', 'loss')), ...many(4, () => game('Sicilian Defense', 'black', 'win'))], sideOf))).toEqual([]);
  });

  it('rule 1 says nothing of an opening where I do as well as elsewhere', () => {
    const games = [...many(3, () => game('Italian Game', 'white', 'win')), ...many(3, () => game('Sicilian Defense', 'black', 'win'))];
    expect(weakOnes(tally(games, sideOf))).toEqual([]);
  });

  it('rule 2: what they play against me and I never studied', () => {
    const games = [
      ...many(2, () => game('Sicilian Defense', 'white', 'loss')),
      ...many(1, () => game('Sicilian Defense', 'white', 'win')),
      ...many(4, () => game('French Defense', 'white', 'draw')),
      // Mine by choice: not "against me".
      ...many(5, () => game('Italian Game', 'white', 'win')),
    ];
    const mine = tally(games, sideOf);
    expect(againstOnes(mine, () => false).map((pick) => pick.family)).toEqual(['French Defense', 'Sicilian Defense']);
    expect(againstOnes(mine, () => false)[1]!.text).toBe('Te l’hanno giocata contro in 3 partite: 1 vinta, 2 perse. Non l’hai ancora studiata.');
    expect(againstOnes(mine, (family) => family === 'French Defense').map((pick) => pick.family)).toEqual(['Sicilian Defense']);
    // They are openings of Black that I met with White: the card opens from my side.
    expect(againstOnes(mine, () => false).map((pick) => pick.color)).toEqual(['white', 'white']);
  });

  it('rule 3: popular at my level, from a place I already reach', () => {
    const italian = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];
    const games = [...many(4, () => game('Italian Game', 'white', 'win', italian)), game('Italian Game', 'white', 'win', ['e4', 'e5', 'Nf3', 'Nc6', 'd4'])];
    const mine = tally(games, sideOf);
    const places = crossroads(games, mine, (family) => (family === 'Italian Game' ? { ucis: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], sans: italian, side: 'white' } : null));
    expect(places).toEqual([{ family: 'Italian Game', color: 'white', ucis: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], sans: ['e4', 'e5', 'Nf3', 'Nc6'], games: 5, played: { Bc4: 4, d4: 1 } }]);
    const picks = nearOnes([
      {
        at: places[0]!,
        total: 1000,
        said: '1. e4 e5 2. Cf3 Cc6',
        italian: () => 'Partita Italiana',
        moves: [
          { san: 'Bc4', games: 400, family: 'Italian Game' },
          { san: 'Bb5', games: 310, family: 'Ruy Lopez' },
          { san: 'd4', games: 200, family: 'Scotch Game' },
          { san: 'Nc3', games: 50, family: 'Four Knights Game' },
          { san: 'h3', games: 300, family: null },
        ],
      },
    ]);
    // The Scotch I have played there, the Four Knights is under one game in ten, and a move without a name is not an opening.
    expect(picks.map((pick) => pick.family)).toEqual(['Ruy Lopez']);
    expect(picks[0]!.color).toBe('white');
    expect(picks[0]!.text).toBe('Comincia come la tua Partita Italiana: dopo 1. e4 e5 2. Cf3 Cc6, al tuo livello il 31% gioca 3. Ab5. Tu sei arrivato lì in 5 partite e non l’hai mai giocata.');
  });
});
