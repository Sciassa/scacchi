/**
 * The sentence shown for a judged move. Every word comes from the data of
 * Lichess (its judgment, its two evaluations, its best move) or from the
 * rules of the game; `sentence.test.ts` reads the sentences back and checks
 * each number and each move against the data, for every game of the sample.
 *
 * No causes, no plans, no intentions: only what was, what is, and what
 * Lichess would have played.
 */
import type { Chess } from 'chessops/chess';
import type { Move, Role } from 'chessops/types';
import { isNormal } from 'chessops/types';
import { makeSquare } from 'chessops/util';

import { toItalian } from '../board/notation';
import type { Color, Praise } from './game';
import { seenBy, type Eval, type Judgment, type Severity } from './reading';

/** Where somebody stands according to an evaluation of Lichess, in words' terms. */
export type Standing =
  | { readonly kind: 'level' }
  | { readonly kind: 'ahead' | 'behind'; readonly pawns: number }
  /** Mate in `moves`: `mating` for who has it, `mated` for who suffers it. */
  | { readonly kind: 'mating' | 'mated'; readonly moves: number };

/** Below half a pawn the position is called level. */
export const LEVEL_BELOW = 50;

export function standing(value: Eval | null): Standing | null {
  if (value === null) return null;
  if ('mate' in value) return { kind: value.mate > 0 ? 'mating' : 'mated', moves: Math.abs(value.mate) };
  if (Math.abs(value.cp) < LEVEL_BELOW) return { kind: 'level' };
  return { kind: value.cp > 0 ? 'ahead' : 'behind', pawns: Math.round(Math.abs(value.cp) / 100) };
}

const NUMBERS = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci'];
/** Whole pawns are said up to ten; past that, "più di dieci". */
const said = (pawns: number): number => Math.min(11, pawns);
/** "circa un pedone", "circa quattro pedoni", "più di dieci pedoni". */
const about = (pawns: number): string => (pawns > 10 ? pawnsInWords(pawns) : `circa ${pawnsInWords(pawns)}`);
/** "un pedone", "quattro pedoni", "più di dieci pedoni". */
export function pawnsInWords(pawns: number): string {
  if (pawns > 10) return 'più di dieci pedoni';
  return pawns === 1 ? 'un pedone' : `${NUMBERS[pawns]} pedoni`;
}
/** The same without the noun, for the second mention: "uno", "quattro", "più di dieci". */
const countInWords = (pawns: number): string => (pawns > 10 ? 'più di dieci' : NUMBERS[pawns]!);

export const SEVERITY_LABEL: Readonly<Record<Severity, string>> = { inacc: 'Imprecisione', mistake: 'Errore', blunder: 'Errore grave' };

const was = (s: Standing): string => {
  switch (s.kind) {
    case 'level':
      return 'La posizione era pari';
    case 'ahead':
      return `Eri in vantaggio di ${about(s.pawns)}`;
    case 'behind':
      return `Eri sotto di ${about(s.pawns)}`;
    case 'mating':
      return `Avevi matto in ${s.moves}`;
    case 'mated':
      return `L’avversario aveva matto in ${s.moves}`;
  }
};
const is = (s: Standing, short: boolean): string => {
  switch (s.kind) {
    case 'level':
      return 'ora la posizione è pari';
    case 'ahead':
      return `ora sei in vantaggio di ${short ? countInWords(s.pawns) : pawnsInWords(s.pawns)}`;
    case 'behind':
      return `ora sei sotto di ${short ? countInWords(s.pawns) : pawnsInWords(s.pawns)}`;
    case 'mating':
      return `ora hai matto in ${s.moves}`;
    case 'mated':
      return `ora l’avversario ha matto in ${s.moves}`;
  }
};

/** What changed, for the owner of the game: "Eri in vantaggio di circa un pedone, ora sei sotto di quattro." */
export function change(before: Standing | null, after: Standing | null): string {
  if (!after) return before ? `${was(before)}.` : '';
  if (!before) {
    const text = is(after, false);
    return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
  }
  if (before.kind === after.kind) {
    if (before.kind === 'level') return 'La posizione resta circa pari.';
    if (before.kind === 'ahead' && after.kind === 'ahead') {
      return said(before.pawns) === said(after.pawns) ? `Resti in vantaggio di ${about(after.pawns)}.` : `${was(before)}, ora di ${countInWords(after.pawns)}.`;
    }
    if (before.kind === 'behind' && after.kind === 'behind') {
      return said(before.pawns) === said(after.pawns) ? `Resti sotto di ${about(after.pawns)}.` : `${was(before)}, ora di ${countInWords(after.pawns)}.`;
    }
    if ((before.kind === 'mating' || before.kind === 'mated') && 'moves' in after) {
      return before.moves === after.moves ? `${was(before)}.` : `${was(before)}, ora in ${after.moves}.`;
    }
  }
  const pawnsSaid = before.kind === 'ahead' || before.kind === 'behind';
  return `${was(before)}, ${is(after, pawnsSaid)}.`;
}

