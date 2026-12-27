import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { SampleLichess } from '../demo/lichess';
import recorded from '../demo/sample/games.json';
import { readGame } from '../review/game';
import { askable, bestReply, endingOf, endingsOf, entryFor, FAMOUS, MAX_PIECES, moveSays, readTable, resultOf, resultsFrom, saysOf, turned, type Table } from './endings';

const sample = new SampleLichess();
const ask = (fen: string): Table | null => {
  const answer = sample.answer({ method: 'GET', host: 'tablebase', path: '/standard', query: new URLSearchParams({ fen }), body: '' });
  return answer?.status === 200 || answer?.status === undefined ? readTable(answer?.json) : null;
};
const play = (fen: string, uci: string): string => {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const entry = readTable({ category: 'draw', moves: [{ uci, san: '' }] })!.moves[0]!;
  pos.play(entry.move);
  return makeFen(pos.toSetup());
};

describe('the categories of the tablebase', () => {
  it('a position is for who moves; a move is turned round', () => {
    const table = readTable({ category: 'win', dtm: 5, moves: [{ uci: 'e2d3', san: 'Kd3', category: 'loss', dtm: -4 }, { uci: 'd2d3', san: 'd3', category: 'draw', dtm: null }, { uci: 'e2e1', san: 'Ke1', category: 'win', dtm: 9 }] })!;
    expect(table.result).toBe('win');
    // `loss` after my move is the opponent's loss: my win.
    expect(table.moves.map((move) => [move.san, move.result])).toEqual([['Kd3', 'win'], ['d3', 'draw'], ['Ke1', 'loss']]);
  });

  it('agrees with the next position, for every move of every famous ending', () => {
    let checked = 0;
    for (const ending of FAMOUS) {
      const table = ask(ending.fen)!;
      expect(table, ending.id).not.toBeNull();
      for (const move of table.moves) {
        const next = ask(play(ending.fen, move.uci));
        if (!next) continue;
        // What my move comes to for me is the opposite of what the next position is for who moves there.
        expect(move.result, `${ending.id} ${move.san}`).toBe(turned(next.result));
        checked++;
      }
      // The first move keeps the result of the position: it is the best.
      expect(table.moves[0]!.result).toBe(table.result);
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('names the draws by the fifty-move rule, and what it cannot tell', () => {
    expect(resultOf('cursed-win')).toBe('draw-won');
    expect(resultOf('blessed-loss')).toBe('draw-lost');
    expect(turned('draw-won')).toBe('draw-lost');
    expect(resultOf('syzygy-win')).toBe('win');
    expect(resultOf('maybe-loss')).toBe('loss');
    expect(resultOf('unknown')).toBe('unknown');
    expect(resultOf(undefined)).toBe('unknown');
    expect(readTable({ nothing: true })).toBeNull();
  });

  it('marks the squares a piece can reach, and finds the entry of a move', () => {
    const table = ask(FAMOUS[0]!.fen)!;
    const king = 12; // e2
    const squares = resultsFrom(table, king);
    expect(squares.size).toBe(table.moves.filter((move) => move.move.from === king).length);
    for (const move of table.moves.filter((entry) => entry.move.from === king)) expect(squares.get(move.move.to)).toBe(move.result);
    expect(entryFor(table, table.moves[2]!.move)).toBe(table.moves[2]);
    expect(entryFor(table, { from: 0, to: 1 })).toBeNull();
    // A promotion square carries the best of the four pieces.
    const promo = readTable({ category: 'win', moves: [{ uci: 'e7e8q', san: 'e8=Q', category: 'loss' }, { uci: 'e7e8n', san: 'e8=N', category: 'draw' }] })!;
    expect(resultsFrom(promo, 52).get(60)).toBe('win');
  });

  it('the opponent answers with the first move of the list', () => {
    const table = ask(FAMOUS[0]!.fen)!;
    expect(bestReply(table)).toBe(table.moves[0]);
    expect(bestReply({ ...table, moves: [] })).toBeNull();
  });

  it('says what a position comes to, in words that follow from the answer', () => {
    expect(saysOf({ result: 'win', dtm: 41, checkmate: false, stalemate: false, moves: [] }, 'white')).toBe('Tocca al Bianco, e vince: matto in 21.');
    expect(saysOf({ result: 'loss', dtm: null, checkmate: false, stalemate: false, moves: [] }, 'black')).toBe('Tocca al Nero, e perde.');
    expect(saysOf({ result: 'draw', dtm: null, checkmate: false, stalemate: false, moves: [] }, 'black')).toBe('Tocca al Nero: è patta.');
    expect(saysOf({ result: 'loss', dtm: 0, checkmate: true, stalemate: false, moves: [] }, 'black')).toBe('Scacco matto: vince il Bianco.');
    expect(saysOf({ result: 'draw', dtm: null, checkmate: false, stalemate: true, moves: [] }, 'white')).toBe('Stallo: è patta.');
    expect(saysOf({ result: 'draw-won', dtm: null, checkmate: false, stalemate: false, moves: [] }, 'white')).toContain('cinquanta mosse');
  });
});

describe('what a move did', () => {
  it('compares the result before with the result of the move, and says only that', () => {
    expect(moveSays('win', 'win', 'Rd3')).toBe('Rd3 tiene la vittoria.');
    expect(moveSays('draw', 'draw', 'Tb6')).toBe('Tb6 tiene la patta.');
    expect(moveSays('loss', 'loss', 'Rc8')).toBe('Rc8 non cambia: la posizione resta persa.');
    expect(moveSays('win', 'draw', 'd3')).toBe('Con d3 la vittoria diventa patta.');
    expect(moveSays('win', 'loss', 'Dh1')).toBe('Con Dh1 la vittoria diventa sconfitta.');
    expect(moveSays('draw', 'loss', 'Tb1')).toBe('Con Tb1 la patta diventa sconfitta.');
    expect(moveSays('win', 'draw-won', 'Rd3')).toBe('Con Rd3 la vittoria diventa patta (per la regola delle cinquanta mosse).');
    expect(moveSays('win', 'unknown', 'Rd3')).toContain('non sa dire');
  });
});

describe('the endings of my games', () => {
  const games = (recorded as unknown[]).map((raw) => readGame(JSON.parse(JSON.stringify(raw).replaceAll('@me', 'tu')), 'tu')!);

  it('start at the first position with seven pieces or fewer where I am to move', () => {
    const endings = endingsOf(games);
    expect(endings.length).toBeGreaterThan(0);
    for (const ending of endings) {
      const game = games.find((g) => g.id === ending.gameId)!;
      expect(askable(ending.fen)).toBe(true);
      expect(ending.fen.split(' ')[0]!.replace(/[^a-zA-Z]/g, '').length).toBeLessThanOrEqual(MAX_PIECES);
      expect(ending.fen.split(' ')[1]).toBe(game.me === 'white' ? 'w' : 'b');
      expect(ending.me).toBe(game.me);
      expect(ending.ply).toBeGreaterThan(0);
    }
  });

  it('a game that never gets that small gives none', () => {
    expect(endingOf({ ...games[0]!, sans: games[0]!.sans.slice(0, 20) })).toBeNull();
  });

  it('only small, legal positions can be asked', () => {
    expect(askable('8/8/8/3k4/8/8/3PK3/8 w - - 0 1')).toBe(true);
    expect(askable('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(false);
    expect(askable('nonsense')).toBe(false);
  });
});
