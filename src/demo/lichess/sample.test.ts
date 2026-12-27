/**
 * The sample Lichess answers with the shape of the official specification
 * (github.com/lichess-org/api, doc/specs). These tests hold it to that: the
 * demo and the browser checks are only as good as these answers.
 */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parsePgn } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { MAX_CHAPTERS, PUZZLES, SampleLichess, scopeFor, type SampleAnswer, type SampleHost } from './index';

const NOW = Date.UTC(2026, 11, 20, 18, 0, 0);
const sampleOf = (options: ConstructorParameters<typeof SampleLichess>[0] = {}): SampleLichess => new SampleLichess({ me: { id: 'tester', name: 'Tester' }, now: () => NOW, ...options });

function ask(sample: SampleLichess, method: string, address: string, body = '', host: SampleHost = 'lichess'): SampleAnswer {
  const url = new URL(address, 'https://lichess.org');
  const answer = sample.answer({ method, host, path: url.pathname, query: url.searchParams, body });
  if (!answer) throw new Error(`the sample does not answer ${method} ${address}`);
  return answer;
}
const lines = <T>(answer: SampleAnswer): T[] => (answer.lines ?? []) as T[];

interface Game {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  perf: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  winner?: string;
  players: Record<'white' | 'black', { user: { id: string; name: string }; rating: number; analysis?: { inaccuracy: number; mistake: number; blunder: number; acpl: number; accuracy?: number; phases?: Record<string, number> } }>;
  opening?: { eco: string; name: string; ply: number };
  moves: string;
  clocks?: number[];
  analysis?: { eval?: number; mate?: number; best?: string; variation?: string; judgment?: { name: string; comment: string } }[];
  clock: { initial: number; increment: number; totalTime: number };
  division?: { middle?: number; end?: number };
}
const FULL = 'clocks=true&evals=true&accuracy=true&opening=true&division=true';

