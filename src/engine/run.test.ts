import { describe, expect, it } from 'vitest';

import { againOf, awaitedOf, begun, editionOf, emptyRecord, ENGINE_VERSIONS, entriesOf, recordFor, labelsOf, needsEngine, progressOf, sameMove, sanLine, spotsOf, usable, wideOf, withEngine, wholeGame, ENGINE_VERSION, SECOND_NODES, type EngineRecord } from './record';
import { FIRST_NODES } from './record';
import { analyseGame, LABEL_LINES, positionKey, RUN, type Evaluator, type Hooks } from './run';
import type { Found } from './uci';
import type { StoredGame } from '../review/game';

/** Scholar's mate: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7#. */
const SCHOLAR = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'];
/** A longer game for the order of the work: twenty quiet moves. */
const QUIET = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nc3', 'Nc6', 'Nb1', 'Nb8', 'Nc3', 'Nc6', 'Nb1', 'Nb8', 'e4', 'e5', 'd4', 'd5'];

const game = (sans: readonly string[], more: Partial<StoredGame> = {}): StoredGame => ({
  id: 'abcdefgh',
  at: 1,
  endedAt: 2,
  rated: true,
  speed: 'rapid',
  perf: 'rapid',
  status: 'mate',
  white: { id: 'me', name: 'me' },
  black: { id: 'you', name: 'you' },
  me: 'white',
  sans,
  ...more,
});

/** A scripted engine: level everywhere, except what `book` says for a position. */
function script(book: Record<string, Partial<Found>> = {}, log: { fen: string; nodes: number; engine: number; lines?: number }[] = []) {
  let made = 0;
  let open = 0;
  const hooks = (more: Partial<Hooks> = {}): Hooks => ({
    engines: 1,
    open: async () => {
      const mine = ++made;
      open++;
      const engine: Evaluator = {
        evaluate: async (fen, _turn, nodes, lines) => {
          await Promise.resolve();
          log.push({ fen, nodes, engine: mine, lines });
          const found: Found = { eval: { cp: 20 }, best: 'a2a3', line: ['a2a3'], depth: 12, nodes, ...book[positionKey(fen)] };
          // With more lines the engine gives its other choices too: here, one just as good.
          return lines > 1 ? { others: [{ eval: found.eval, line: ['h2h3'] }], ...found } : found;
        },
        fresh: () => {},
        close: () => void open--,
      };
      return engine;
    },
    may: () => true,
    progress: () => {},
    save: async () => {},
    ...more,
  });
  return { hooks, log, stillOpen: () => open, made: () => made };
}

describe('the positions of a game', () => {
  it('are one more than the moves, and the last knows the game is over', () => {
    const spots = spotsOf(SCHOLAR);
    expect(spots).toHaveLength(8);
    expect(spots[0]).toMatchObject({ turn: 'white', played: 'e2e4', end: null });
    expect(spots[7]).toMatchObject({ turn: 'black', end: 'mate' });
    expect(spots[7]!.played).toBeUndefined();
    expect(spotsOf(['e4']).at(-1)!.end).toBeNull();
  });

  it('reads the engine\u2019s castling as the move chessops makes', () => {
    const fen = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    expect(sameMove(fen, 'e1g1')).toBe('e1h1');
    expect(sameMove(fen, 'd2d3')).toBe('d2d3');
    expect(sameMove(fen, 'e1e5')).toBeNull();
    expect(sanLine(fen, ['e1g1', 'g8f6', 'zz'])).toEqual(['O-O', 'Nf6']);
  });
});

