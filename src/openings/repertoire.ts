/**
 * The repertoire: lines of moves kept in a private Study on Lichess, one
 * Study per colour. The Study is the truth; here it is read (chapters, with
 * their variations, become lines) and what to write is decided, without
 * ever taking anything away.
 */
import { parsePgn, startingPosition, type Node, type PgnNodeData } from 'chessops/pgn';
import { makeSan, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import { Chess } from 'chessops/chess';

import { moveNumber, toItalian } from '../board/notation';

export type Color = 'white' | 'black';
export const COLOR_NAME: Readonly<Record<Color, string>> = { white: 'Bianco', black: 'Nero' };

/** A study of Lichess holds at most 64 chapters. */
export const CHAPTERS_MAX = 64;
/** A chapter full of variations is still read, up to here. */
const LINES_MAX = 400;

export interface Line {
  /** The moves in UCI, joined by spaces: the same line has the same id wherever it is written. */
  readonly id: string;
  readonly ucis: readonly string[];
  /** In English notation, as a PGN wants them. */
  readonly sans: readonly string[];
}

export interface Chapter {
  readonly id: string;
  readonly name: string;
  readonly lines: readonly Line[];
}

/** The name of the Study that holds the repertoire of a colour: how it is found again from another browser. */
export const studyName = (color: Color): string => `Scacchi: repertorio ${COLOR_NAME[color]}`;

/** A line from its moves in UCI, from the starting position. Null if a move is not legal. */
export function lineOf(ucis: readonly string[]): Line | null {
  const pos = Chess.default();
  const sans: string[] = [];
  for (const uci of ucis) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) return null;
    sans.push(makeSan(pos, move));
    pos.play(move);
  }
  return { id: ucis.join(' '), ucis: [...ucis], sans };
}

/** Every way from the first move to a last one, variations included. */
function linesIn(root: Node<PgnNodeData>, start: Chess): Line[] {
  const lines: Line[] = [];
  const walk = (node: Node<PgnNodeData>, pos: Chess, ucis: string[], sans: string[]): void => {
    if (lines.length >= LINES_MAX) return;
    let went = false;
    for (const child of node.children) {
      const move = parseSan(pos, child.data.san);
      if (!move) continue;
      const next = pos.clone();
      const san = makeSan(pos, move);
      next.play(move);
      went = true;
      walk(child, next, [...ucis, makeUci(move)], [...sans, san]);
    }
    if (!went && ucis.length > 0) lines.push({ id: ucis.join(' '), ucis, sans });
  };
  walk(root, start, [], []);
  return lines;
}

/**
 * The chapters of a Study, from the PGN Lichess exports. The id of a chapter
 * is the end of its `ChapterURL`. A chapter that does not start from the
 * initial position is not a line of the repertoire: it is kept, with no lines.
 */
export function readStudy(pgn: string): Chapter[] {
  const chapters: Chapter[] = [];
  for (const game of parsePgn(pgn)) {
    const url = game.headers.get('ChapterURL') ?? game.headers.get('Site') ?? '';
    const id = /\/([A-Za-z0-9]{8})\/?$/.exec(url)?.[1];
    if (!id) continue;
    const name = game.headers.get('ChapterName') ?? game.headers.get('Event') ?? '';
    const from = game.headers.has('FEN') ? null : startingPosition(game.headers).unwrap(
      (pos) => (pos instanceof Chess ? pos : null),
      () => null,
    );
    chapters.push({ id, name, lines: from ? linesIn(game.moves, from) : [] });
  }
  return chapters;
}

/** Every line of the repertoire, once. */
export function allLines(chapters: readonly Chapter[]): Line[] {
  const seen: Record<string, Line> = {};
  for (const chapter of chapters) for (const line of chapter.lines) seen[line.id] ??= line;
  return Object.values(seen);
}

const startsWith = (line: readonly string[], start: readonly string[]): boolean => start.length <= line.length && start.every((uci, i) => line[i] === uci);

/** Is this way already in the repertoire, as a line or as the beginning of one? */
export const holds = (lines: readonly Line[], ucis: readonly string[]): boolean => lines.some((line) => startsWith(line.ucis, ucis));

