/**
 * A broadcast round recorded from Lichess and played again as if it were
 * live: every game starts part of the way in, and one move at a time is
 * added. The stream sends the whole PGN of a game whenever it moves, as the
 * real one does.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parsePgn } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';

import recorded from '../sample/broadcast.json';
import { json, notFound, type SampleAnswer } from './types';

interface RecordedGame {
  id: string;
  name: string;
  players?: { name?: string; title?: string; rating?: number; fideId?: number; fed?: string; clock?: number }[];
}
interface RecordedRound {
  id: string;
  startsAt?: number;
  finishedAt?: number;
  finished?: boolean;
  ongoing?: boolean;
  [key: string]: unknown;
}
interface RecordedEntry {
  tour: { id: string; [key: string]: unknown };
  round: RecordedRound;
  group?: string;
}
const DATA = recorded as unknown as {
  top: { active: RecordedEntry[]; upcoming?: RecordedEntry[]; past: { currentPageResults: RecordedEntry[]; [key: string]: unknown } };
  round: { round: RecordedRound; tour: { id: string; [key: string]: unknown }; games: RecordedGame[]; [key: string]: unknown };
  pgn: string[];
};
/** The moment the list was recorded: the round kept here had just ended. Every time of the list is told from "now" by the same distance. */
const RECORDED_AT = DATA.round.round.finishedAt ?? DATA.round.round.startsAt ?? 0;

interface Board {
  readonly id: string;
  readonly tags: [string, string][];
  readonly result: string;
  readonly moves: { san: string; clock?: string; eval?: string }[];
  /** How many moves have been "played" so far. */
  ply: number;
}

function read(text: string): Board | null {
  const game = parsePgn(text)[0];
  if (!game) return null;
  const tags = [...game.headers.entries()];
  const url = game.headers.get('GameURL') ?? game.headers.get('Site') ?? '';
  const moves: Board['moves'] = [];
  for (const node of game.moves.mainline()) {
    const comment = (node.comments ?? []).join(' ');
    const clock = /\[%clk ([\d:.]+)\]/.exec(comment)?.[1];
    // Lichess's own evaluation, where the recorded PGN carries it: it is passed on as it is.
    const evaluation = /\[%eval ([^\]]+)\]/.exec(comment)?.[1];
    moves.push({ san: node.san, ...(clock ? { clock } : {}), ...(evaluation ? { eval: evaluation } : {}) });
  }
  return { id: url.split('/').pop() ?? '', tags, result: game.headers.get('Result') ?? '*', moves, ply: 0 };
}

const seconds = (clock: string | undefined): number | undefined => {
  if (!clock) return undefined;
  const parts = clock.split(':').map(Number);
  return parts.reduce((total, part) => total * 60 + part, 0);
};

export class SampleBroadcast {
  readonly boards: Board[];
  private turn = 0;

  constructor(private readonly now: () => number = () => Date.now()) {
    this.boards = DATA.pgn.map(read).filter((board): board is Board => board !== null && board.moves.length > 0);
    this.reset();
  }

  get roundId(): string {
    return DATA.round.round.id;
  }

  /** Every game back to where the "live" round begins. */
  reset(): void {
    this.boards.forEach((board, i) => {
      board.ply = Math.min(board.moves.length, Math.max(6, Math.floor(board.moves.length * (0.3 + 0.03 * (i % 7)))));
    });
    this.turn = 0;
  }

  get live(): boolean {
    return this.boards.some((board) => board.ply < board.moves.length);
  }

  /** The PGN of a game as far as it has been played. */
  pgn(board: Board): string {
    const over = board.ply >= board.moves.length;
    const result = over ? board.result : '*';
    const tags = board.tags.map(([name, value]) => `[${name} "${name === 'Result' ? result : value}"]`).join('\n');
    let text = '';
    board.moves.slice(0, board.ply).forEach((move, i) => {
      const notes = [move.eval ? `[%eval ${move.eval}]` : '', move.clock ? `[%clk ${move.clock}]` : ''].filter(Boolean).join(' ');
      text += `${i % 2 === 0 ? `${i / 2 + 1}. ` : `${(i - 1) / 2 + 1}... `}${move.san} ${notes ? `{ ${notes} } ` : ''}`;
    });
    return `${tags}\n\n${text}${result}\n`;
  }