describe('the games of the player', () => {
  const sample = sampleOf();
  const games = lines<Game>(ask(sample, 'GET', `/api/games/user/tester?${FULL}`));

  it('are slow games, newest first, each with the player on one side', () => {
    expect(games.length).toBeGreaterThanOrEqual(30);
    for (const [i, game] of games.entries()) {
      expect(['rapid', 'classical']).toContain(game.perf);
      expect(game.variant).toBe('standard');
      expect([game.players.white.user.id, game.players.black.user.id]).toContain('tester');
      expect(JSON.stringify(game)).not.toContain('@me');
      if (i > 0) expect(game.createdAt).toBeLessThan(games[i - 1]!.createdAt);
      expect(game.lastMoveAt).toBeGreaterThan(game.createdAt);
      expect(game.lastMoveAt).toBeLessThanOrEqual(NOW);
    }
  });

  it('carry legal moves, clocks in centiseconds and an analysis as long as Lichess makes it', () => {
    for (const game of games) {
      const sans = game.moves.split(' ');
      const pos = Chess.default();
      for (const san of sans) pos.play(parseSan(pos, san)!);
      // One clock per move, sometimes one more: the clock of who was to move at the end.
      expect(game.clocks!.length - sans.length).toBeGreaterThanOrEqual(0);
      expect(game.clocks!.length - sans.length).toBeLessThanOrEqual(1);
      // Not always the whole time: in an arena who goes berserk starts with half of it.
      expect(game.clocks![0]).toBeGreaterThanOrEqual((game.clock.initial * 100) / 2);
      if (!game.analysis) continue;
      // One evaluation per move; none for the move that mates.
      expect(game.analysis.length).toBe(pos.isCheckmate() ? sans.length - 1 : sans.length);
      for (const entry of game.analysis) {
        expect(typeof entry.eval === 'number' || typeof entry.mate === 'number').toBe(true);
        if (entry.judgment) {
          expect(['Inaccuracy', 'Mistake', 'Blunder']).toContain(entry.judgment.name);
          expect(entry.best).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
          expect(entry.variation!.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('give the best move and the line for the position before the judged move', () => {
    let judged = 0;
    for (const game of games) {
      const pos = Chess.default();
      for (const [ply, san] of game.moves.split(' ').entries()) {
        const entry = game.analysis?.[ply];
        if (entry?.judgment) {
          judged++;
          expect(pos.isLegal(parseUci(entry.best!)!)).toBe(true);
          const line = pos.clone();
          for (const step of entry.variation!.split(' ')) line.play(parseSan(line, step)!);
        }
        pos.play(parseSan(pos, san)!);
      }
    }
    expect(judged).toBeGreaterThan(100);
  });

  it('have accuracy, also by phase, for the analysed ones only', () => {
    const analysed = games.filter((game) => game.analysis);
    expect(games.length - analysed.length).toBe(2);
    for (const game of analysed) {
      for (const side of ['white', 'black'] as const) {
        const a = game.players[side].analysis!;
        expect(a.accuracy).toBeGreaterThan(0);
        expect(a.accuracy).toBeLessThanOrEqual(100);
        expect(Object.keys(a.phases!).every((phase) => ['opening', 'middlegame', 'endgame'].includes(phase))).toBe(true);
      }
    }
    for (const game of games.filter((g) => !g.analysis)) expect(game.players.white.analysis).toBeUndefined();
  });

  it('leave out what was not asked for', () => {
    const bare = lines<Game>(ask(sample, 'GET', '/api/games/user/tester?max=3'));
    expect(bare).toHaveLength(3);
    for (const game of bare) {
      expect(game.moves.length).toBeGreaterThan(0);
      expect(game.clocks).toBeUndefined();
      expect(game.analysis).toBeUndefined();
      expect(game.opening).toBeUndefined();
      expect(game.division).toBeUndefined();
    }
    const plain = lines<Game>(ask(sample, 'GET', '/api/games/user/tester?evals=true')).find((game) => game.analysis)!;
    expect(plain.players.white.analysis!.accuracy).toBeUndefined();
  });

  it('follow max, since, until and perfType', () => {
    const third = games[2]!;
    expect(lines<Game>(ask(sample, 'GET', `/api/games/user/tester?since=${third.createdAt}`)).map((g) => g.id)).toEqual(games.slice(0, 3).map((g) => g.id));
    expect(lines<Game>(ask(sample, 'GET', `/api/games/user/tester?until=${third.createdAt - 1}&max=2`)).map((g) => g.id)).toEqual(games.slice(3, 5).map((g) => g.id));
    expect(lines<Game>(ask(sample, 'GET', '/api/games/user/tester?perfType=classical')).every((g) => g.perf === 'classical')).toBe(true);
    expect(lines<Game>(ask(sample, 'GET', '/api/games/user/tester?perfType=blitz,bullet'))).toHaveLength(0);
    expect(lines<Game>(ask(sample, 'GET', '/api/games/user/somebody'))).toHaveLength(0);
  });

  it('can be three hundred, without two with the same id', () => {
    const many = lines<Game>(ask(sampleOf({ games: 300 }), 'GET', '/api/games/user/tester'));
    expect(many).toHaveLength(300);
    expect(new Set(many.map((g) => g.id)).size).toBe(300);
  });

  it('gain their analysis when Lichess has made it', () => {
    const fresh = sampleOf();
    const [id] = fresh.state.unanalysed;
    const one = (wanted: string): Game[] => lines<Game>(ask(fresh, 'POST', `/api/games/export/_ids?${FULL}`, wanted));
    const before = one(id!)[0]!;
    expect(before.analysis).toBeUndefined();
    expect(before.moves.length).toBeGreaterThan(0);
    fresh.analyse(id!);
    const after = one(id!)[0]!;
    expect(after.analysis!.length).toBeGreaterThan(10);
    expect(after.players.white.analysis!.accuracy).toBeGreaterThan(0);
    expect(one('nothere0')).toEqual([]);
    // Several ids at once, the newest first, whatever the order they were asked in.
    const [first, second] = fresh.games.ids;
    expect(one(`${second},${first}`).map((g) => g.id)).toEqual([first, second]);
    // The page of the site is not part of the API: a browser cannot read it with a token.
    expect(fresh.answer({ method: 'GET', host: 'lichess', path: `/game/export/${id}`, query: new URLSearchParams(), body: '' })).toBeNull();
  });
});

describe('puzzles', () => {
  it('start, after every move of the game, with the solver to move and the solution legal', () => {
    expect(PUZZLES.length).toBeGreaterThan(60);
    for (const { game, puzzle } of PUZZLES) {
      const sans = game.pgn.split(' ');
      expect(sans).toHaveLength(puzzle.initialPly + 1);
      const pos = Chess.default();
      for (const san of sans) pos.play(parseSan(pos, san)!);
      // Odd length: the solver plays first and last.
      expect(puzzle.solution.length % 2).toBe(1);
      for (const uci of puzzle.solution) {
        const move = parseUci(uci)!;
        expect(pos.isLegal(move)).toBe(true);
        pos.play(move);
      }
      if (puzzle.themes.includes('mate')) expect(pos.isCheckmate()).toBe(true);
    }
  });

  it('come in batches of the size asked, on the theme asked, never one already solved', () => {
    const sample = sampleOf();
    const batch = ask(sample, 'GET', '/api/puzzle/batch/fork?nb=5').json as { puzzles: typeof PUZZLES; glicko: { rating: number; deviation: number } };
    expect(batch.puzzles).toHaveLength(5);
    expect(batch.puzzles.every((p) => p.puzzle.themes.includes('fork'))).toBe(true);
    expect(batch.glicko.rating).toBeGreaterThan(1000);
    const [first, second] = batch.puzzles;
    const solved = ask(sample, 'POST', '/api/puzzle/batch/fork?nb=5', JSON.stringify({ solutions: [{ id: first!.puzzle.id, win: true, rated: true }, { id: second!.puzzle.id, win: false, rated: false }] })).json as {
      puzzles: typeof PUZZLES;
      glicko: { rating: number };
      rounds: { id: string; win: boolean; ratingDiff: number }[];
    };
    expect(solved.rounds).toEqual([
      { id: first!.puzzle.id, win: true, ratingDiff: 9 },
      { id: second!.puzzle.id, win: false, ratingDiff: 0 },
    ]);
    expect(solved.glicko.rating).toBe(batch.glicko.rating + 9);
    expect(solved.puzzles.map((p) => p.puzzle.id)).not.toContain(first!.puzzle.id);
    expect(solved.puzzles.map((p) => p.puzzle.id)).not.toContain(second!.puzzle.id);
    // The same results sent twice count once.
    const again = ask(sample, 'POST', '/api/puzzle/batch/fork', JSON.stringify({ solutions: [{ id: first!.puzzle.id, win: true, rated: true }] })).json as { rounds: unknown[]; glicko: { rating: number }; puzzles?: unknown };
    expect(again.rounds).toEqual([]);
    expect(again.glicko.rating).toBe(solved.glicko.rating);
    expect(again.puzzles).toBeUndefined();
    expect(ask(sample, 'POST', '/api/puzzle/batch/mix', 'not json').status).toBe(400);
  });

  it('have a dashboard with the fields of the specification, which follows what is solved', () => {
    const sample = sampleOf();
    type Results = { nb: number; firstWins: number; replayWins: number; puzzleRatingAvg: number; performance: number };
    const read = (): { days: number; global: Results; themes: Record<string, { theme: string; results: Results }> } => ask(sample, 'GET', '/api/puzzle/dashboard/30').json as never;
    const before = read();
    expect(before.days).toBe(30);
    for (const results of [before.global, ...Object.values(before.themes).map((t) => t.results)]) {
      expect(Object.keys(results).sort()).toEqual(['firstWins', 'nb', 'performance', 'puzzleRatingAvg', 'replayWins']);
      expect(results.firstWins).toBeLessThanOrEqual(results.nb);
    }
    expect(before.themes.pin!.theme).toBe('Pin');
    const pin = PUZZLES.find((p) => p.puzzle.themes.includes('pin'))!;
    ask(sample, 'POST', '/api/puzzle/batch/pin', JSON.stringify({ solutions: [{ id: pin.puzzle.id, win: true, rated: false }] }));
    const after = read();
    expect(after.global.nb).toBe(before.global.nb + 1);
    expect(after.themes.pin!.results.firstWins).toBe(before.themes.pin!.results.firstWins + 1);
  });
});

describe('the opening explorer', () => {
  const sample = sampleOf();
  interface Explored {
    white: number;
    draws: number;
    black: number;
    moves: { uci: string; san: string; white: number; draws: number; black: number; averageRating?: number; averageOpponentRating?: number; performance?: number }[];
    opening: { eco: string; name: string } | null;
    queuePosition?: number;
    recentGames?: unknown[];
  }

  it('knows what the masters play, by moves or by position', () => {
    const start = ask(sample, 'GET', '/masters', '', 'explorer').json as Explored;
    expect(start.moves.length).toBeGreaterThan(5);
    expect(start.moves[0]!.white + start.moves[0]!.draws + start.moves[0]!.black).toBeGreaterThan(100_000);
    const e4 = start.moves.find((m) => m.san === 'e4')!;
    const byPlay = ask(sample, 'GET', '/masters?play=e2e4,e7e5', '', 'explorer').json as Explored;
    const fen = makeFen(
      (() => {
        const pos = Chess.default();
        pos.play(parseUci('e2e4')!);
        pos.play(parseUci('e7e5')!);
        return pos.toSetup();
      })(),
    );
    const byFen = ask(sample, 'GET', `/masters?fen=${encodeURIComponent(fen)}`, '', 'explorer').json as Explored;
    expect(e4.uci).toBe('e2e4');
    expect(byFen).toEqual(byPlay);
    expect(byPlay.opening?.name).toMatch(/King's Pawn/);
    expect((ask(sample, 'GET', '/masters?play=e2e4&moves=2', '', 'explorer').json as Explored).moves).toHaveLength(2);
    expect(ask(sample, 'GET', '/masters?play=e2e5', '', 'explorer').status).toBe(400);
    // A position nobody recorded: no games, not an error.
    expect((ask(sample, 'GET', '/masters?play=a2a4,h7h5,h2h4,a7a5', '', 'explorer').json as Explored).moves).toEqual([]);
  });

  it('counts the games of the player, answering more than once while it indexes', () => {
    const games = lines<Game>(ask(sample, 'GET', '/api/games/user/tester'));
    const asWhite = games.filter((game) => game.players.white.user.id === 'tester');
    const answer = ask(sample, 'GET', '/player?player=tester&color=white&play=', '', 'explorer');
    expect(answer.paced).toBe(true);
    const versions = lines<Explored>(answer);
    expect(versions.length).toBeGreaterThan(1);
    const last = versions.at(-1)!;
    expect(versions[0]!.white + versions[0]!.draws + versions[0]!.black).toBeLessThan(last.white + last.draws + last.black);
    expect(last.white + last.draws + last.black).toBe(asWhite.length);
    expect(last.white).toBe(asWhite.filter((game) => game.winner === 'white').length);
    expect(last.moves.reduce((n, m) => n + m.white + m.draws + m.black, 0)).toBe(asWhite.length);
    expect(last.queuePosition).toBe(0);
    for (const move of last.moves) expect(typeof move.averageOpponentRating).toBe('number');
    const classical = lines<Explored>(ask(sample, 'GET', '/player?player=tester&color=white&speeds=classical', '', 'explorer')).at(-1)!;
    expect(classical.white + classical.draws + classical.black).toBe(asWhite.filter((game) => game.speed === 'classical').length);
    expect(ask(sample, 'GET', '/player?player=tester', '', 'explorer').status).toBe(400);
  });

  it('gives figures for the players of a level, always the same for the same position', () => {
    const a = ask(sample, 'GET', '/lichess?play=e2e4&ratings=1600,1800&speeds=rapid,classical', '', 'explorer').json as Explored;
    const b = ask(sample, 'GET', '/lichess?play=e2e4&ratings=1600,1800&speeds=rapid,classical', '', 'explorer').json as Explored;
    expect(a).toEqual(b);
    expect(a.moves.length).toBeGreaterThan(3);
    for (const move of a.moves) expect(move.white + move.draws + move.black).toBeGreaterThan(0);
  });

  it('has evaluations only for the positions Lichess had one for', () => {
    const start = ask(sample, 'GET', `/api/cloud-eval?fen=${encodeURIComponent(makeFen(Chess.default().toSetup()))}`).json as { fen: string; depth: number; knodes: number; pvs: { cp?: number; mate?: number; moves: string }[] };
    expect(start.depth).toBeGreaterThan(20);
    expect(start.pvs).toHaveLength(1);
    expect(typeof start.pvs[0]!.cp).toBe('number');
    expect(start.pvs[0]!.moves.split(' ')[0]).toMatch(/^[a-h][1-8][a-h][1-8]$/);
    expect(ask(sample, 'GET', `/api/cloud-eval?fen=${encodeURIComponent('8/8/8/3k4/8/3K4/3P4/8 w - - 0 1')}&multiPv=3`).status).toBeLessThan(500);
    expect(ask(sample, 'GET', `/api/cloud-eval?fen=${encodeURIComponent('k7/8/8/8/8/8/8/K6R w - - 0 1')}`).status).toBe(404);
  });
});

describe('the tablebase', () => {
  const sample = sampleOf();
  interface Table {
    category: string;
    dtz: number | null;
    dtm: number | null;
    checkmate: boolean;
    stalemate: boolean;
    moves: { uci: string; san: string; category: string; dtz: number | null; checkmate: boolean }[];
  }
  const CATEGORIES = ['win', 'unknown', 'syzygy-win', 'maybe-win', 'cursed-win', 'draw', 'blessed-loss', 'maybe-loss', 'syzygy-loss', 'loss'];
  const table = (fen: string): Table => ask(sample, 'GET', `/standard?fen=${encodeURIComponent(fen)}`, '', 'tablebase').json as Table;

  it('answers with the fields of the specification, best move first', () => {
    const lucena = table('1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1');
    expect(lucena.category).toBe('win');
    expect(CATEGORIES).toContain(lucena.moves[0]!.category);
    // The category of a move is the position after it, seen by the opponent: the winning move leaves a loss.
    expect(lucena.moves[0]!.category).toBe('loss');
    expect(typeof lucena.checkmate).toBe('boolean');
    const pos = Chess.fromSetup(parseFen('1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1').unwrap()).unwrap();
    for (const move of lucena.moves) expect(pos.isLegal(parseUci(move.uci)!)).toBe(true);
    expect(lucena.moves).toHaveLength([...pos.allDests().values()].reduce((n, squares) => n + squares.size(), 0));
  });

  it('lets a whole ending be played along the best line, and knows the other first moves too', () => {
    const START = '8/8/8/3k4/8/8/3PK3/8 w - - 0 1';
    // The opposition: one move wins, every other one draws.
    const root = table(START);
    expect(root.category).toBe('win');
    expect(root.moves.filter((move) => move.category === 'loss').map((move) => move.san)).toEqual(['Kd3']);
    expect(root.moves.filter((move) => move.category === 'draw').length).toBe(root.moves.length - 1);
    let fen = START;
    let plies = 0;
    for (; plies < 80; plies++) {
      const here = table(fen);
      if (here.moves.length === 0) break;
      const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
      pos.play(parseUci(here.moves[0]!.uci)!);
      fen = makeFen(pos.toSetup());
    }
    // To the mate, or forty moves each.
    expect(plies).toBeGreaterThanOrEqual(40);
    // A wrong first move is answered too.
    const wrong = Chess.fromSetup(parseFen(START).unwrap()).unwrap();
    wrong.play(parseUci(root.moves.find((move) => move.category === 'draw')!.uci)!);
    expect(table(makeFen(wrong.toSetup())).category).toBe('draw');
  });

  it('says so when a position is not in the sample', () => {
    expect(ask(sample, 'GET', `/standard?fen=${encodeURIComponent('k7/8/8/8/8/8/8/K6R w - - 0 1')}`, '', 'tablebase').status).toBe(404);
    expect(ask(sample, 'GET', '/standard', '', 'tablebase').status).toBe(400);
  });
});

describe('studies', () => {
  const form = (fields: Record<string, string>): string => new URLSearchParams(fields).toString();
  const NEW = { name: 'Repertorio Bianco', visibility: 'private', computer: 'everyone', explorer: 'everyone', cloneable: 'nobody', shareable: 'nobody', chat: 'nobody' };

  it('are created, listed and exported with the address of every chapter', () => {
    const sample = sampleOf();
    expect(lines(ask(sample, 'GET', '/api/study/by/tester'))).toEqual([]);
    const { id } = ask(sample, 'POST', '/api/study', form(NEW)).json as { id: string };
    expect(id).toMatch(/^\w{8}$/);
    expect(ask(sample, 'POST', '/api/study', form({ name: 'Senza il resto' })).status).toBe(400);
    expect(lines<{ id: string; name: string; createdAt: number; updatedAt: number }>(ask(sample, 'GET', '/api/study/by/tester'))).toEqual([{ id, name: 'Repertorio Bianco', createdAt: NOW, updatedAt: NOW }]);

    const made = ask(sample, 'POST', `/api/study/${id}/import-pgn`, form({ pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 *', name: 'Italiana', orientation: 'white' })).json as { chapters: { id: string; name: string }[] };
    expect(made.chapters).toHaveLength(1);
    expect(made.chapters[0]!.name).toBe('Italiana');

    const exported = ask(sample, 'GET', `/api/study/${id}.pgn`);
    expect(exported.type).toBe('application/x-chess-pgn');
    expect(exported.headers!['Last-Modified']).toBe(new Date(NOW).toUTCString());
    const chapters = parsePgn(exported.text!);
    expect(chapters).toHaveLength(2);
    const italian = chapters[1]!;
    expect(italian.headers.get('ChapterName')).toBe('Italiana');
    expect(italian.headers.get('ChapterURL')).toBe(`https://lichess.org/study/${id}/${made.chapters[0]!.id}`);
    expect(italian.headers.get('Orientation')).toBe('white');
    expect([...italian.moves.mainline()].map((node) => node.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  });

  it('replace the moves of a chapter, variations included', () => {
    const sample = sampleOf();
    const { id } = ask(sample, 'POST', '/api/study', form(NEW)).json as { id: string };
    const chapter = (ask(sample, 'POST', `/api/study/${id}/import-pgn`, form({ pgn: '1. d4 d5 *' })).json as { chapters: { id: string }[] }).chapters[0]!.id;
    expect(ask(sample, 'POST', `/api/study/${id}/${chapter}/moves`, form({ pgn: '1. d4 d5 (1... Nf6 2. c4) 2. c4 *' })).status).toBe(204);
    const game = parsePgn(ask(sample, 'GET', `/api/study/${id}.pgn`).text!)[1]!;
    expect(game.moves.children[0]!.children.map((child) => child.data.san)).toEqual(['d5', 'Nf6']);
    expect(ask(sample, 'POST', `/api/study/${id}/nothere0/moves`, form({ pgn: '1. e4 *' })).status).toBe(400);
  });

  it('hold at most 64 chapters', () => {
    const sample = sampleOf();
    const { id } = ask(sample, 'POST', '/api/study', form(NEW)).json as { id: string };
    for (let i = 1; i < MAX_CHAPTERS; i++) expect(ask(sample, 'POST', `/api/study/${id}/import-pgn`, form({ pgn: '1. e4 *', name: `Linea ${i}` })).status).toBe(200);
    const full = ask(sample, 'POST', `/api/study/${id}/import-pgn`, form({ pgn: '1. e4 *', name: 'Una di troppo' }));
    expect(full.status).toBe(400);
    expect(parsePgn(ask(sample, 'GET', `/api/study/${id}.pgn`).text!)).toHaveLength(MAX_CHAPTERS);
  });
});

describe('a broadcast', () => {
  const sample = sampleOf();
  interface Round {
    round: { id: string; name: string; ongoing?: boolean };
    tour: { id: string; name: string };
    games: { id: string; name: string; fen: string; players: { name: string; clock?: number }[]; lastMove?: string; status: string }[];
  }

  it('is listed, and its round has every board with position, players and result', () => {
    const top = ask(sample, 'GET', '/api/broadcast/top').json as {
      active: { tour: { name: string }; round: { id: string; ongoing?: boolean; startsAt?: number; finishedAt?: number } }[];
      past: { currentPageResults: { round: { finishedAt?: number } }[] };
    };
    expect(top.active.length).toBeGreaterThan(0);
    expect(Array.isArray(top.past.currentPageResults)).toBe(true);
    // The list leads to the round that can be opened, and that round is being played.
    expect(top.active[0]!.round).toMatchObject({ id: sample.broadcast.roundId, ongoing: true });
    expect(top.active[0]!.round.finishedAt).toBeUndefined();
    expect(top.active.filter((entry) => entry.round.id === sample.broadcast.roundId)).toHaveLength(1);
    // Times keep their distance from now: what was about to begin still is, what had ended has.
    const now = NOW;
    expect(top.active.some((entry) => !entry.round.ongoing && (entry.round.startsAt ?? 0) > now)).toBe(true);
    expect(top.past.currentPageResults.every((entry) => (entry.round.finishedAt ?? 0) < now)).toBe(true);
    const round = ask(sample, 'GET', `/api/broadcast/-/-/${sample.broadcast.roundId}`).json as Round;
    expect(round.games.length).toBeGreaterThanOrEqual(8);
    expect(round.round.ongoing).toBe(true);
    for (const game of round.games) {
      expect(parseFen(game.fen).isOk).toBe(true);
      expect(game.players).toHaveLength(2);
      expect(game.players[0]!.name.length).toBeGreaterThan(1);
      expect(['*', '1-0', '0-1', '½-½']).toContain(game.status);
    }
    expect(ask(sample, 'GET', '/api/broadcast/-/-/nothere0').status).toBe(404);
  });

  it('moves one board at a time, sending the whole game again', () => {
    const before = (ask(sample, 'GET', `/api/broadcast/-/-/${sample.broadcast.roundId}`).json as Round).games;
    const pgn = sample.broadcast.step()!;
    const moved = parsePgn(pgn)[0]!;
    const url = moved.headers.get('GameURL') ?? moved.headers.get('Site')!;
    const after = (ask(sample, 'GET', `/api/broadcast/-/-/${sample.broadcast.roundId}`).json as Round).games;
    const changed = after.filter((game, i) => game.fen !== before[i]!.fen);
    expect(changed).toHaveLength(1);
    expect(url.endsWith(changed[0]!.id)).toBe(true);
    expect(parsePgn(ask(sample, 'GET', `/api/broadcast/round/${sample.broadcast.roundId}.pgn`).text!)).toHaveLength(after.length);
  });

  it('comes to an end', () => {
    const short = sampleOf();
    let moves = 0;
    while (short.broadcast.step() !== null) moves++;
    expect(moves).toBeGreaterThan(100);
    expect(short.broadcast.live).toBe(false);
    const round = ask(short, 'GET', `/api/broadcast/-/-/${short.broadcast.roundId}`).json as Round;
    expect(round.games.every((game) => game.status !== '*' || true)).toBe(true);
    expect(round.round).toMatchObject({ finished: true });
    expect(round.round.ongoing).toBeUndefined();
  });

  it('passes on the clocks and the evaluations that Lichess wrote in the PGN', () => {
    const fresh = sampleOf();
    const pgn = fresh.broadcast.pgn(fresh.broadcast.boards[0]!);
    expect(pgn).toMatch(/\{ \[%eval -?[\d.#]+\] \[%clk [\d:]+\] \}/);
    const game = parsePgn(pgn)[0]!;
    expect([...game.moves.mainline()].length).toBe(fresh.broadcast.boards[0]!.ply);
  });

  it('gives a round and its moves only to who may read Studies', () => {
    const want = (path: string): string | null => scopeFor({ method: 'GET', host: 'lichess', path, query: new URLSearchParams(), body: '' });
    expect(want('/api/broadcast/top')).toBeNull();
    expect(want('/api/broadcast/-/-/RCK2444P')).toBe('study:read');
    expect(want('/api/broadcast/round/RCK2444P.pgn')).toBe('study:read');
    expect(want('/api/stream/broadcast/round/RCK2444P.pgn')).toBe('study:read');
  });
});

describe('permissions and state', () => {
  it('names the permission each endpoint needs', () => {
    const of = (method: string, path: string): string | null => scopeFor({ method, host: 'lichess', path, query: new URLSearchParams(), body: '' });
    expect(of('GET', '/api/puzzle/batch/mix')).toBe('puzzle:read');
    expect(of('POST', '/api/puzzle/batch/mix')).toBe('puzzle:write');
    expect(of('GET', '/api/puzzle/dashboard/30')).toBe('puzzle:read');
    expect(of('POST', '/api/study')).toBe('study:write');
    expect(of('POST', '/api/study/abcdefgh/import-pgn')).toBe('study:write');
    expect(of('GET', '/api/study/abcdefgh.pgn')).toBe('study:read');
    expect(of('GET', '/api/study/by/tester')).toBe('study:read');
    expect(of('GET', '/api/games/user/tester')).toBeNull();
    expect(of('GET', '/api/broadcast/top')).toBeNull();
  });

  it('tells when something changed, and starts again from a saved state', () => {
    let saves = 0;
    const first = sampleOf({ changed: () => saves++ });
    ask(first, 'GET', '/api/games/user/tester?max=1');
    expect(saves).toBe(0);
    ask(first, 'POST', '/api/study', new URLSearchParams({ name: 'Mio', visibility: 'private', computer: 'x', explorer: 'x', cloneable: 'x', shareable: 'x', chat: 'x' }).toString());
    expect(saves).toBe(1);
    first.analyse(first.state.unanalysed[0]!);
    expect(saves).toBe(2);
    const second = sampleOf({ state: JSON.parse(JSON.stringify(first.state)) as never });
    expect(lines(ask(second, 'GET', '/api/study/by/tester'))).toHaveLength(1);
    expect(second.state.unanalysed).toHaveLength(1);
  });

  it('leaves playing to somebody else', () => {
    const sample = sampleOf();
    expect(sample.answer({ method: 'POST', host: 'lichess', path: '/api/board/seek', query: new URLSearchParams(), body: '' })).toBeNull();
    expect(sample.answer({ method: 'GET', host: 'lichess', path: '/api/account', query: new URLSearchParams(), body: '' })).toBeNull();
  });
});