describe('the two passes', () => {
  it('ask every position once at 200,000 nodes, in the order of the game, and none after a mate', async () => {
    const { hooks, log, stillOpen } = script();
    const spots = spotsOf(SCHOLAR);
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 5), hooks());
    expect(record.done).toBe(true);
    expect(log.filter((asked) => asked.nodes === 200_000).map((asked) => asked.fen)).toEqual(spots.slice(0, 7).map((spot) => spot.fen));
    expect(record.first[7]).toBeNull();
    expect(stillOpen()).toBe(0);
  });

  it('looks again, at 600,000 nodes, only around a move that lost something', async () => {
    const spots = spotsOf(SCHOLAR);
    // 3...Nf6 lets the mate in: before it the game is level, after it White mates in one.
    const book = { [positionKey(spots[6]!.fen)]: { eval: { mate: 1 }, best: 'h5f7', line: ['h5f7'] }, [positionKey(spots[5]!.fen)]: { eval: { cp: 10 }, best: 'g7g6', line: ['g7g6', 'h5f3'] } };
    const { hooks, log } = script(book);
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 5), hooks());
    expect(record.again).toEqual([5, 6]);
    expect(log.filter((asked) => asked.nodes === 600_000).map((asked) => asked.fen)).toEqual([spots[5]!.fen, spots[6]!.fen]);

    const entries = entriesOf(record, spots, true);
    // One entry short: the last move mates. The mate is counted for White.
    expect(entries).toHaveLength(6);
    expect(entries[5]).toEqual({ mate: 1, judgment: 'Blunder', best: 'g7g6', line: ['g6', 'Qf3'] });
    // A move that was the engine's own choice is never judged, whatever the numbers.
    expect(entries.slice(0, 5).every((entry) => entry.judgment === undefined)).toBe(true);
  });

  it('shares the game among the engines in runs of consecutive positions, from the first move on', async () => {
    const { hooks, log, made, stillOpen } = script();
    const spots = spotsOf(QUIET);
    const seen: number[] = [];
    await analyseGame(spots, emptyRecord('abcdefgh', QUIET, 5), hooks({ engines: 3, progress: (record) => seen.push(progressOf(record, spots).done) }));
    expect(made()).toBe(3);
    expect(stillOpen()).toBe(0);
    const first = log.filter((asked) => asked.nodes === 200_000);
    expect(first).toHaveLength(21);
    // Each engine works on whole runs: its positions come in order, RUN at a time.
    for (const engine of [1, 2, 3]) {
      const mine = first.filter((asked) => asked.engine === engine).map((asked) => spots.findIndex((spot) => spot.fen === asked.fen));
      expect(mine).toEqual([...mine].sort((a, b) => a - b));
      expect(mine[0]! % RUN).toBe(0);
    }
    // The first run is taken first: the line of the advantage starts from the left.
    expect(first.slice(0, 3).map((asked) => spots.findIndex((spot) => spot.fen === asked.fen)).sort((a, b) => a - b)).toEqual([0, 6, 12]);
    expect(seen.at(-1)).toBe(21);
  });

  it('takes first the runs that hold the positions wanted first, and finds the same', async () => {
    const spots = spotsOf(QUIET);
    const plain: { fen: string; nodes: number; engine: number }[] = [];
    const before = await analyseGame(spots, emptyRecord('abcdefgh', QUIET, 5), script({}, plain).hooks(), { judge: false });
    const log: { fen: string; nodes: number; engine: number }[] = [];
    const after = await analyseGame(spots, emptyRecord('abcdefgh', QUIET, 5), script({}, log).hooks(), { judge: false, first: [15, 8, 15] });
    const order = (entries: typeof log): number[] => entries.filter((entry) => entry.nodes === FIRST_NODES).map((entry) => spots.findIndex((spot) => spot.fen === entry.fen));
    const runOf = (at: number): number[] => Array.from({ length: RUN }, (_, i) => Math.floor(at / RUN) * RUN + i).filter((i) => i < order(plain).length);
    // The run of the most wanted position, then the run of the next, then the rest in the order of the game.
    expect(order(log).slice(0, RUN)).toEqual(runOf(15));
    expect(order(log).slice(RUN, 2 * RUN)).toEqual(runOf(8));
    expect(order(log).slice(2 * RUN)).toEqual(order(plain).filter((at) => !runOf(15).includes(at) && !runOf(8).includes(at)));
    // The same positions, each once, and the same record at the end.
    expect([...order(log)].sort((a, b) => a - b)).toEqual(order(plain));
    expect(after.first).toEqual(before.first);
    expect(after.third).toEqual(before.third);
  });

  it('stops the moment it is no longer allowed, closes its engines, and goes on later without asking twice', async () => {
    const { hooks, log, stillOpen } = script();
    const spots = spotsOf(QUIET);
    let allowed = true;
    let saved: EngineRecord | null = null;
    const part = await analyseGame(spots, emptyRecord('abcdefgh', QUIET, 5), hooks({
      may: () => allowed,
      progress: (record) => {
        if (progressOf(record, spots).done === 8) allowed = false;
      },
      save: async (record) => void (saved = record),
    }));
    expect(part.done).toBe(false);
    expect(progressOf(part, spots).done).toBe(8);
    expect(stillOpen()).toBe(0);
    expect(log).toHaveLength(8);
    // Every position found was saved: a reload would lose nothing.
    expect(progressOf(saved!, spots).done).toBe(8);

    allowed = true;
    const whole = await analyseGame(spots, part, hooks());
    expect(whole.done).toBe(true);
    expect(log.filter((asked) => asked.nodes === 200_000)).toHaveLength(21);
    expect(new Set(log.map((asked) => asked.fen)).size).toBe(log.length);
  });

  it('opens no engine at all when it may not', async () => {
    const { hooks, made } = script();
    const spots = spotsOf(SCHOLAR);
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 5), hooks({ may: () => false }));
    expect(made()).toBe(0);
    expect(record.done).toBe(false);
  });

  it('gives up quietly when an engine stops answering', async () => {
    const { hooks } = script();
    const spots = spotsOf(SCHOLAR);
    let asked = 0;
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 5), hooks({
      open: async () => ({ evaluate: async () => (++asked > 3 ? null : { eval: { cp: 0 }, best: 'a2a3', line: ['a2a3'], depth: 1, nodes: 1 }), fresh: () => {}, close: () => {} }),
    }));
    expect(record.done).toBe(false);
    expect(progressOf(record, spots)).toEqual({ done: 3, total: 7 });
  });

  it('remembers the positions of the opening, and only those', async () => {
    const { hooks, log } = script();
    const spots = spotsOf(QUIET);
    const book = new Map<string, Found>();
    // A search with other nodes or other lines is another search: it is remembered apart.
    const key = (fen: string, nodes: number, lines: number): string => `${nodes}:${lines}:${positionKey(fen)}`;
    const more: Partial<Hooks> = { known: async (fen, nodes, lines) => book.get(key(fen, nodes, lines)), learn: (fen, nodes, lines, found) => void book.set(key(fen, nodes, lines), found) };
    await analyseGame(spots, emptyRecord('abcdefgh', QUIET, 5), hooks(more));
    // The knights go back and forth: the same positions come again, and are asked once.
    const asked = log.filter((entry) => entry.nodes === 200_000).length;
    expect(asked).toBeLessThan(21);
    log.length = 0;
    await analyseGame(spots, emptyRecord('abcdefgh', QUIET, 6), hooks(more));
    // The second time only what comes after the opening is asked.
    expect(log.filter((entry) => entry.nodes === 200_000).map((entry) => spots.findIndex((spot) => spot.fen === entry.fen))).toEqual([17, 18, 19, 20]);
  });
});