  /** One more move on one of the boards: the PGN to send, or null when the round is over. */
  step(): string | null {
    for (let tries = 0; tries < this.boards.length; tries++) {
      const board = this.boards[this.turn++ % this.boards.length]!;
      if (board.ply >= board.moves.length) continue;
      board.ply++;
      return this.pgn(board);
    }
    return null;
  }

  /** The recorded round as it is "now": being played until its last move, then over. Its times keep their distance from the present. */
  private roundInfo(): RecordedRound {
    const shift = this.now() - RECORDED_AT;
    const { finished: _finished, finishedAt: _finishedAt, ongoing: _ongoing, ...round } = DATA.round.round;
    const startsAt = round.startsAt === undefined ? {} : { startsAt: round.startsAt + shift };
    return this.live ? { ...round, ...startsAt, ongoing: true } : { ...round, ...startsAt, finished: true, finishedAt: this.now() };
  }

  /**
   * `GET /api/broadcast/top`: the list as it was recorded, with two changes.
   * The tournament kept here shows the round that can be opened, and every
   * time is moved by the same amount, so that what was about to begin still is.
   */
  top(): SampleAnswer {
    const shift = this.now() - RECORDED_AT;
    const moved = (entry: RecordedEntry): RecordedEntry => ({
      ...entry,
      round: {
        ...entry.round,
        ...(entry.round.startsAt === undefined ? {} : { startsAt: entry.round.startsAt + shift }),
        ...(entry.round.finishedAt === undefined ? {} : { finishedAt: entry.round.finishedAt + shift }),
      },
    });
    const here = (entry: RecordedEntry): boolean => entry.tour.id === DATA.round.tour.id;
    const listed = DATA.top.active.find(here);
    const mine: RecordedEntry = { ...(listed?.group ? { group: listed.group } : {}), tour: listed?.tour ?? DATA.round.tour, round: this.roundInfo() };
    return json({
      ...DATA.top,
      active: [mine, ...DATA.top.active.filter((entry) => !here(entry)).map(moved)],
      past: { ...DATA.top.past, currentPageResults: DATA.top.past.currentPageResults.filter((entry) => !here(entry)).map(moved) },
    });
  }

  /** `GET /api/broadcast/{tour}/{round}/{roundId}` */
  round(id: string): SampleAnswer {
    if (id !== this.roundId) return notFound();
    const games = this.boards.map((board) => {
      const pos = Chess.default();
      let lastMove = '';
      for (const move of board.moves.slice(0, board.ply)) {
        const parsed = parseSan(pos, move.san);
        if (!parsed) break;
        lastMove = makeUci(parsed);
        pos.play(parsed);
      }
      const known = DATA.round.games.find((game) => game.id === board.id);
      const tag = (name: string): string | undefined => board.tags.find(([key]) => key === name)?.[1];
      const clockOf = (side: 0 | 1): number | undefined => {
        // The last clock of that side among the moves played so far, in centiseconds.
        for (let i = board.ply - 1; i >= 0; i--) if (i % 2 === side) return seconds(board.moves[i]!.clock) === undefined ? undefined : seconds(board.moves[i]!.clock)! * 100;
        return undefined;
      };
      const player = (side: 0 | 1): Record<string, unknown> => {
        const color = side === 0 ? 'White' : 'Black';
        const base = known?.players?.[side] ?? {};
        const { clock: _recorded, ...rest } = base;
        const clock = clockOf(side);
        return { name: tag(color) ?? rest.name ?? '?', ...rest, ...(clock !== undefined ? { clock } : {}) };
      };
      const over = board.ply >= board.moves.length;
      return {
        id: board.id,
        name: known?.name ?? `${tag('White')} - ${tag('Black')}`,
        fen: makeFen(pos.toSetup()),
        players: [player(0), player(1)],
        ...(lastMove ? { lastMove } : {}),
        ...(pos.isCheckmate() ? { check: '#' } : pos.isCheck() ? { check: '+' } : {}),
        status: over ? board.result.replace('1/2-1/2', '½-½') : '*',
      };
    });
    return json({ ...DATA.round, round: this.roundInfo(), games });
  }

  /** `GET /api/broadcast/round/{roundId}.pgn` */
  roundPgn(id: string): SampleAnswer {
    if (id !== this.roundId) return notFound();
    return { status: 200, text: this.boards.map((board) => this.pgn(board)).join('\n\n'), type: 'application/x-chess-pgn' };
  }
}
