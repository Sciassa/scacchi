import { parsePgn } from 'chessops/pgn';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/broadcast.json';
import { positionAt } from '../openings/route';
import { endText, readListed, readTop, startText } from './broadcasts';
import { readPgnStream } from './pgnStream';
import { clockText, columnsFor, evalText, familyName, fullName, merge, oneMoveOn, readGame, readRound, resultOf, scoreOf, swapped, type WallGame } from './round';

const DATA = recorded as unknown as { top: { active: unknown[]; past: { currentPageResults: unknown[] } }; round: { games: { id: string; fen: string; status: string }[] }; pgn: string[] };

describe('the list of broadcasts', () => {
  const top = readTop(DATA.top);

  it('puts each round where its own fields say: live, to come, over', () => {
    expect(top.live.map((r) => r.tourName)).toEqual(['Basel Xmas Festival 2026']);
    expect(top.upcoming).toHaveLength(3);
    expect(top.recent).toHaveLength(DATA.top.past.currentPageResults.length);
    expect(top.live.every((r) => r.ongoing)).toBe(true);
    expect(top.upcoming.every((r) => !r.ongoing && r.finishedAt === undefined)).toBe(true);
    expect(top.recent.every((r) => r.finishedAt !== undefined)).toBe(true);
  });

  it('lists the soonest first and the most recent first', () => {
    const starts = top.upcoming.map((r) => r.startsAt!);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    const ends = top.recent.map((r) => r.finishedAt!);
    expect(ends).toEqual([...ends].sort((a, b) => b - a));
  });

  it('keeps the names, the place and the time control as written', () => {
    const first = readListed(DATA.top.active[0])!;
    expect(first).toMatchObject({ tourId: 'wUgQa6Qd', roundId: 'G1U6CbQm', roundName: 'Round 6', place: 'Istanbul, Türkiye', time: '15 min + 10 sec / move', ongoing: false, afterPrevious: false });
    expect(first.url).toContain('https://lichess.org/broadcast/');
  });

  it('reads nothing from what is not a list, and never the same round twice', () => {
    expect(readTop(null)).toEqual({ live: [], upcoming: [], recent: [] });
    expect(readTop({ active: [{}, { tour: { id: 'a' } }, 7] })).toEqual({ live: [], upcoming: [], recent: [] });
    const twice = readTop({ active: [DATA.top.active[3], DATA.top.active[3]] });
    expect(twice.live).toHaveLength(1);
    const deprecated = readTop({ active: [{ tour: { id: 't', name: 'T' }, round: { id: 'r', name: 'R', finished: true } }] });
    expect(deprecated.recent).toHaveLength(1);
  });

  it('says when a round begins in my own time, by calendar days', () => {
    const at = (iso: string): number => new Date(iso).getTime();
    const now = at('2027-03-27T21:30:00+01:00');
    const rome = 'Europe/Rome';
    expect(startText({ startsAt: at('2027-03-27T22:15:00+01:00'), afterPrevious: false }, now, rome)).toBe('Oggi alle 22:15');
    // The night the clocks go forward: tomorrow is still tomorrow, and the hour is the local one.
    expect(startText({ startsAt: at('2027-03-28T09:00:00+02:00'), afterPrevious: false }, now, rome)).toBe('Domani alle 09:00');
    expect(startText({ startsAt: at('2027-03-28T00:10:00+01:00'), afterPrevious: false }, now, rome)).toBe('Domani alle 00:10');
    expect(startText({ startsAt: at('2027-04-03T15:00:00+02:00'), afterPrevious: false }, now, rome)).toBe('Sab 3 apr alle 15:00');
    expect(startText({ startsAt: at('2027-03-27T20:00:00+01:00'), afterPrevious: false }, now, rome)).toBe('Doveva iniziare oggi alle 20:00');
    expect(startText({ afterPrevious: true }, now, rome)).toBe('Quando finisce il turno prima');
    expect(startText({ afterPrevious: false }, now, rome)).toBe('Orario non indicato');
    // The same moment is another hour elsewhere.
    expect(startText({ startsAt: at('2027-03-27T22:15:00+01:00'), afterPrevious: false }, now, 'Asia/Istanbul')).toBe('Domani alle 00:15');
  });

  it('says when a round ended', () => {
    const at = (iso: string): number => new Date(iso).getTime();
    const now = at('2027-03-27T21:30:00+01:00');
    expect(endText({ finishedAt: at('2027-03-27T18:02:00+01:00') }, now, 'Europe/Rome')).toBe('Finito oggi alle 18:02');
    expect(endText({ finishedAt: at('2027-03-26T23:50:00+01:00') }, now, 'Europe/Rome')).toBe('Finito ieri');
    expect(endText({ finishedAt: at('2027-03-20T12:00:00+01:00') }, now, 'Europe/Rome')).toBe('Finito sab 20 mar');
    expect(endText({}, now)).toBe('Finito');
  });
});