describe('what the second pass looks at', () => {
  const LONG = Array.from({ length: 10 }, () => ['Nf3', 'Nf6', 'Ng1', 'Ng8']).flat();
  const spots = spotsOf(LONG);
  const found = (cp: number): Found => ({ eval: { cp }, best: 'a2a3', line: ['a2a3'], depth: 1, nodes: 1 });
  /**
   * Level everywhere, but for the moves in `drops` (ply → centipawns lost by
   * who moved). The reply gives everything back: an error of the same size
   * by the other side, on the next ply.
   */
  const recordWith = (drops: Record<number, number>): EngineRecord => {
    const first: Found[] = [];
    let cp = 0;
    spots.forEach((_, at) => {
      first.push(found(cp));
      const drop = drops[at];
      cp = drop === undefined ? 0 : at % 2 === 0 ? -drop : drop;
    });
    return { ...emptyRecord('abcdefgh', LONG, 5), first };
  };

  it('is the moves near a threshold of Lichess, with the position before and the one after', () => {
    // From level: 30 centipawns lose 0.055 of the chances, 60 lose 0.11, 110 lose 0.2.
    expect(againOf(recordWith({ 4: 30 }), spots)).toEqual([]);
    expect(againOf(recordWith({ 4: 60 }), spots)).toEqual([4, 5, 6]);
    expect(againOf(recordWith({ 4: 60, 9: 110 }), spots)).toEqual([4, 5, 6, 9, 10, 11]);
  });

  it('and the three heaviest errors of each side, however clear they are', () => {
    // Four clear blunders of White (plies 0, 4, 8, 12), each given back by Black on the next ply:
    // the lightest of the four, on each side, is left as the first pass found it.
    const again = againOf(recordWith({ 0: 400, 4: 900, 8: 500, 12: 700 }), spots);
    expect(again).toEqual([4, 5, 6, 8, 9, 10, 12, 13, 14]);
  });
});

