import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { DEMO_GAME } from './game';
import { replay } from '../board/replay';

describe('demo game', () => {
  it('is legal from the first move to checkmate', () => {
    const steps = replay(DEMO_GAME.moves);
    expect(steps).toHaveLength(33);
    expect(Chess.fromSetup(parseFen(steps.at(-1)!.fen).unwrap()).unwrap().isCheckmate()).toBe(true);
  });
});
