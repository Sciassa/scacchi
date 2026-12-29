/**
 * The words under a move. They say who is ahead, by how much, with the value
 * of the analysis, and what was better: nothing that is not in the data.
 * `sentence.test.ts` reads every sentence back against the data, for every
 * game of the sample.
 *
 * The sign is always about the player the words are for: `+` they are
 * ahead, `−` the opponent is, whatever colour they play. Never two numbers
 * without words, never a count of pawns. No plans, no intentions: at most
 * one consequence, and only when the rules and the line of the engine show
 * it (`material.ts`).
 */
import type { Chess } from 'chessops/chess';
import type { Move, Role } from 'chessops/types';
import { isNormal } from 'chessops/types';
import { makeSquare } from 'chessops/util';

import { toItalian } from '../board/notation';
import { italianFamily } from '../openings/italian';
import type { Color, Praise } from './game';
import { seenBy, type Eval, type Judgment, type Severity, type Verdict } from './reading';

/** How large an advantage is called, by its value in pawns as it is written (one decimal). */
export type Band = 'slight' | 'plain' | 'clear' | 'decisive';

/** Where the player stands according to an evaluation seen from their side. */
export type Standing =
  | { readonly kind: 'level'; readonly cp: number }
  | { readonly kind: 'ahead' | 'behind'; readonly band: Band; readonly cp: number }
  /** Mate in `moves`: `mating` for who has it, `mated` for who suffers it. */
  | { readonly kind: 'mating' | 'mated'; readonly moves: number };

/** Under half a pawn the game is level; then slight to 1.5, plain to 3, clear to 6, decisive beyond. */
export const BANDS: readonly (readonly [number, Band])[] = [
  [1.5, 'slight'],
  [3, 'plain'],
  [6.05, 'clear'],
];
export const LEVEL_BELOW = 0.5;

/** The value as it is written: pawns with one decimal, without the sign. */
const written = (cp: number): number => Math.round(Math.abs(cp) / 10) / 10;

export function standing(value: Eval | null): Standing | null {
  if (value === null) return null;
  if ('mate' in value) return { kind: value.mate > 0 ? 'mating' : 'mated', moves: Math.abs(value.mate) };
  const pawns = written(value.cp);
  if (pawns < LEVEL_BELOW) return { kind: 'level', cp: value.cp };
  return { kind: value.cp > 0 ? 'ahead' : 'behind', band: BANDS.find(([below]) => pawns < below)?.[1] ?? 'decisive', cp: value.cp };
}

/** "+3,5", "−2,2", "0,0": centipawns seen from the player's side, as pawns. */
export function signed(cp: number): string {
  const pawns = written(cp);
  const text = pawns.toFixed(1).replace('.', ',');
  return pawns === 0 ? '0,0' : `${cp > 0 ? '+' : '−'}${text}`;
}

/** The same for any evaluation: a mate is "#3" for the player, "−#3" against. */
export function signedEval(value: Eval | null): string {
  if (value === null) return '';
  if ('mate' in value) return value.mate === 0 ? '#' : `${value.mate > 0 ? '' : '−'}#${Math.abs(value.mate)}`;
  return signed(value.cp);
}

/**
 * The standing of a game between two others, where no side is mine: the
 * colours by name, and the number without a sign. "pari (0,2)", "leggero
 * vantaggio del Bianco (0,8)", "il Nero ha matto in 3". `value` is seen from
 * White, as Lichess writes it.
 */
export function betweenColours(value: Eval): string {
  const s = standing(value)!;
  if ('moves' in s) return s.moves === 0 ? 'matto' : `il ${s.kind === 'mating' ? 'Bianco' : 'Nero'} ha matto in ${s.moves}`;
  const number = written(s.cp).toFixed(1).replace('.', ',');
  return s.kind === 'level' ? `pari (${number})` : `${LEAD[s.band]} del ${s.kind === 'ahead' ? 'Bianco' : 'Nero'} (${number})`;
}

const LEAD: Readonly<Record<Band, string>> = { slight: 'leggero vantaggio', plain: 'vantaggio', clear: 'netto vantaggio', decisive: 'vantaggio decisivo' };
const TRAIL: Readonly<Record<Band, string>> = { slight: 'leggero svantaggio', plain: 'svantaggio', clear: 'netto svantaggio', decisive: 'svantaggio decisivo' };

/** "netto vantaggio", "leggero svantaggio", "pari", "matto in 3": the standing in two words, without the number. */
export function inWords(s: Standing): string {
  switch (s.kind) {
    case 'level':
      return 'pari';
    case 'ahead':
      return LEAD[s.band];
    case 'behind':
      return TRAIL[s.band];
    default:
      return `matto in ${s.moves}`;
  }
}

