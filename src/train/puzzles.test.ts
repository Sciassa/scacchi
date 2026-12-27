import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { NormalMove } from 'chessops/types';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/puzzles.json';
import { checkMove, GREAT_ABOVE, labelFor, readBatch, readPuzzle, type Puzzle } from './puzzles';

const RAW = recorded as unknown as { game: { pgn: string }; puzzle: { id: string; solution: string[]; themes: string[]; initialPly: number } }[];
const PUZZLES = RAW.map((raw) => readPuzzle(raw));
const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

describe('a puzzle of Lichess', () => {
  it('reads every puzzle of the sample', () => {
    expect(PUZZLES.every((puzzle) => puzzle !== null)).toBe(true);
    expect(PUZZLES.length).toBeGreaterThan(90);
  });

  it('after all the moves of the PGN it is the solver to move, and the first move of the solution is the solver’s', () => {
    for (const [i, puzzle] of (PUZZLES as Puzzle[]).entries()) {
      const raw = RAW[i]!;
      const plies = raw.game.pgn.split(' ').length;
      expect(plies).toBe(raw.puzzle.initialPly + 1);
      // The side to move after the PGN: White if an even number of moves were played.
      expect(puzzle.me).toBe(plies % 2 === 0 ? 'white' : 'black');
      const pos = at(puzzle.start);
      expect(pos.turn).toBe(puzzle.me);
      // The lead is the opponent's move, from the position before it.
      const before = at(puzzle.fen);
      expect(before.turn).not.toBe(puzzle.me);
      expect(before.isLegal(puzzle.lead)).toBe(true);
      // The solution alternates: mine, theirs, mine… and I have the last word.
      expect(puzzle.solution.length % 2).toBe(1);
      for (const [n, uci] of puzzle.solution.entries()) {
        expect(pos.turn).toBe(n % 2 === 0 ? puzzle.me : puzzle.me === 'white' ? 'black' : 'white');
        const move = parseUci(uci) as NormalMove;
        expect(pos.isLegal(move)).toBe(true);
        pos.play(move);
      }
    }
  });

  it('a mate theme ends with mate on the board, by the solver', () => {
    let mates = 0;
    for (const puzzle of PUZZLES as Puzzle[]) {
      if (!puzzle.themes.some((theme) => /^mateIn\d$/.test(theme))) continue;
      const pos = at(puzzle.start);
      for (const uci of puzzle.solution) pos.play(parseUci(uci)!);
      expect(pos.isCheckmate()).toBe(true);
      expect(pos.turn).not.toBe(puzzle.me);
      mates++;
    }
    expect(mates).toBeGreaterThan(3);
  });

  it('refuses what does not hold together', () => {
    const raw = RAW[0]!;
    expect(readPuzzle(null)).toBeNull();
    expect(readPuzzle({ ...raw, puzzle: { ...raw.puzzle, initialPly: raw.puzzle.initialPly + 1 } })).toBeNull();
    expect(readPuzzle({ ...raw, puzzle: { ...raw.puzzle, solution: raw.puzzle.solution.slice(0, 2) } })).toBeNull();
    expect(readPuzzle({ ...raw, puzzle: { ...raw.puzzle, solution: ['a1a8'] } })).toBeNull();
    expect(readPuzzle({ ...raw, game: { ...raw.game, pgn: 'e4 e5 Ke3' } })).toBeNull();
  });

  it('reads a batch with the rating of the player', () => {
    const batch = readBatch({ puzzles: [RAW[0], { nonsense: true }, RAW[1]], glicko: { rating: 1540.6, deviation: 78 } });
    expect(batch.puzzles.map((puzzle) => puzzle.id)).toEqual([RAW[0]!.puzzle.id, RAW[1]!.puzzle.id]);
    expect(batch.rating).toBe(1541);
    expect(readBatch({})).toEqual({ puzzles: [], rating: null });
  });
});

