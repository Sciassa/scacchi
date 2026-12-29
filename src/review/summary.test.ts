/**
 * The summary of a game is read back against the data: every count is made
 * again here from the raw analysis, for all the games of the sample, and
 * the games that are hard to sum up (short, without errors, drawn, lost on
 * time, resigned while ahead) each have their sentence.
 */
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame, type Entry, type StoredGame } from './game';
import { judgmentAt, moments } from './reading';
import { converted, decisive, errorLine, exerciseOf, headlineOf, MAX_BAD, MAX_GOOD, missedChance, phasesOf, summaryOf } from './summary';

interface RawEntry { eval?: number; mate?: number; best?: string }
const RAW = (recorded as unknown as Record<string, unknown>[]).map((game) => JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as { id: string; analysis: RawEntry[]; moves: string; division: { middle?: number; end?: number }; opening?: { ply: number } });
const GAMES = RAW.map((raw) => readGame(raw, 'tu')!);
const game = (id: string): StoredGame => GAMES.find((found) => found.id === id)!;

const percent = (entry: RawEntry): number => {
  const cp = entry.mate !== undefined ? Math.sign(entry.mate) * 1000 : Math.max(-1000, Math.min(1000, entry.eval!));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
};
/** The points a move gave up, from the raw analysis; null without both values. */
const lostIn = (raw: (typeof RAW)[number], ply: number): number | null => {
  const before = ply === 0 ? { eval: 15 } : raw.analysis[ply - 1];
  const after = raw.analysis[ply];
  if (!before || !after) return null;
  return ply % 2 === 0 ? percent(before) - percent(after) : percent(after) - percent(before);
};

/** A game cut after `plies` moves, as if it had ended there. */
const cut = (from: StoredGame, plies: number, over: Partial<StoredGame>): StoredGame => ({ ...from, sans: from.sans.slice(0, plies), analysis: from.analysis!.slice(0, plies), ...over });
/** A game with the values given, in centipawns for White, one per move. */
const valued = (from: StoredGame, cps: readonly number[], over: Partial<StoredGame> = {}): StoredGame => ({ ...from, sans: from.sans.slice(0, cps.length), analysis: cps.map((cp): Entry => ({ cp })), division: { middle: cps.length, end: cps.length }, labels: {}, ...over });