export interface Sentence {
  /** "Errore grave" or "Errore grave dell’avversario". */
  readonly label: string;
  /** The change of the standing; empty when Lichess gave no evaluation to compare. */
  readonly change: string;
  /** "Lichess giocava Ae7.", or "Stockfish giocava Ae7." when the analysis is the engine's. */
  readonly instead: string;
  /** The three together, as one paragraph. */
  readonly text: string;
  /** What the sentence states, for whoever wants to check it against the data. */
  readonly facts: { readonly before: Standing | null; readonly after: Standing | null; readonly best: string };
}

/** The sentence for a judged move, told to the player of `me`. `source` is whose judgment it is: Lichess, or the engine in this browser. */
export function sentenceFor(judgment: Judgment, me: Color, source: 'Lichess' | 'Stockfish' = 'Lichess'): Sentence {
  const before = standing(seenBy(judgment.before, me));
  const after = standing(seenBy(judgment.after, me));
  const label = judgment.color === me ? SEVERITY_LABEL[judgment.severity] : `${SEVERITY_LABEL[judgment.severity]} dell’avversario`;
  const changed = change(before, after);
  const best = toItalian(judgment.bestSan);
  const instead = `${source} giocava ${best}.`;
  return { label, change: changed, instead, text: [`${label}.`, changed, instead].filter(Boolean).join(' '), facts: { before, after, best } };
}

/* ---------- what happens in a move, by the rules alone ---------- */

const PIECE: Readonly<Record<Role, string>> = { pawn: 'il pedone', knight: 'il cavallo', bishop: 'l’alfiere', rook: 'la torre', queen: 'la donna', king: 'il re' };
const TO: Readonly<Record<Role, string>> = { pawn: 'pedone', knight: 'cavallo', bishop: 'alfiere', rook: 'torre', queen: 'donna', king: 're' };
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

/**
 * What a move does, as anybody can see on the board: which piece goes
 * where, what it takes, whether it gives check or mate. `pos` is the
 * position before the move and is not changed.
 */
export function describeMove(pos: Chess, move: Move): string {
  if (!isNormal(move)) return '';
  const piece = pos.board.get(move.from);
  if (!piece) return '';
  const after = pos.clone();
  after.play(move);
  const ending = after.isCheckmate() ? ' Scacco matto.' : after.isCheck() ? ' Scacco.' : after.isStalemate() ? ' Stallo.' : '';

  const target = pos.board.get(move.to);
  if (piece.role === 'king' && target?.color === piece.color) return `${move.to > move.from ? 'Arrocco corto' : 'Arrocco lungo'}.${ending}`;
  if (piece.role === 'king' && Math.abs((move.to & 7) - (move.from & 7)) === 2) return `${(move.to & 7) > (move.from & 7) ? 'Arrocco corto' : 'Arrocco lungo'}.${ending}`;

  const square = makeSquare(move.to);
  const enPassant = piece.role === 'pawn' && !target && (move.from & 7) !== (move.to & 7);
  const action = enPassant ? `prende en passant in ${square}` : target ? `prende ${PIECE[target.role]} in ${square}` : `va in ${square}`;
  const promotion = move.promotion ? ` e diventa ${TO[move.promotion]}` : '';
  return `${capital(PIECE[piece.role])} ${action}${promotion}.${ending}`;
}

const OFFERED: Readonly<Record<string, string>> = { N: 'il Cavallo', B: 'l’Alfiere', R: 'la Torre', Q: 'la Donna' };

/**
 * The sentence for a label Lichess does not give. These are always the
 * engine's, also in a game Lichess analysed, and the sentence says so. What
 * it tells can be checked: which piece went where it can be taken (the rules
 * of the game), which move the engine put first, and how far its second
 * choice was. `san` is the move, in English SAN.
 */
export function praiseSentence(praise: Praise, san: string): string {
  const first = 'È la prima scelta di Stockfish.';
  if (praise.kind === 'brilliant') {
    const piece = OFFERED[san[0] ?? ''];
    const square = /([a-h][1-8])(?:=[NBRQ])?[+#]?$/.exec(san)?.[1];
    const offer = piece && square ? `Offre ${piece} in ${square}. ` : '';
    return offer + (praise.first ? first : 'Per Stockfish è a meno di 2 punti dalla sua prima scelta.');
  }
  if (praise.kind === 'great' && praise.second !== undefined && praise.gap !== undefined) {
    return `${first} La seconda, ${toItalian(praise.second)}, vale ${praise.gap} punti di probabilità di vittoria in meno.`;
  }
  return first;
}