describe('a round', () => {
  const round = readRound(DATA.round)!;

  it('reads every game with its position, players and clocks in seconds', () => {
    expect(round.info).toMatchObject({ roundId: 'RCK2444P', roundName: 'Round 5', finished: true, ongoing: false });
    expect(round.games).toHaveLength(30);
    const first = round.games[0]!;
    expect(first).toMatchObject({ id: 'rDOyTvG7', result: '½-½', lastMove: 'f3h1', fen: '8/3Q3p/2P3k1/5pp1/4p3/6PP/3B4/4K2q w - - 7 43' });
    expect(first.white).toEqual({ name: 'Carlsen, Magnus', title: 'GM', rating: 2792, fed: 'NOR', clock: 79 });
    expect(first.black.clock).toBe(57);
    expect(first.ply).toBe(84);
    expect(first.url).toMatch(/RCK2444P\/rDOyTvG7$/);
  });

  it('is nothing when it is not a round', () => {
    expect(readRound(null)).toBeNull();
    expect(readRound({ round: { id: 'x' } })).toBeNull();
    expect(readRound({ round: {}, games: [] })).toBeNull();
  });

  it('reads a game from its PGN: the same position the round gives, move by move', () => {
    // Every recorded game, replayed from its PGN, ends where Lichess says it ends. (One of the
    // thirty was recorded a move apart: the round was asked a moment before its PGN.)
    const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
    let same = 0;
    for (const [i, text] of DATA.pgn.entries()) {
      const game = readGame(parsePgn(text)[0]!)!;
      const known = DATA.round.games.find((g) => g.id === game.id)!;
      if (key(game.fen) === key(known.fen)) same++;
      else {
        const before = positionAt(game.ucis.slice(0, -1));
        expect(key(before.fen), `game ${i}`).toBe(key(known.fen));
      }
      expect(game.result).toBe(resultOf(known.status));
      expect(game.ply).toBe(game.sans.length);
      expect(game.ucis).toHaveLength(game.sans.length);
    }
    expect(same).toBeGreaterThanOrEqual(29);
  });

  it('takes names, titles, ratings, opening, clocks and Lichess\'s evaluation from the PGN', () => {
    const game = readGame(parsePgn(DATA.pgn[0]!)[0]!)!;
    expect(game.white).toMatchObject({ name: 'Carlsen, Magnus', title: 'GM', rating: 2792 });
    expect(game.black).toMatchObject({ name: 'Suleymanli, Aydin', title: 'GM', rating: 2581 });
    expect(game.opening).toBe('Ruy Lopez: Closed, Martinez Variation');
    expect(game.white.clock).toBeGreaterThan(0);
    expect(game.eval).toBeDefined();
    expect(game.url).toMatch(/^https:\/\/lichess\.org\/broadcast\//);
  });

  it('has no evaluation when the PGN carries none for the last move', () => {
    const bare = '[White "A"]\n[Black "B"]\n[Result "*"]\n[GameURL "https://lichess.org/broadcast/t/r/abcdefgh/ijklmnop"]\n\n1. e4 { [%eval 0.2] [%clk 1:30:00] } 1... e5 { [%clk 1:29:58] } *\n';
    const game = readGame(parsePgn(bare)[0]!)!;
    expect(game.eval).toBeUndefined();
    expect(game).toMatchObject({ id: 'ijklmnop', ply: 2, lastMove: 'e7e5', result: '*' });
    expect(game.white.clock).toBe(5400);
    expect(game.black.clock).toBe(5398);
    const mate = readGame(parsePgn(bare.replace('1... e5 { [%clk 1:29:58] }', '1... e5 { [%eval #-3] }'))[0]!)!;
    expect(mate.eval).toEqual({ mate: -3 });
  });

  it('is no game without an address to tell it from the others', () => {
    expect(readGame(parsePgn('[White "A"]\n\n1. e4 *\n')[0]!)).toBeNull();
  });

  it('keeps what only the round knew when a PGN arrives', () => {
    const known = round.games[0]!;
    const next = readGame(parsePgn(DATA.pgn[0]!)[0]!)!;
    const merged = merge(known, next);
    expect(merged.white.fed).toBe('NOR');
    expect(merged.sans.length).toBe(next.sans.length);
    expect(merge(undefined, next)).toBe(next);
  });

  it('moves a piece only when the game is exactly one move further', () => {
    const at = (ply: number): WallGame => {
      const text = DATA.pgn[0]!;
      const whole = readGame(parsePgn(text)[0]!)!;
      return { ...whole, ply, sans: whole.sans.slice(0, ply), ucis: whole.ucis.slice(0, ply), ...(ply > 0 ? { lastMove: whole.ucis[ply - 1]! } : {}) };
    };
    expect(oneMoveOn(at(10), at(11))).toBe(true);
    expect(oneMoveOn(at(10), at(12))).toBe(false);
    expect(oneMoveOn(at(10), at(10))).toBe(false);
    expect(oneMoveOn(at(11), at(10))).toBe(false);
    expect(oneMoveOn(undefined, at(1))).toBe(false);
    // A move taken back and another played: the same count, not the same game.
    const other = { ...at(11), ucis: [...at(9).ucis, 'a2a3', 'a7a6'] };
    expect(oneMoveOn(at(10), other)).toBe(false);
    // From the round only the position is known: one move more is one move more.
    expect(oneMoveOn({ ...at(10), sans: [], ucis: [] }, at(11))).toBe(true);
  });

  it('writes clocks, names, scores and evaluations', () => {
    expect(clockText(5400)).toBe('1:30:00');
    expect(clockText(725)).toBe('12:05');
    expect(clockText(9)).toBe('0:09');
    expect(clockText(-3)).toBe('0:00');
    expect(familyName('Carlsen, Magnus')).toBe('Carlsen');
    expect(fullName('Carlsen, Magnus')).toBe('Magnus Carlsen');
    expect(fullName('Stockfish')).toBe('Stockfish');
    expect([scoreOf('1-0', 'white'), scoreOf('1-0', 'black'), scoreOf('½-½', 'white'), scoreOf('*', 'black')]).toEqual(['1', '0', '½', '']);
    expect(evalText({ cp: 31 })).toBe('+0,3');
    expect(evalText({ cp: -120 })).toBe('−1,2');
    expect(evalText({ cp: 0 })).toBe('0,0');
    expect(evalText({ mate: 3 })).toBe('matto in 3 per il Bianco');
    expect(evalText({ mate: -1 })).toBe('matto in 1 per il Nero');
  });

  it('swaps the large board with a small one, and nothing else moves', () => {
    expect(swapped(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['c', 'b', 'a', 'd']);
    expect(swapped(['a', 'b', 'c'], 'a', 'a')).toEqual(['a', 'b', 'c']);
    expect(swapped(['a', 'b', 'c'], 'a', 'z')).toEqual(['a', 'b', 'c']);
  });
});

describe('the columns of the wall', () => {
  const room = { width: 920, height: 1005, gap: 8, rowGap: 8, caption: 52, min: 118, max: 400, comfortable: 160 };
  const tall = (count: number, cols: number, side: number): number => Math.ceil(count / cols) * (side + room.caption) + room.rowGap * (Math.ceil(count / cols) - 1);

  it('shows every game at once with the largest boards that allow it', () => {
    // Twenty-nine small boards beside the large one, on a 2560x1080 screen: six by five.
    const all = columnsFor(29, room);
    expect(all).toMatchObject({ cols: 6, fits: true });
    expect(tall(29, all.cols, all.side)).toBeLessThanOrEqual(room.height);
    expect(all.cols * all.side + room.gap * (all.cols - 1)).toBeLessThanOrEqual(room.width);
    // Seven columns would fit too, with smaller boards.
    expect(all.side).toBeGreaterThan((room.width - room.gap * 6) / 7);
  });

  it('gives few games large boards, but never as large as the room', () => {
    expect(columnsFor(3, room)).toMatchObject({ cols: 2, side: 400, fits: true });
    expect(columnsFor(1, room)).toMatchObject({ cols: 1, side: 400, fits: true });
    const seven = columnsFor(7, room);
    expect(seven.cols).toBe(3);
    expect(tall(7, seven.cols, seven.side)).toBeLessThanOrEqual(room.height);
  });

  it('scrolls with comfortable boards when not even the smallest fit', () => {
    const many = columnsFor(120, room);
    expect(many).toMatchObject({ cols: 5, fits: false });
    expect(many.side).toBeGreaterThanOrEqual(room.comfortable);
  });

  it('has an answer for an empty wall and for no room at all', () => {
    expect(columnsFor(0, room).cols).toBe(1);
    expect(columnsFor(12, { ...room, width: 0 }).cols).toBe(1);
  });
});

describe('a stream of PGNs', () => {
  const stream = (chunks: string[]): ReadableStream<Uint8Array> => {
    const encoder = new TextEncoder();
    return new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
  };

  it('hands over each game as soon as it is whole, however the pieces are cut', async () => {
    const text = `${DATA.pgn.slice(0, 4).join('\n\n')}\n\n`;
    for (const size of [text.length, 4096, 997, 61]) {
      const chunks: string[] = [];
      for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
      const ids: string[] = [];
      let beats = 0;
      await readPgnStream(stream(chunks), (game) => ids.push(readGame(game)!.id), () => beats++);
      expect(ids, `pieces of ${size}`).toEqual(DATA.round.games.slice(0, 4).map((g) => g.id));
      // One sign of life for each piece, and one at the end.
      expect(beats).toBe(chunks.length + 1);
    }
  });

  it('gives a game before the next one begins: a move is not kept waiting', async () => {
    const encoder = new TextEncoder();
    const seen: string[] = [];
    let push: (text: string) => void = () => {};
    let end: () => void = () => {};
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        push = (text) => controller.enqueue(encoder.encode(text));
        end = () => controller.close();
      },
    });
    const reading = readPgnStream(body, (game) => seen.push(readGame(game)!.id));
    push(`${DATA.pgn[0]!}\n\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seen).toEqual(['rDOyTvG7']);
    end();
    await reading;
    expect(seen).toHaveLength(1);
  });
});