/** The moves the repertoire knows after a way, each once. */
export function continuations(lines: readonly Line[], path: readonly string[]): string[] {
  const next: string[] = [];
  for (const line of lines) {
    const uci = line.ucis[path.length];
    if (uci !== undefined && startsWith(line.ucis, path) && !next.includes(uci)) next.push(uci);
  }
  return next;
}

/** Is the way itself in the repertoire, up to here? */
export const onBook = (lines: readonly Line[], path: readonly string[]): boolean => path.length === 0 || holds(lines, path);

export interface Change {
  /** On Lichess and not in the copy here. */
  readonly added: readonly Line[];
  /** In the copy here and no longer on Lichess. */
  readonly gone: readonly Line[];
}

/** What changed on Lichess since the copy was taken. */
export function changes(copy: readonly Chapter[], study: readonly Chapter[]): Change {
  const before = allLines(copy);
  const now = allLines(study);
  return { added: now.filter((line) => !before.some((old) => old.id === line.id)), gone: before.filter((line) => !now.some((fresh) => fresh.id === line.id)) };
}

export const changed = (change: Change): boolean => change.added.length > 0 || change.gone.length > 0;

/** The moves of a line as a PGN: "1. e4 e5 2. Nf3 *". */
export function pgnOf(sans: readonly string[]): string {
  const parts: string[] = [];
  sans.forEach((san, i) => parts.push(i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san));
  return `${parts.join(' ')}${parts.length > 0 ? ' ' : ''}*`;
}

/** The moves of a line as they are read here: "1. e4 e5 2. Cf3". */
export function movesText(sans: readonly string[], from = 0): string {
  return sans
    .map((san, i) => (i % 2 === 0 || i === from ? `${moveNumber(i + 1)}${toItalian(san)}` : toItalian(san)))
    .slice(from)
    .join(' ');
}

export type Write =
  /** Nothing to write: the way is already there. */
  | { readonly kind: 'already' }
  /** A chapter with this one line shorter: its moves are replaced with the longer line. Nothing is lost. */
  | { readonly kind: 'extend'; readonly chapterId: string; readonly pgn: string }
  | { readonly kind: 'add'; readonly name: string; readonly pgn: string }
  /** No room for a new chapter. */
  | { readonly kind: 'full' };

/**
 * How a new line is written into the Study as it is now. A chapter is
 * rewritten only when it holds nothing but the beginning of the new line
 * (or nothing at all): a chapter with variations is never touched.
 */
export function planWrite(chapters: readonly Chapter[], line: Line, name: string): Write {
  if (holds(allLines(chapters), line.ucis)) return { kind: 'already' };
  let longest: Chapter | null = null;
  for (const chapter of chapters) {
    if (chapter.lines.length > 1) continue;
    const own = chapter.lines[0]?.ucis ?? [];
    // An empty chapter is taken only if it is the one Lichess makes with a new study.
    if (own.length === 0 && !/^Chapter 1$|^Capitolo 1$/.test(chapter.name)) continue;
    if (!startsWith(line.ucis, own)) continue;
    if (!longest || own.length > (longest.lines[0]?.ucis.length ?? 0)) longest = chapter;
  }
  if (longest) return { kind: 'extend', chapterId: longest.id, pgn: pgnOf(line.sans) };
  if (chapters.length >= CHAPTERS_MAX) return { kind: 'full' };
  return { kind: 'add', name: name.slice(0, 100), pgn: pgnOf(line.sans) };
}

/** The Study after a write, as it will read: used for the copy kept here until Lichess is read again. */
export function written(chapters: readonly Chapter[], write: Write, line: Line, newId: string): Chapter[] {
  if (write.kind === 'extend') return chapters.map((chapter) => (chapter.id === write.chapterId ? { ...chapter, lines: [line] } : chapter));
  if (write.kind === 'add') return [...chapters, { id: newId, name: write.name, lines: [line] }];
  return [...chapters];
}

/** Does a line ask anything of who plays `color`? */
export const asks = (line: Line, color: Color): boolean => line.ucis.length >= (color === 'white' ? 1 : 2);
