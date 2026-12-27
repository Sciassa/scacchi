/**
 * What Stockfish says, read into what the app keeps. The engine speaks UCI
 * over lines of text: `info ... score cp 31 ... pv e2e4 e7e5` while it
 * thinks, `bestmove e2e4` when it has finished. Scores are for the side to
 * move; here they become White's, as Lichess exports them.
 */
import type { Color } from '../review/game';

import type { Eval } from './judge';

/** One line of play the engine found, best first. */
export interface Choice {
  /** For White. */
  readonly eval: Eval;
  /** UCI moves; the first is the choice itself. Castling as the king's own move (`e1g1`). */
  readonly line: readonly string[];
}

/** What the engine found in a position. */
export interface Found {
  /** The first choice, for White. */
  readonly eval: Eval;
  readonly best: string;
  readonly line: readonly string[];
  readonly depth: number;
  /** How many nodes were asked for. */
  readonly nodes: number;
  /** The second and third choices, when more than one line was asked for. */
  readonly others?: readonly Choice[];
}

interface Info {
  readonly depth: number;
  readonly multipv: number;
  readonly score: Eval;
  /** `upperbound` or `lowerbound`: a search cut short, not a score to keep. */
  readonly bound: boolean;
  readonly pv: readonly string[];
}

/** Reads an `info` line that carries a score and a line of play; null for any other. */
export function readInfo(text: string): Info | null {
  if (!text.startsWith('info ')) return null;
  const words = text.split(/\s+/);
  let depth = 0;
  let multipv = 1;
  let score: Eval | null = null;
  let bound = false;
  let pv: string[] = [];
  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    if (word === 'depth') depth = Number(words[++i]);
    else if (word === 'multipv') multipv = Number(words[++i]);
    else if (word === 'score') {
      const kind = words[++i];
      const value = Number(words[++i]);
      if (!Number.isFinite(value)) return null;
      score = kind === 'mate' ? { mate: value } : kind === 'cp' ? { cp: value } : null;
    } else if (word === 'upperbound' || word === 'lowerbound') bound = true;
    else if (word === 'pv') {
      pv = words.slice(i + 1);
      break;
    }
  }
  if (!score || pv.length === 0 || !Number.isFinite(depth)) return null;
  return { depth, multipv, score, bound, pv };
}

/** `bestmove e2e4 ponder e7e5` → `e2e4`; null when there is no move (`(none)`) or it is another line. */
export function readBest(text: string): string | null {
  const found = /^bestmove (\S+)/.exec(text);
  return found && found[1] !== '(none)' ? found[1]! : null;
}

const forWhite = (score: Eval, turn: Color): Eval => {
  if (turn === 'white') return score;
  return 'mate' in score ? { mate: -score.mate } : { cp: -score.cp };
};

/**
 * Collects the lines of one search and gives the answer at `bestmove`.
 * For each line asked for it keeps the deepest exact score: a search stopped
 * by the node limit often ends on a bound, which says only "less than this".
 */
export function collector(turn: Color, nodes: number): { take(text: string): Found | null | undefined } {
  const exact = new Map<number, Info>();
  const any = new Map<number, Info>();
  return {
    /** Undefined while the search goes on; the answer, or null for no move, at `bestmove`. */
    take(text) {
      const info = readInfo(text);
      if (info) {
        any.set(info.multipv, info);
        if (!info.bound) exact.set(info.multipv, info);
        return undefined;
      }
      if (!text.startsWith('bestmove')) return undefined;
      const best = readBest(text);
      const first = exact.get(1) ?? any.get(1);
      if (!best || !first) return null;
      // The move the engine would play is the answer. If the last exact line is of another move
      // (the choice changed in the search that was cut short), the line is that of the last one seen.
      const told = first.pv[0] === best ? first : any.get(1)?.pv[0] === best ? any.get(1)! : null;
      const others: Choice[] = [];
      for (let n = 2; ; n++) {
        const other = exact.get(n) ?? any.get(n);
        if (!other) break;
        others.push({ eval: forWhite(other.score, turn), line: other.pv });
      }
      return {
        eval: forWhite(first.score, turn),
        best,
        line: told ? told.pv : [best],
        depth: first.depth,
        nodes,
        ...(others.length > 0 ? { others } : {}),
      };
    },
  };
}

/** The commands for one search. */
export function searchCommands(fen: string, nodes: number, lines: number): string[] {
  return [`setoption name MultiPV value ${lines}`, `position fen ${fen}`, `go nodes ${nodes}`];
}
