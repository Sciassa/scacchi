/**
 * The positive labels on twenty ordinary games of the sample: Geniale has
 * to be rare. Every Geniale and every Grande mossa is printed with its
 * position and the numbers that earned it, to be judged by eye.
 */
import { cpus } from 'node:os';

import { describe, expect, it } from 'vitest';

import recorded from '../../src/demo/sample/games.json';
import { chances, offered } from '../../src/engine/labels';
import { emptyRecord, entriesOf, labelsOf, spotsOf } from '../../src/engine/record';
import { analyseGame } from '../../src/engine/run';

import { EDITIONS, spawnedEngine } from './spawned';

interface Raw {
  id: string;
  moves: string;
  players: { white: { user?: { id: string } }; black: { user?: { id: string } } };
  analysis?: { judgment?: { name: string } }[];
}

const GAMES = 20;
const ENGINES = Math.max(1, cpus().length);

describe.each(EDITIONS)('Stockfish %s: the positive labels on ordinary games', (edition) => {
  it(`Geniale is rare (${GAMES} games)`, async () => {
    const games = Object.values(recorded as unknown as Record<string, Raw>).slice(0, GAMES);
    expect(games).toHaveLength(GAMES);
    // The player of the sample is the one who is in every game.
    const count: Record<string, number> = {};
    for (const game of games) for (const side of ['white', 'black'] as const) count[game.players[side].user?.id ?? ''] = (count[game.players[side].user?.id ?? ''] ?? 0) + 1;
    const me = Object.entries(count).sort((a, b) => b[1] - a[1])[0]![0];

    const total = { moves: 0, brilliant: 0, great: 0, best: 0, wide: 0, positions: 0, ms: 0 };
    for (const game of games) {
      const sans = game.moves.split(' ');
      const spots = spotsOf(sans);
      const side = game.players.white.user?.id === me ? 'white' : 'black';
      const lichess = Array.isArray(game.analysis);
      let passes = 0;
      const record = await analyseGame(spots, emptyRecord(game.id, sans, 0, edition), { engines: ENGINES, open: () => spawnedEngine(edition), may: () => true, progress: (current) => void (current.done && !passes && (passes = Date.now())), save: async () => {} }, { judge: !lichess, side });
      expect(record.labelled).toBe(true);
      total.ms += Date.now() - passes;
      const ours = entriesOf(record, spots, true);
      const judged = (ply: number): boolean => (lichess ? game.analysis![ply]?.judgment !== undefined : ours[ply]?.judgment !== undefined);
      const labels = labelsOf(record, spots, judged);
      total.moves += sans.length;
      total.wide += record.wide!.length;
      total.positions += spots.length;
      for (const [at, praise] of Object.entries(labels)) {
        const ply = Number(at);
        total[praise.kind]++;
        if (praise.kind === 'best') continue;
        const spot = spots[ply]!;
        const before = record.third?.[ply] ?? record.second[ply] ?? record.first[ply]!;
        const after = (record.second[ply + 1] ?? record.first[ply + 1])?.eval;
        const number = `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'}`;
        console.log(
          `[${edition}] ${praise.kind.toUpperCase()} ${game.id} ${number}${sans[ply]} (${spot.turn === side ? 'mine' : 'theirs'}, ${lichess ? 'Lichess' : 'Stockfish'} game) | ${spot.fen} | ` +
            `offers ${offered(spot.fen, spot.played!)} | first ${chances(before.eval, spot.turn).toFixed(1)}%${praise.first ? '' : ' (not the first choice)'}, second ${praise.second ?? '-'} ${before.others?.[0] ? chances(before.others[0].eval, spot.turn).toFixed(1) : '-'}%, after ${after ? chances(after, spot.turn).toFixed(1) : '-'}%`,
        );
      }
    }
    console.log(`[${edition}] TOTAL ${GAMES} games, ${total.moves} moves: ${total.brilliant} Geniale, ${total.great} Grande mossa, ${total.best} La migliore; three lines on ${total.wide} of ${total.positions} positions (${Math.round((100 * total.wide) / total.positions)}%), ${(total.ms / 1000).toFixed(0)} s for the labels with ${ENGINES} engines`);
    // Rare: fewer than one every two games.
    expect(total.brilliant).toBeLessThan(GAMES / 2);
  });
});