describe('the summary of a game', () => {
  it('for demo0002 says what its player drew, with the numbers of the data', () => {
    const summary = summaryOf(game('demo0002'));
    expect(summary.headline).toBe('La partita ti è sfuggita due volte: alla mossa 27 e alla 32 eri in netto vantaggio.');
    const [opening, middle, end] = summary.phases;
    expect(opening).toMatchObject({ name: 'Apertura', reached: true, moves: 'mosse 1–16', accuracy: 81 });
    expect(opening!.good.map((point) => point.text)).toEqual(['Hai seguito la teoria fino alla mossa 3.', 'Le prime 7 mosse sono tutte buone.']);
    expect(opening!.bad.map((point) => point.text)).toEqual([
      '8. b3: eri in leggero vantaggio, dopo era in leggero vantaggio l’avversario.',
      '11. Ae3: la partita era pari, dopo era in leggero vantaggio l’avversario.',
      '12. Ta2: eri in leggero svantaggio, dopo in svantaggio.',
    ]);
    expect(middle).toMatchObject({ name: 'Mediogioco', reached: true, moves: 'mosse 17–34', accuracy: 48 });
    expect(middle!.good.map((point) => point.text)).toEqual(['12 mosse su 18 ottime o buone.']);
    expect(middle!.bad.map((point) => point.text)).toEqual([
      'Hai mancato un’occasione alla mossa 23 (f5).',
      '27. Dd3: eri in netto vantaggio, dopo era in vantaggio l’avversario.',
      '32. Tg6: eri in netto vantaggio, dopo era in netto vantaggio l’avversario.',
    ]);
    // A click on a point goes to its move.
    expect(middle!.bad.map((point) => point.ply)).toEqual([44, 52, 62]);
    expect(middle!.bad.map((point) => point.kind)).toEqual(['mistake', 'blunder', 'blunder']);
    expect(end).toMatchObject({ name: 'Finale', reached: false, moves: '', accuracy: null, good: [], bad: [] });
  });

  it('for every game of the sample keeps to its limits, and every number in it can be counted again', () => {
    let lines = 0;
    for (const [i, played] of GAMES.entries()) {
      const raw = RAW[i]!;
      const white = played.me === 'white';
      const summary = summaryOf(played);
      const plies = raw.moves.split(' ').length;
      const middle = Math.min(plies, raw.division.middle ?? plies);
      const end = Math.min(plies, raw.division.end ?? plies);
      expect(summary.phases.map((phase) => [phase.from, phase.to])).toEqual([[0, middle], [middle, end], [end, plies]]);
      const shown = new Set<number>();
      for (const phase of summary.phases) {
        expect(phase.good.length).toBeLessThanOrEqual(MAX_GOOD);
        expect(phase.bad.length).toBeLessThanOrEqual(MAX_BAD);
        if (!phase.reached) continue;
        const mine = Array.from({ length: phase.to - phase.from }, (_, k) => phase.from + k).filter((ply) => (ply % 2 === 0) === white);
        // An error is a move that gave up 5 points and for which Lichess has a better one.
        const slips = mine.filter((ply) => (lostIn(raw, ply) ?? 0) >= 5 && raw.analysis[ply]?.best);
        expect(phase.slips).toBe(slips.length);
        expect(phase.errors).toEqual(slips.filter((ply) => lostIn(raw, ply)! >= 10));
        for (const point of phase.bad) {
          expect(slips).toContain(point.ply);
          // Never the same thing before and after the comma: a line that says nothing.
          const [, was, then] = /: (.+), dopo (.+)\.$/.exec(point.text) ?? [];
          if (was && then) expect(was.replace(/^(la partita )?er[ai] /, '')).not.toBe(then.replace(/^er[ai] /, ''));
          shown.add(point.ply!);
          lines++;
        }
        if (phase.bad.length === 0) expect(phase.note).toMatch(/[Nn]essun errore/);
        else expect(phase.note).toBe('');
        for (const point of phase.good) {
          lines++;
          const some = /^(\d+) mosse su (\d+) ottime o buone\.$/.exec(point.text);
          if (some) expect([Number(some[1]), Number(some[2])]).toEqual([mine.length - slips.length, mine.length]);
          const every = /^Tutte le (\d+) mosse ottime o buone\.$/.exec(point.text);
          if (every) expect([Number(every[1]), slips.length]).toEqual([mine.length, 0]);
          const first = /^Le prime (\d+) mosse sono tutte buone\.$/.exec(point.text);
          if (first) expect(Number(first[1])).toBe(slips.length === 0 ? mine.length : mine.indexOf(slips[0]!));
          const theory = /^Hai seguito la teoria fino alla mossa (\d+)\.$/.exec(point.text);
          if (theory) {
            const book = mine.filter((ply) => ply < raw.opening!.ply);
            expect(Number(theory[1])).toBe(Math.floor(book.at(-1)! / 2) + 1);
          }
          expect(some || every || first || theory || /^Hai trasformato|Geniale|Grande/.test(point.text)).toBeTruthy();
        }
      }
      // The three moments of the review are among the errors of the columns.
      for (const moment of moments(played)) expect(shown).toContain(moment.ply);
      expect(summary.headline).not.toMatch(/undefined|null|NaN/);
    }
    expect(lines).toBeGreaterThan(200);
  });

  it('a move that leaves a level game level says what it cost, not «pari» twice', () => {
    // White gives up 80 centipawns inside the band that reads as level.
    const level = valued(game('demo0002'), [40, 40, -40, -40], { me: 'white' });
    const played = { ...level, analysis: level.analysis!.map((entry, i) => (i === 2 ? { cp: -40, best: 'g1f3', line: ['Cf3'] } : entry)) };
    const judgment = judgmentAt(played, 2);
    expect(judgment).not.toBeNull();
    expect(errorLine(played, judgment!)).toMatch(/: la partita era pari, dopo lo era ancora, ma hai ceduto un po’ di terreno\.$/);
  });

  it('counts the same thing the review walks through: «Primo momento» goes to errors the columns list', () => {
    const played = game('demo0002');
    expect(moments(played).map((moment) => moment.ply)).toEqual([44, 52, 62]);
  });

  it('names Geniale and Grande mossa first among what went well', () => {
    const played = game('demo0002');
    const quiet = Array.from({ length: 32 }, (_, ply) => ply).filter((ply) => ply % 2 === 0 && !judgmentAt(played, ply));
    const labelled = { ...played, labels: { [quiet[5]!]: { kind: 'brilliant' as const, first: true }, [quiet[6]!]: { kind: 'great' as const, first: true }, [quiet[7]!]: { kind: 'great' as const, first: true } } };
    const good = summaryOf(labelled).phases[0]!.good;
    expect(good).toHaveLength(2);
    expect(good[0]!.text).toMatch(/^Una mossa Geniale: \d+\. \S+\.$/);
    expect(good[1]!.text).toMatch(/^Due Grandi mosse: \d+\. \S+ e \d+\. \S+\.$/);
    expect(good[0]!.ply).toBe(quiet[5]);
  });
});

