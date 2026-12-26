import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { KINDS } from '../board/kinds';
import { DEMO_GAME } from './game';
import { DEMO_OPENING_IDEAS, DEMO_OPENING_NAMES, DEMO_OPENING_TREE } from './openings';
import { DEMO_PUZZLES } from './puzzles';
import { replay } from './replay';

const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

describe('demo game', () => {
  const steps = replay(DEMO_GAME.moves.map((m) => m.san));

  it('is legal from the first move to checkmate', () => {
    expect(steps).toHaveLength(33);
    expect(at(steps.at(-1)!.fen).isCheckmate()).toBe(true);
  });

  it('has a known kind and a comment for every move', () => {
    for (const m of DEMO_GAME.moves) {
      expect(KINDS[m.kind]).toBeDefined();
      expect(m.comment.length).toBeGreaterThan(10);
    }
    expect(DEMO_GAME.moves.at(-1)!.kind).toBe('mate');
  });

  it('has one evaluation per position, each with a legal best line', () => {
    expect(DEMO_GAME.evals).toHaveLength(steps.length + 1);
    DEMO_GAME.evals.forEach((ev, n) => {
      if (!ev) return expect(n).toBe(steps.length);
      const fen = n === 0 ? steps[0]!.fenBefore : steps[n - 1]!.fen;
      expect(() => replay(ev.line.split(' '), fen)).not.toThrow();
    });
  });
});

describe('demo puzzles', () => {
  it('have solutions that are legal and end in checkmate', () => {
    for (const p of DEMO_PUZZLES) {
      const line = replay(p.solution, p.fen);
      expect(at(line.at(-1)!.fen).isCheckmate(), p.theme).toBe(true);
      expect(p.solution.length % 2, p.theme).toBe(1);
    }
  });
});

describe('demo openings', () => {
  it('lists only legal moves, reached by legal moves', () => {
    for (const [key, rows] of Object.entries(DEMO_OPENING_TREE)) {
      const path = key === '' ? [] : key.split(' ');
      for (const row of rows) {
        expect(() => replay([...path, row.san]), `${key} ${row.san}`).not.toThrow();
        expect(row.white + row.draws + row.black).toBeGreaterThan(0);
      }
    }
  });

  it('names and explains positions that can be replayed', () => {
    for (const key of [...Object.keys(DEMO_OPENING_NAMES), ...Object.keys(DEMO_OPENING_IDEAS)]) {
      expect(() => replay(key === '' ? [] : key.split(' ')), key).not.toThrow();
    }
  });
});
