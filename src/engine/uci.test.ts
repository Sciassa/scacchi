import { describe, expect, it } from 'vitest';

import { collector, readBest, readInfo, searchCommands } from './uci';

describe('what the engine says', () => {
  it('reads depth, score and line from an info line', () => {
    expect(readInfo('info depth 16 seldepth 29 multipv 1 score cp 17 nodes 200150 nps 456963 hashfull 34 time 438 pv d2d4 e5d4')).toEqual({
      depth: 16,
      multipv: 1,
      score: { cp: 17 },
      bound: false,
      pv: ['d2d4', 'e5d4'],
    });
    expect(readInfo('info depth 22 multipv 2 score mate -3 pv g8h8 d1h5 h7h6 h5h6')?.score).toEqual({ mate: -3 });
    expect(readInfo('info depth 16 multipv 1 score cp 17 upperbound nodes 1 pv d2d4')?.bound).toBe(true);
  });

  it('ignores what carries no score or no line', () => {
    expect(readInfo('info string NNUE evaluation using nn-61e7af4bb97d.nnue')).toBeNull();
    expect(readInfo('info depth 12 currmove e2e4 currmovenumber 1')).toBeNull();
    expect(readInfo('info depth 0 score mate 0')).toBeNull();
    expect(readInfo('readyok')).toBeNull();
  });

  it('reads the move to play, and none when the game is over', () => {
    expect(readBest('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(readBest('bestmove a7a8q')).toBe('a7a8q');
    expect(readBest('bestmove (none)')).toBeNull();
    expect(readBest('info depth 1')).toBeNull();
  });
});

describe('the answer of a search', () => {
  it('is for White, whoever was to move', () => {
    const white = collector('white', 1000);
    white.take('info depth 10 multipv 1 score cp 40 pv e2e4 e7e5');
    expect(white.take('bestmove e2e4')).toMatchObject({ eval: { cp: 40 }, best: 'e2e4', line: ['e2e4', 'e7e5'], depth: 10, nodes: 1000 });

    const black = collector('black', 1000);
    black.take('info depth 10 multipv 1 score cp 40 pv e7e5 g1f3');
    expect(black.take('bestmove e7e5')?.eval).toEqual({ cp: -40 });

    const mating = collector('black', 1000);
    mating.take('info depth 10 multipv 1 score mate 2 pv d8h4 g2g3 h4g3');
    expect(mating.take('bestmove d8h4')?.eval).toEqual({ mate: -2 });
  });

  it('keeps the last exact score, not a bound the node limit left behind', () => {
    const search = collector('white', 200000);
    expect(search.take('info depth 15 multipv 1 score cp 25 pv d2d4 d7d5')).toBeUndefined();
    search.take('info depth 16 multipv 1 score cp 17 upperbound pv d2d4 e5d4');
    expect(search.take('bestmove d2d4 ponder e5d4')).toMatchObject({ eval: { cp: 25 }, best: 'd2d4', line: ['d2d4', 'd7d5'], depth: 15 });
  });

  it('follows the move the engine would play when the choice changed at the end', () => {
    const search = collector('white', 200000);
    search.take('info depth 15 multipv 1 score cp 25 pv d2d4 d7d5');
    search.take('info depth 16 multipv 1 score cp 31 lowerbound pv e2e4');
    expect(search.take('bestmove e2e4')).toMatchObject({ best: 'e2e4', line: ['e2e4'], eval: { cp: 25 } });
    const other = collector('white', 200000);
    other.take('info depth 15 multipv 1 score cp 25 pv d2d4 d7d5');
    expect(other.take('bestmove c2c4')).toMatchObject({ best: 'c2c4', line: ['c2c4'] });
  });

  it('gives the other choices when more lines were asked for', () => {
    const search = collector('black', 600000);
    search.take('info depth 18 multipv 1 score cp 424 pv c3b5 c6b5');
    search.take('info depth 18 multipv 2 score cp 146 pv g5f6 g7f6');
    search.take('info depth 18 multipv 3 score cp 27 pv c4e2');
    expect(search.take('bestmove c3b5')?.others).toEqual([
      { eval: { cp: -146 }, line: ['g5f6', 'g7f6'] },
      { eval: { cp: -27 }, line: ['c4e2'] },
    ]);
  });

  it('is null where there is nothing to play', () => {
    const search = collector('white', 1000);
    search.take('info depth 0 score mate 0');
    expect(search.take('bestmove (none)')).toBeNull();
  });

  it('asks by nodes, never by time', () => {
    expect(searchCommands('8/8/8/8/8/8/8/K6k w - - 0 1', 200000, 1)).toEqual(['setoption name MultiPV value 1', 'position fen 8/8/8/8/8/8/8/K6k w - - 0 1', 'go nodes 200000']);
  });
});
