/**
 * The real engine, the real two passes, against games Lichess has analysed:
 * do we find the errors it found, and not many it did not? And how long
 * does a game take? Run with `npm run test:engine`; the numbers it prints
 * are the ones quoted in the documentation.
 */
import { cpus } from 'node:os';

import { describe, expect, it } from 'vitest';

import recorded from '../../src/demo/sample/games.json';
import { againOf, emptyRecord, entriesOf, labelsOf, spotsOf, type Edition, type EngineRecord } from '../../src/engine/record';
import { analyseGame } from '../../src/engine/run';

import { EDITIONS, spawnedEngine } from './spawned';

interface Raw {
  id: string;
  moves: string;
  analysis?: { judgment?: { name: string } }[];
}

const ENGINES = Math.max(1, cpus().length);
/** How many games: the first ones Lichess analysed, always the same. */
const GAMES = 12;

async function analysed(edition: Edition, id: string, sans: readonly string[]): Promise<{ record: EngineRecord; first: number; second: number }> {
  const spots = spotsOf(sans);
  const began = Date.now();
  let firstOver = 0;
  const record = await analyseGame(spots, emptyRecord(id, sans, 0, edition), {
    engines: ENGINES,
    open: () => spawnedEngine(edition),
    may: () => true,
    progress: (current) => {
      if (current.again && !firstOver) firstOver = Date.now();
    },
    save: async () => {},
  });
  return { record, first: firstOver - began, second: Date.now() - firstOver };
}

const serious = (name: string | undefined): boolean => name === 'Mistake' || name === 'Blunder';

describe.each(EDITIONS)('Stockfish %s in two passes, against the analysis of Lichess', (edition) => {
  it(`finds at least 85% of its Mistakes and Blunders, and calls so at most 3% of the other moves (${GAMES} games)`, async () => {
    const games = Object.values(recorded as unknown as Record<string, Raw>)
      .filter((game) => Array.isArray(game.analysis))
      .slice(0, GAMES);
    expect(games.length).toBeGreaterThanOrEqual(10);
    const total = { theirs: 0, found: 0, others: 0, extra: 0, positions: 0, again: 0, first: 0, second: 0 };
    for (const game of games) {
      const sans = game.moves.split(' ');
      const spots = spotsOf(sans);
      const { record, first, second } = await analysed(edition, game.id, sans);
      expect(record.done).toBe(true);
      const ours = entriesOf(record, spots, true);
      let theirs = 0;
      let found = 0;
      let others = 0;
      let extra = 0;
      game.analysis!.forEach((entry, ply) => {
        if (serious(entry.judgment?.name)) {
          theirs++;
          if (serious(ours[ply]?.judgment)) found++;
        } else {
          others++;
          if (serious(ours[ply]?.judgment)) extra++;
        }
      });
      console.log(`[${edition}] ${game.id}: ${sans.length} plies, ${found}/${theirs} found, ${extra} extra, second pass on ${record.again!.length} positions, ${(first / 1000).toFixed(1)} s + ${(second / 1000).toFixed(1)} s`);
      total.theirs += theirs;
      total.found += found;
      total.others += others;
      total.extra += extra;
      total.positions += spots.length;
      total.again += againOf(record, spots).length;
      total.first += first;
      total.second += second;
    }
    const recall = total.found / total.theirs;
    const excess = total.extra / total.others;
    console.log(
      `[${edition}] TOTAL ${games.length} games, ${total.positions} positions, ${ENGINES} engines: found ${total.found}/${total.theirs} (${(100 * recall).toFixed(1)}%), extra ${total.extra}/${total.others} (${(100 * excess).toFixed(2)}%), ` +
        `second pass on ${total.again} positions (${Math.round((100 * total.again) / total.positions)}%), first pass ${(total.first / 1000).toFixed(0)} s (${Math.round(total.first / total.positions)} ms a position), second ${(total.second / 1000).toFixed(0)} s (${Math.round(total.second / total.again)} ms a position)`,
    );
    expect(recall).toBeGreaterThanOrEqual(0.85);
    expect(excess).toBeLessThanOrEqual(0.03);
  });
});

describe.each(EDITIONS)('Stockfish %s: Morphy against the Duke of Brunswick and Count Isouard, Paris 1858', (edition) => {
  const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');

  it('9...b5 is judged, nothing Morphy played from there on is, and the knight and the queen he gives are Geniale', async () => {
    const spots = spotsOf(OPERA);
    const { record, first, second } = await analysed(edition, 'opera', OPERA);
    const entries = entriesOf(record, spots, true);
    const labels = labelsOf(record, spots, (ply) => entries[ply]?.judgment !== undefined);
    // Everything is printed before anything is asked of it: the two editions do not read this game alike.
    console.log(`[${edition}] opera: ${OPERA.length} plies, ${(first / 1000).toFixed(1)} s + ${(second / 1000).toFixed(1)} s; 9...b5 ${entries[17]?.judgment}; ${entries.map((entry, ply) => (entry.judgment ? `${ply + 1}:${OPERA[ply]}=${entry.judgment}` : '')).filter(Boolean).join(' ')}`);
    console.log(`[${edition}] opera, labels: ${Object.entries(labels).filter(([, praise]) => praise.kind !== 'best').map(([ply, praise]) => `${Number(ply) + 1}:${OPERA[Number(ply)]}=${praise.kind}`).join(' ')}; three lines on ${record.wide?.length} positions`);
    // 9...b5: ply 18, index 17. The light edition calls it an Errore, like Lichess does; the complete
    // one sees Black in trouble already after 8...c6 and calls it an Imprecisione.
    if (edition === 'lite') expect(serious(entries[17]?.judgment)).toBe(true);
    else expect(entries[17]?.judgment).toBeDefined();
    // One entry short: 17.Rd8 is mate, and the rules say so, not the engine.
    expect(entries).toHaveLength(OPERA.length - 1);
    expect(spots.at(-1)!.end).toBe('mate');
    // White, from 10.Nxb5 on, is never judged.
    for (let ply = 18; ply < entries.length; ply += 2) expect(entries[ply]!.judgment, `${OPERA[ply]}`).toBeUndefined();
    // 16.Qb8+ leads to a forced mate, and the engine sees it.
    expect(entries[30]).toMatchObject({ mate: 1 });

    // The labels Lichess does not give: the knight and the queen are offered, and both are the best there is.
    expect(record.labelled).toBe(true);
    expect(labels[18]?.kind, '10.Nxb5').toBe('brilliant');
    expect(labels[30]?.kind, '16.Qb8+').toBe('brilliant');
    // Black earns none of them from 9...b5 on.
    for (let ply = 17; ply < OPERA.length; ply += 2) expect(labels[ply]?.kind === 'brilliant' || labels[ply]?.kind === 'great', `${OPERA[ply]}`).toBe(false);
  });
});