describe('the game with the analysis of the engine', () => {
  const analysed = async (sans: readonly string[], book = {}): Promise<EngineRecord> => analyseGame(spotsOf(sans), emptyRecord('abcdefgh', sans, 5), script(book).hooks());

  it('has the shape of an analysis of Lichess, and says whose it is', async () => {
    const spots = spotsOf(SCHOLAR);
    const record = await analysed(SCHOLAR, { [positionKey(spots[6]!.fen)]: { eval: { mate: 1 }, best: 'h5f7', line: ['h5f7'] }, [positionKey(spots[5]!.fen)]: { best: 'g7g6', line: ['g7g6'] } });
    const merged = withEngine(game(SCHOLAR, { winner: 'white' }), record);
    expect(merged.by).toBe('stockfish');
    expect(merged.analysis).toHaveLength(6);
    expect(wholeGame(merged)).toBe(true);
    expect(merged.black).toMatchObject({ blunder: 1, mistake: 0, inaccuracy: 0 });
    expect(merged.white).toMatchObject({ blunder: 0, accuracy: 100 });
    expect(merged.black.accuracy).toBeLessThan(100);
    // No phases: Lichess gave no division for this game, and we do not make one up.
    expect(merged.white.phases).toBeUndefined();
  });

  it('gives the accuracy by phase only where Lichess says where the phases are', async () => {
    const record = await analysed(QUIET);
    expect(withEngine(game(QUIET, { status: 'draw', division: { middle: 8, end: 16 } }), record).white.phases).toEqual({ opening: 100, middlegame: 100, endgame: 100 });
  });

  it('leaves the analysis of Lichess as it is, and only adds the labels it has not', async () => {
    const record = await analysed(SCHOLAR);
    const theirs = game(SCHOLAR, { analysis: [{ cp: 30 }] });
    // Until the labels are final, nothing at all.
    expect(withEngine(theirs, { ...record, labelled: false })).toBe(theirs);
    const merged = withEngine(theirs, record);
    expect(merged.analysis).toBe(theirs.analysis);
    expect(merged.by).toBeUndefined();
    expect(merged.white).toBe(theirs.white);
    expect(merged.labels).toBeDefined();
    expect(needsEngine(theirs)).toBe(true);
    expect(needsEngine(merged)).toBe(false);
  });

  it('shows the first pass as far as it has arrived, with no numbers for the whole game yet', () => {
    const spots = spotsOf(QUIET);
    const found: Found = { eval: { cp: 20 }, best: 'a2a3', line: ['a2a3'], depth: 1, nodes: 1 };
    const part: EngineRecord = { ...emptyRecord('abcdefgh', QUIET, 5), first: spots.map((_, at) => (at < 9 || at > 12 ? found : null)) };
    const merged = withEngine(game(QUIET), part);
    // Up to the first gap, not beyond: the line grows from the left.
    expect(merged.analysis).toHaveLength(8);
    expect(merged.white.accuracy).toBeUndefined();
    expect(wholeGame(merged)).toBe(false);
  });

  it('does not use a record made for other moves, or by another engine', async () => {
    const record = await analysed(SCHOLAR);
    expect(usable(record, SCHOLAR)).toBe(true);
    expect(usable(record, [...SCHOLAR.slice(0, 6), 'Qxf7'])).toBe(false);
    expect(usable({ ...record, version: 'older' }, SCHOLAR)).toBe(false);
    expect(usable(undefined, SCHOLAR)).toBe(false);
    expect(record.version).toBe(ENGINE_VERSION);
    const other = game(QUIET);
    expect(withEngine(other, record)).toBe(other);
  });

  it('a record of either edition is good: what was analysed before the complete one stays valid', async () => {
    const record = await analysed(SCHOLAR);
    expect(editionOf(record.version)).toBe('lite');
    expect(usable({ ...record, version: ENGINE_VERSIONS.full }, SCHOLAR)).toBe(true);
    expect(editionOf(ENGINE_VERSIONS.full)).toBe('full');
    expect(editionOf('stockfish-18/1')).toBeNull();
    expect(emptyRecord('abcdefgh', SCHOLAR, 5, 'full').version).toBe(ENGINE_VERSIONS.full);
  });

  it('one engine for a game, from start to end', async () => {
    const empty = emptyRecord('abcdefgh', SCHOLAR, 5);
    // Nothing found yet: the game takes the engine in use now.
    expect(recordFor(empty, SCHOLAR, 'full', 9).version).toBe(ENGINE_VERSIONS.full);
    expect(recordFor(empty, SCHOLAR, 'lite', 9)).toBe(empty);
    // Begun by the light one: it goes on with it, even when the complete one has arrived.
    const light = await analysed(SCHOLAR);
    expect(begun(light)).toBe(true);
    expect(recordFor(light, SCHOLAR, 'full', 9)).toBe(light);
    // Begun by the complete one, which is not there any more: from the start, with the light one.
    const complete = { ...light, version: ENGINE_VERSIONS.full };
    expect(recordFor(complete, SCHOLAR, 'full', 9)).toBe(complete);
    const again = recordFor(complete, SCHOLAR, 'lite', 9);
    expect(again.version).toBe(ENGINE_VERSIONS.lite);
    expect(begun(again)).toBe(false);
    expect(again.at).toBe(9);
  });
});