const was = (s: Standing): string => {
  switch (s.kind) {
    case 'level':
      return 'La partita era pari';
    case 'ahead':
      return `Eri in ${LEAD[s.band]} (${signed(s.cp)})`;
    case 'behind':
      return `Eri in ${TRAIL[s.band]} (${signed(s.cp)})`;
    case 'mating':
      return `Avevi matto in ${s.moves}`;
    case 'mated':
      return `L’avversario aveva matto in ${s.moves}`;
  }
};
const now = (s: Standing): string => {
  switch (s.kind) {
    case 'level':
      return 'Ora la partita è pari';
    case 'ahead':
      return `Ora sei in ${LEAD[s.band]} (${signed(s.cp)})`;
    case 'behind':
      return `Ora è in ${LEAD[s.band]} l’avversario (${signed(s.cp)})`;
    case 'mating':
      return `Ora hai matto in ${s.moves}`;
    case 'mated':
      return `Così l’avversario ha matto in ${s.moves}`;
  }
};
const lower = (text: string): string => text[0]!.toLowerCase() + text.slice(1);

const sameBand = (a: Standing, b: Standing): boolean => a.kind === b.kind && (!('band' in a) || !('band' in b) || a.band === b.band);

/** Where the player stands after a move that changed little: "Resti in vantaggio (+1,8)", "La partita resta pari". */
export function stays(before: Standing | null, after: Standing): string {
  const same = before !== null && sameBand(before, after);
  switch (after.kind) {
    case 'level':
      return same ? 'La partita resta pari' : 'La partita è pari';
    case 'ahead':
      return `${same ? 'Resti' : 'Sei'} in ${LEAD[after.band]} (${signed(after.cp)})`;
    case 'behind':
      return `${same ? 'Resta' : 'È'} in ${LEAD[after.band]} l’avversario (${signed(after.cp)})`;
    case 'mating':
      return `Hai matto in ${after.moves}`;
    case 'mated':
      return `L’avversario ha matto in ${after.moves}`;
  }
}

/**
 * What an error of the player changed: "Eri in netto vantaggio (+3,5). Ora è
 * in vantaggio l’avversario (−2,2)."
 */
export function change(before: Standing | null, after: Standing | null): string {
  if (!after) return before ? `${was(before)}.` : '';
  if (!before) return `${now(after)}.`;
  if (before.kind === 'level' && after.kind === 'level') return `La partita resta pari, ma il tuo margine scende: da ${signed(before.cp)} a ${signed(after.cp)}.`;
  if (before.kind === 'ahead' && after.kind === 'ahead' && before.band === after.band) return `Resti in ${LEAD[after.band]}, ma meno di prima: da ${signed(before.cp)} a ${signed(after.cp)}.`;
  if (before.kind === 'behind' && after.kind === 'behind') return `Eri già in ${TRAIL[before.band]} (${signed(before.cp)}). Così lo diventi di più (${signed(after.cp)}).`;
  if (before.kind === 'behind' && after.kind === 'mated') return `Eri già in ${TRAIL[before.band]} (${signed(before.cp)}). ${now(after)}.`;
  return `${was(before)}. ${now(after)}.`;
}

/** What an error of the opponent changed, for the player: "L’avversario ha sbagliato: ora sei in vantaggio (+2,4)." */
export function gift(severity: Severity, before: Standing | null, after: Standing | null): string {
  const lead = severity === 'inacc' ? 'L’avversario è stato impreciso' : 'L’avversario ha sbagliato';
  if (!after) return `${lead}.`;
  switch (after.kind) {
    case 'level':
      return before?.kind === 'level' ? `${lead}: la partita resta pari, ma il tuo margine sale: da ${signed(before.cp)} a ${signed(after.cp)}.` : `${lead}: ora la partita è pari.`;
    case 'ahead':
      return before?.kind === 'ahead' && before.band === after.band ? `${lead}: resti in ${LEAD[after.band]}, più di prima: da ${signed(before.cp)} a ${signed(after.cp)}.` : `${lead}: ${lower(now(after))}.`;
    case 'behind':
      return `${lead}, ma resta in ${LEAD[after.band]} (${signed(after.cp)}).`;
    case 'mating':
      return `${lead}: ora hai matto in ${after.moves}.`;
    case 'mated':
      return `${lead}, ma ha ancora matto in ${after.moves}.`;
  }
}