describe('the sentence for the whole game', () => {
  const base = game('demo0002');

  it('a game lost on time says where it stood on the board', () => {
    expect(headlineOf(game('demo0003'))).toBe('Hai perso per il tempo: sulla scacchiera era in vantaggio l’avversario (−2,3).');
    expect(headlineOf(valued(base, [20, 30, 250, 260], { status: 'outoftime', winner: 'black' }))).toBe('Hai perso per il tempo: sulla scacchiera eri in vantaggio (+2,6).');
    expect(headlineOf(valued(base, [20, 30, -250, -260], { status: 'outoftime', winner: 'white' }))).toBe('Hai vinto per il tempo: sulla scacchiera era in vantaggio l’avversario (−2,6).');
  });

  it('a game resigned without being behind says so', () => {
    expect(headlineOf(valued(base, [20, 30, 350, 340], { status: 'resign', winner: 'black' }))).toBe('Hai abbandonato quando eri in netto vantaggio (+3,4).');
    expect(headlineOf(valued(base, [20, 30, 10, 0], { status: 'resign', winner: 'black' }))).toBe('Hai abbandonato quando la partita era pari.');
  });

  it('a short game, and one without analysis, have a summary that says nothing false', () => {
    const short = cut(base, 4, { status: 'resign', winner: 'white', division: {} });
    const summary = summaryOf(short);
    expect(summary.phases.map((phase) => phase.reached)).toEqual([true, false, false]);
    expect(summary.phases[0]!.moves).toBe('mosse 1–2');
    expect(summary.phases[0]!.note).toBe('Nessun errore in questa fase.');
    expect(summary.phases[0]!.good.map((point) => point.text)).toEqual(['Hai seguito la teoria fino alla mossa 2.']);
    const bare = summaryOf({ ...base, analysis: undefined });
    expect(bare.headline).toBe('');
    expect(bare.phases.map((phase) => [phase.reached, phase.moves, phase.accuracy, phase.bad.length, phase.note])).toEqual([[true, 'mosse 1–16', null, 0, ''], [true, 'mosse 17–34', null, 0, ''], [false, '', null, 0, '']]);
    // While the engine is still going through the game the columns are there, empty.
    expect(summaryOf({ ...base, partial: true }).phases.every((phase) => phase.bad.length === 0 && phase.accuracy === null)).toBe(true);
    // Before Lichess has said where the phases begin there is one column for the whole game.
    expect(summaryOf({ ...base, division: undefined }).phases.map((phase) => phase.name)).toEqual(['La partita']);
    expect(phasesOf({ ...base, division: undefined })).toEqual([{ id: 'game', from: 0, to: 68, reached: true }]);
  });

  it('a game without errors does not find one', () => {
    const clean = valued(base, [20, 25, 30, 28, 35, 30, 40, 38, 45, 40], { status: 'draw', winner: undefined });
    const summary = summaryOf(clean);
    expect(summary.headline).toBe('Partita equilibrata: nessuno dei due è mai andato oltre un leggero vantaggio.');
    expect(summary.phases[0]!.bad).toEqual([]);
    expect(summary.phases[0]!.note).toBe('Nessun errore in questa fase.');
    expect(summary.phases[0]!.good.map((point) => point.text)).toContain('Le prime 5 mosse sono tutte buone.');
  });

  it('a draw says who was ahead, and when', () => {
    expect(headlineOf(game('demo0018'))).toBe('Patta: alla mossa 53 eri in netto svantaggio.');
    expect(headlineOf(valued(base, [20, 30, 400, 20], { status: 'draw', winner: undefined }))).toBe('Patta, ma alla mossa 2 eri in netto vantaggio.');
    expect(headlineOf(valued(base, [20, 30, 200, 20], { status: 'draw', winner: undefined }))).toBe('Partita combattuta, finita in parità.');
  });

  it('a game decided by errors says how many and where; one that was never in doubt says from when', () => {
    expect(headlineOf(game('demo0008'))).toMatch(/^La partita ti è sfuggita due volte: alla mossa \d+ e alla \d+ eri in vantaggio\.$/);
    expect(headlineOf(game('demo0011'))).toBe('Partita decisa da tre errori: 26. Tc4, 31. Txg7 e 33. Rg1.');
    expect(headlineOf(game('demo0014'))).toBe('Alla mossa 26 eri in vantaggio decisivo, poi la partita ti è sfuggita.');
    expect(headlineOf(game('demo0007'))).toBe('Partita decisa da un errore dell’avversario alla mossa 14.');
    expect(headlineOf(game('demo0012'))).toBe('Partita decisa dagli errori dell’avversario: alla mossa 16 e alla 27.');
    // The errors that decide are Errori and Errori gravi that took the loser from not losing to losing.
    for (const played of GAMES) for (const turn of decisive(played, 'white')) expect(turn.severity).not.toBe('inacc');
    expect(headlineOf(valued(base, [40, 60, 160, 170, 200, 220, 300, 320], { status: 'resign', winner: 'white' }))).toBe('Partita dominata: dalla mossa 2 il vantaggio è sempre stato tuo.');
    expect(headlineOf(valued(base, [-40, -60, -160, -170, -200, -220, -300, -320], { status: 'resign', winner: 'black' }))).toBe('Partita in salita: dalla mossa 2 il vantaggio è sempre stato dell’avversario.');
  });

  it('«Hai trasformato il vantaggio in vittoria» only beyond +3 and never again under +1,5', () => {
    expect(converted(valued(base, [20, 30, 320, 310, 200, 160, 400, 500], { winner: 'white' }))).toBe(true);
    expect(converted(valued(base, [20, 30, 320, 310, 140, 160, 400, 500], { winner: 'white' }))).toBe(true);
    expect(converted(valued(base, [20, 30, 320, 310, 140, 160, 250, 290], { winner: 'white' }))).toBe(false);
    expect(converted(valued(base, [20, 30, 320, 310, 400, 500], { winner: 'black' }))).toBe(false);
    expect(converted(valued(base, [20, 30, 120, 210, 250, 290], { winner: 'white' }))).toBe(false);
  });

  it('«Hai mancato un’occasione» only when the opponent gave 10 points and my answer gave 10 back', () => {
    const played = game('demo0002');
    const at = (ply: number) => judgmentAt(played, ply)!;
    expect(missedChance(played, at(44))).toBe(true);
    for (const [i, each] of GAMES.entries()) {
      for (let ply = 1; ply < each.analysis!.length; ply++) {
        const judgment = judgmentAt(each, ply);
        if (!judgment) continue;
        expect(missedChance(each, judgment)).toBe(lostIn(RAW[i]!, ply)! >= 10 && (lostIn(RAW[i]!, ply - 1) ?? 0) >= 10);
      }
    }
  });
});