describe('the move of a puzzle', () => {
  it('is right when it is the move of the solution, promotions included', () => {
    for (const puzzle of PUZZLES as Puzzle[]) {
      const pos = at(puzzle.start);
      expect(checkMove(pos, parseUci(puzzle.solution[0]!) as NormalMove, puzzle.solution[0]!)).toBe('solution');
    }
    // The piece chosen for a promotion counts.
    const pos = at('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1');
    expect(checkMove(pos, parseUci('e7e8q') as NormalMove, 'e7e8q')).toBe('solution');
    expect(checkMove(pos, parseUci('e7e8n') as NormalMove, 'e7e8q')).toBe('other');
  });

  it('is right also when it is another move that gives mate at once', () => {
    // Two mates in one: Ra8 and Rb8 (the king covers the seventh rank). The solution names one.
    const pos = at('7k/8/6K1/8/8/8/8/RR6 w - - 0 1');
    expect(checkMove(pos, parseUci('a1a8') as NormalMove, 'a1a8')).toBe('solution');
    expect(checkMove(pos, parseUci('b1b8') as NormalMove, 'a1a8')).toBe('mate');
    expect(checkMove(pos, parseUci('g6f6') as NormalMove, 'a1a8')).toBe('other');
  });

  it('any other move is only another move', () => {
    const puzzle = PUZZLES[0] as Puzzle;
    const pos = at(puzzle.start);
    const other = [...pos.allDests()].flatMap(([from, dests]) => [...dests].map((to) => ({ from, to }))).find((move) => {
      const after = pos.clone();
      after.play(move);
      return !after.isCheckmate() && `${move.from}${move.to}` !== `${(parseUci(puzzle.solution[0]!) as NormalMove).from}${(parseUci(puzzle.solution[0]!) as NormalMove).to}`;
    })!;
    expect(checkMove(pos, other, puzzle.solution[0]!)).toBe('other');
  });
});

describe('the labels a puzzle can earn', () => {
  const plain = { themes: ['fork', 'short'], rating: 1500 };
  it('Geniale: solved at the first try, and Lichess marks it as a sacrifice', () => {
    expect(labelFor({ themes: ['sacrifice', 'mateIn2'], rating: 1500 }, { firstTry: true, mate: true, myRating: 1500 })).toBe('brilliant');
    expect(labelFor({ themes: ['sacrifice'], rating: 1500 }, { firstTry: false, mate: false, myRating: 1500 })).toBeNull();
  });
  it('Grande mossa: solved at the first try, at least 200 points above my puzzle rating', () => {
    expect(labelFor({ ...plain, rating: 1500 + GREAT_ABOVE }, { firstTry: true, mate: false, myRating: 1500 })).toBe('great');
    expect(labelFor({ ...plain, rating: 1500 + GREAT_ABOVE - 1 }, { firstTry: true, mate: false, myRating: 1500 })).toBeNull();
    expect(labelFor({ ...plain, rating: 1900 }, { firstTry: false, mate: false, myRating: 1500 })).toBeNull();
    // Without my rating there is nothing to compare with.
    expect(labelFor({ ...plain, rating: 2500 }, { firstTry: true, mate: false, myRating: null })).toBeNull();
  });
  it('Scacco matto: the solution ends with mate, however many tries it took', () => {
    expect(labelFor(plain, { firstTry: false, mate: true, myRating: 1500 })).toBe('mate');
    expect(labelFor(plain, { firstTry: true, mate: true, myRating: 1500 })).toBe('mate');
  });
  it('nothing else earns a label, and La migliore is never one of them', () => {
    expect(labelFor(plain, { firstTry: true, mate: false, myRating: 1500 })).toBeNull();
    for (const firstTry of [true, false]) for (const mate of [true, false]) expect(labelFor({ themes: ['sacrifice'], rating: 9999 }, { firstTry, mate, myRating: 1 })).not.toBe('best');
  });
});