export const SEVERITY_LABEL: Readonly<Record<Severity, string>> = { inacc: 'Imprecisione', mistake: 'Errore', blunder: 'Errore grave' };

/** One thing the move led to, counted on the board along the line of the engine (`material.ts`). */
export interface Consequence {
  /** What the move played costs: "un cavallo per un pedone". */
  readonly loses?: string | undefined;
  /** What the better move won: "una torre". */
  readonly gains?: string | undefined;
}

export interface Sentence {
  /** "Errore grave" or "Errore grave dell’avversario". */
  readonly label: string;
  /** What changed, with the values. */
  readonly change: string;
  /** "Così perdi una torre." ("Perdi una torre." after a sentence that says «così» already), when it can be counted; empty otherwise. */
  readonly why: string;
  /** "Meglio Af5." for a move of the player, "La migliore era Af5." for one of the opponent. */
  readonly instead: string;
  /** All of it, as one paragraph. */
  readonly text: string;
  /** What the sentence states, for whoever wants to check it against the data. */
  readonly facts: { readonly before: Standing | null; readonly after: Standing | null; readonly best: string };
}

/** The sentence for an error, told to the player of `me`. */
export function sentenceFor(judgment: Judgment, me: Color, consequence: Consequence = {}): Sentence {
  const before = standing(seenBy(judgment.before, me));
  const after = standing(seenBy(judgment.after, me));
  const mine = judgment.color === me;
  const label = mine ? SEVERITY_LABEL[judgment.severity] : `${SEVERITY_LABEL[judgment.severity]} dell’avversario`;
  const changed = mine ? change(before, after) : gift(judgment.severity, before, after);
  const best = toItalian(judgment.bestSan);
  // «Così lo diventi di più (−6,2). Così perdi una torre.» would say «così» twice: the second time the fact stands alone.
  const loses = consequence.loses ? `${mine ? 'perdi' : 'perde'} ${consequence.loses}.` : '';
  const why = !loses ? '' : changed.includes('Così ') ? loses[0]!.toUpperCase() + loses.slice(1) : `Così ${loses}`;
  const won = !why && consequence.gains ? `: vinceva ${consequence.gains}` : '';
  const instead = mine ? `Meglio ${best}${won}.` : `La migliore era ${best}${won}.`;
  return { label, change: changed, why, instead, text: [changed, why, instead].filter(Boolean).join(' '), facts: { before, after, best } };
}

/** "la Difesa Alekhine", "il Gambetto di Donna", "l’Apertura Inglese": a family with its article, or as it is when its first word is not known. */
const ARTICLES: Readonly<Record<string, string>> = {
  Difesa: 'la ',
  Partita: 'la ',
  Formazione: 'la ',
  Gambetto: 'il ',
  Controgambetto: 'il ',
  Sistema: 'il ',
  Apertura: 'l’',
  Attacco: 'l’',
  Indiana: 'l’',
  Orango: 'l’',
};
export function openingInWords(name: string): string {
  const family = italianFamily(name.split(':')[0]!.trim());
  const article = ARTICLES[family.split(' ')[0]!];
  return article ? `è ${article}${family}` : family;
}

/**
 * The words for a move that is not an error, told to the player of `me`.
 * `before` and `after` are for White. `better` is a move that was a little
 * better, in SAN, when one is known; `opening` the name Lichess gives.
 */
export function wordsFor(
  verdict: Verdict | null,
  mine: boolean,
  me: Color,
  before: Eval | null,
  after: Eval | null,
  extra: { readonly better?: string | undefined; readonly opening?: string | undefined } = {},
): string {
  const was_ = standing(seenBy(before, me));
  const is = standing(seenBy(after, me));
  const where = is ? ` ${stays(was_, is)}.` : '';
  switch (verdict) {
    case 'mate':
      return mine ? 'Hai dato scacco matto.' : 'Hai subito scacco matto.';
    case 'only':
      return 'Era l’unica mossa possibile.';
    case 'book':
      return extra.opening ? `Da manuale: ${openingInWords(extra.opening)}.` : 'Da manuale.';
    case 'best':
      return `${mine ? 'La migliore.' : 'L’avversario gioca la migliore.'}${where}`;
    case 'excellent':
      return `${mine ? 'Ottima: quasi come la migliore.' : 'Ottima mossa dell’avversario.'}${where}`;
    case 'good':
      if (extra.better) return `${mine ? 'Buona.' : 'Buona mossa dell’avversario.'} C’era di un po’ meglio: ${toItalian(extra.better)}.`;
      return `${mine ? 'Buona.' : 'Buona mossa dell’avversario.'}${where}`;
    default:
      return where.trim();
  }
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