describe('the one exercise of a phase', () => {
  const played = game('demo0002');
  const [opening, middle, end] = summaryOf(played).phases;
  const all = { errors: 2, trainable: 2, openings: true, puzzles: true };

  it('an opening that went wrong, or was left early, sends to the opening', () => {
    const clean = { ...opening!, slips: 0, errors: [] };
    const deep = { ...played, opening: { ...played.opening!, ply: 12 } };
    const none = { ...all, errors: 0, trainable: 0 };
    // Wrong: an error of mine in it, or two slips.
    expect(exerciseOf(played, opening!, all)).toEqual({ kind: 'opening' });
    expect(exerciseOf(deep, { ...clean, errors: [9] }, none)).toEqual({ kind: 'opening' });
    expect(exerciseOf(deep, { ...clean, slips: 2 }, none)).toEqual({ kind: 'opening' });
    expect(exerciseOf(deep, { ...clean, slips: 1 }, none)).toBeNull();
    // Left early: the moves with a name end within the first two of each side.
    expect(exerciseOf({ ...played, opening: { ...played.opening!, ply: 4 } }, clean, none)).toEqual({ kind: 'opening' });
    expect(exerciseOf({ ...played, opening: { ...played.opening!, ply: 5 } }, clean, none)).toBeNull();
    expect(exerciseOf(deep, clean, none)).toBeNull();
    // Aperture closed, or no name from Lichess: the errors, if there are any to train.
    expect(exerciseOf(played, opening!, { ...all, openings: false })).toEqual({ kind: 'errors', count: 2 });
    expect(exerciseOf({ ...played, opening: undefined }, opening!, all)).toEqual({ kind: 'errors', count: 2 });
  });

  it('my errors of the phase come before anything else', () => {
    expect(exerciseOf(played, middle!, all)).toEqual({ kind: 'errors', count: 2 });
    expect(exerciseOf(played, middle!, { ...all, trainable: 1 })).toEqual({ kind: 'errors', count: 1 });
  });

  it('without errors to train, a low accuracy sends to the puzzles of that phase', () => {
    const none = { ...all, errors: 0, trainable: 0 };
    expect(exerciseOf(played, middle!, none)).toEqual({ kind: 'puzzles', theme: 'middlegame' });
    expect(exerciseOf(played, { ...middle!, id: 'endgame', accuracy: 74 }, none)).toEqual({ kind: 'puzzles', theme: 'endgame' });
    expect(exerciseOf(played, { ...middle!, accuracy: 75 }, none)).toBeNull();
    expect(exerciseOf(played, { ...middle!, accuracy: null }, none)).toBeNull();
    // Its errors done for today: nothing more is asked of that phase.
    expect(exerciseOf(played, middle!, { ...all, trainable: 0 })).toBeNull();
  });

  it('nothing for a phase the game did not reach, and nothing while Allenati is closed', () => {
    expect(exerciseOf(played, end!, all)).toBeNull();
    expect(exerciseOf(played, middle!, { ...all, puzzles: false })).toBeNull();
  });
});