describe('the labels Lichess does not give', () => {
  /** After 1.e4 e5 2.Bc4 Nc6 White plays 3.Qh5: the engine's first choice here, with nothing else near it. */
  const spots = spotsOf(SCHOLAR);
  const book = { [positionKey(spots[4]!.fen)]: { best: 'd1h5', line: ['d1h5'], eval: { cp: 300 } }, [positionKey(spots[5]!.fen)]: { eval: { cp: 300 } }, [positionKey(spots[6]!.fen)]: { eval: { cp: 300 } } };

  it('asks for three lines only where a label could be earned, once the judgments are final', async () => {
    const { hooks, log } = script(book);
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 0), hooks(), { side: 'white' });
    expect(record.done).toBe(true);
    expect(record.labelled).toBe(true);
    expect(record.wide).toEqual([4]);
    const wide = log.filter((entry) => entry.lines === LABEL_LINES);
    expect(wide.map((entry) => entry.fen)).toEqual([spots[4]!.fen]);
    expect(wide[0]!.nodes).toBe(SECOND_NODES);
    // Every other search asks for one line.
    expect(log.filter((entry) => entry.lines !== LABEL_LINES).every((entry) => entry.lines === 1)).toBe(true);
    // The three lines come after everything else.
    expect(log.at(-1)!.lines).toBe(LABEL_LINES);
  });

  it('looks for Grande mossa only among the moves of who reviews, and for both without a side', () => {
    const first = spots.map((spot) => ({ eval: { cp: 20 }, best: spot.played ?? 'a2a3', line: [spot.played ?? 'a2a3'], depth: 1, nodes: 1 }));
    const record: EngineRecord = { ...emptyRecord('abcdefgh', SCHOLAR, 0), first, again: [], done: true };
    // Every move is the first choice here; the last one mates and has its own label.
    expect(wideOf(record, spots, 'white')).toEqual([0, 2, 4]);
    expect(wideOf(record, spots, 'black')).toEqual([1, 3, 5]);
    expect(wideOf(record, spots, null)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('says of which moves a word may still come: those not reached, the first choices, those worth three lines', () => {
    const found = (best: string) => ({ eval: { cp: 20 }, best, line: [best], depth: 1, nodes: 1 });
    const first = spots.map((spot) => found(spot.played ?? 'a2a3'));
    const record: EngineRecord = { ...emptyRecord('abcdefgh', SCHOLAR, 0), first, again: [], done: true };
    // Every move is the first choice; the last one mates, and that is said at once.
    expect(awaitedOf(record, spots, 'white')).toEqual([0, 1, 2, 3, 4, 5]);
    // 1… e5 where the engine would play another quiet move: «Ottima» is its word for good.
    const other: EngineRecord = { ...record, first: first.map((each, at) => (at === 1 ? found('c7c5') : each)) };
    expect(awaitedOf(other, spots, 'white')).toEqual([0, 2, 3, 4, 5]);
    // A position the engine has not reached: anything may still be said of its move.
    const partly: EngineRecord = { ...other, first: other.first.map((each, at) => (at === 1 ? null : each)), done: false };
    expect(awaitedOf(partly, spots, 'white')).toContain(1);
    // The labels are given: nothing is awaited any more.
    expect(awaitedOf({ ...record, labelled: true }, spots, 'white')).toEqual([]);
  });

  it('a game Lichess has judged gets no second pass: only the first and the labels', async () => {
    const { hooks, log } = script(book);
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 0), hooks(), { judge: false, side: 'white' });
    expect(record.again).toEqual([]);
    expect(record.labelled).toBe(true);
    expect(log.filter((entry) => entry.nodes === SECOND_NODES && entry.lines === 1)).toHaveLength(0);
  });

  it('gives no label to a move that is judged, and says how far the second choice was', async () => {
    const { hooks } = script({ ...book, [positionKey(spots[4]!.fen)]: { best: 'd1h5', line: ['d1h5'], eval: { cp: 300 } } });
    const record = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 0), hooks(), { side: 'white' });
    const labels = labelsOf(record, spots, () => false);
    // The scripted second choice is as good as the first: La migliore, not Grande mossa.
    expect(labels[4]).toEqual({ kind: 'best', first: true, second: 'h3', gap: 0 });
    expect(labelsOf(record, spots, (ply) => ply === 4)[4]).toBeUndefined();
    // The move that mates has the label of the rules, not one of these.
    expect(labels[6]).toBeUndefined();
  });

  it('gives Grande mossa once for a position that comes back', () => {
    // Knights out and back: the starting position returns, with the same move played from it.
    const sans = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6'];
    const shuffle = spotsOf(sans);
    const first = shuffle.map((spot) => ({ eval: { cp: 300 }, best: spot.played ?? 'a2a3', line: [spot.played ?? 'a2a3'], depth: 1, nodes: 1 }));
    // Where White is to move the second choice is far behind: a Grande mossa by the numbers.
    const third = shuffle.map((spot, ply) => (ply % 2 === 0 ? { ...first[ply]!, others: [{ eval: { cp: 0 }, line: ['a2a3'] }] } : undefined));
    const record = { ...emptyRecord('abcdefgh', sans, 0), first, again: [], done: true, wide: [0, 2, 4, 6, 8], third, labelled: true } as unknown as EngineRecord;
    const labels = labelsOf(record, shuffle, () => false);
    // 1.Nf3 and 3.Nf3 start from the same position, and so do 2.Ng1 and 4.Ng1.
    expect(labels[0]!.kind).toBe('great');
    expect(labels[2]!.kind).toBe('great');
    expect(labels[4]!.kind).toBe('best');
    expect(labels[6]!.kind).toBe('best');
    expect(labels[8]!.kind).toBe('best');
  });

  it('takes up the labels of a record made before they existed', async () => {
    const { hooks, log } = script(book);
    const whole = await analyseGame(spots, emptyRecord('abcdefgh', SCHOLAR, 0), hooks(), { side: 'white' });
    const { wide: _wide, third: _third, labelled: _labelled, ...old } = whole;
    void [_wide, _third, _labelled];
    log.length = 0;
    const record = await analyseGame(spots, old, hooks(), { side: 'white' });
    expect(record.labelled).toBe(true);
    // Only the three lines are asked: the judgments were final already.
    expect(log.map((entry) => entry.lines)).toEqual([LABEL_LINES]);
  });
});
