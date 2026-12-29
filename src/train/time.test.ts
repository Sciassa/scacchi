import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame, type StoredGame } from '../review/game';
import { ENOUGH_GAMES, timeReport, timeSentences } from './time';

const GAMES = (recorded as unknown[]).map((raw) => readGame(JSON.parse(JSON.stringify(raw).replaceAll('@me', 'tu')), 'tu')!);
interface Raw { id: string; moves: string; status: string; winner?: string; clocks?: number[]; clock?: { increment: number }; analysis?: { eval?: number; mate?: number; judgment?: { name: string }; best?: string; variation?: string }[]; division?: { middle?: number; end?: number }; players: { white: { user: { id: string } } } }
const RAW = (recorded as unknown as Raw[]);
const percent = (entry: { eval?: number; mate?: number }): number => {
  const cp = entry.mate !== undefined ? Math.sign(entry.mate) * 1000 : Math.max(-1000, Math.min(1000, entry.eval!));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
};

describe('where my time goes', () => {
  const report = timeReport(GAMES);

  it('counts only analysed games with clocks, from twenty up', () => {
    expect(report.games).toBe(GAMES.filter((game) => game.analysis && game.clocks?.length).length);
    expect(report.games).toBeGreaterThanOrEqual(ENOUGH_GAMES);
    const few = timeReport(GAMES.slice(0, 7));
    expect(few).toMatchObject({ games: 7, missing: ENOUGH_GAMES - 7, quick: [], slow: [], lost: [] });
    expect(few.phases.every((phase) => phase.spent === 0 && phase.errors.length === 0)).toBe(true);
    // Games without analysis do not count towards the twenty.
    const bare = GAMES.map((game, i): StoredGame => (i < 20 ? { ...game, analysis: undefined } : game));
    expect(timeReport(bare).games).toBe(GAMES.length - 20);
  });

  it('every error it counts is an Errore or an Errore grave of mine, worked out from the raw data, in the phase Lichess gives', () => {
    // Worked out again from the raw export, without the code under test.
    const expected = { opening: 0, middlegame: 0, endgame: 0 };
    for (const raw of RAW) {
      const white = raw.players.white.user.id === '@me';
      raw.analysis?.forEach((entry, ply) => {
        // An Errore or an Errore grave: 10 points of winning probability given up, with a better move from Lichess.
        const before = ply === 0 ? { eval: 15 } : raw.analysis![ply - 1]!;
        if ((ply % 2 === 0) !== white || !entry.best || !entry.variation || (white ? 1 : -1) * (percent(before) - percent(entry)) < 10) return;
        const phase = raw.division?.end !== undefined && ply >= raw.division.end ? 'endgame' : raw.division?.middle !== undefined && ply >= raw.division.middle ? 'middlegame' : 'opening';
        expected[phase]++;
      });
    }
    expect(Object.fromEntries(report.phases.map((phase) => [phase.phase, phase.errors.length]))).toEqual(expected);
    expect(report.quick.length + report.slow.length).toBeLessThanOrEqual(expected.opening + expected.middlegame + expected.endgame);
    expect(report.quick.length + report.slow.length).toBeGreaterThan(0);
  });

  it('the time of a phase is the sum of the differences of my clocks there', () => {
    let total = 0;
    for (const raw of RAW) {
      if (!raw.clocks) continue;
      const white = raw.players.white.user.id === '@me';
      const sans = raw.moves.split(' ');
      for (let ply = 2; ply < sans.length; ply++) {
        if ((ply % 2 === 0) !== white || raw.clocks[ply] === undefined) continue;
        total += Math.max(0, raw.clocks[ply - 2]! - raw.clocks[ply]! + (raw.clock?.increment ?? 0) * 100);
      }
    }
    expect(report.phases.reduce((sum, phase) => sum + phase.spent, 0)).toBe(total);
  });

  it('counts the games lost, and those lost on time, from status and winner', () => {
    const lost = RAW.filter((raw) => raw.winner !== undefined && (raw.winner === 'white') !== (raw.players.white.user.id === '@me'));
    expect(report.lost.map((ref) => ref.gameId).sort()).toEqual(lost.map((raw) => raw.id).sort());
    expect(report.lostOnTime.map((ref) => ref.gameId).sort()).toEqual(lost.filter((raw) => raw.status === 'outoftime').map((raw) => raw.id).sort());
  });

  it('the sentences only restate the counts', () => {
    const said = timeSentences(report);
    const errors = report.phases.reduce((sum, phase) => sum + phase.errors.length, 0);
    expect(said.phases).toContain(`su ${errors}`);
    const counted = report.quick.length + report.slow.length;
    expect(said.pace).toMatch(new RegExp(`(${Math.max(report.quick.length, report.slow.length)} errori su ${counted}|Metà e metà)`));
    expect(said.flag).toContain(String(report.lost.length));
    // With nothing to count, nothing is claimed.
    const empty = timeSentences({ games: 20, missing: 0, phases: report.phases.map((phase) => ({ ...phase, spent: 0, errors: [] })), quick: [], slow: [], lost: [], lostOnTime: [] });
    expect(empty).toEqual({ phases: 'Lichess non ha i tempi di queste partite.', pace: 'L’analisi non segna errori con un tempo misurabile.', flag: 'In queste partite non hai mai perso.' });
  });
});
