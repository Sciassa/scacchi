/**
 * How a game went, phase by phase: what the summary of a game shows before
 * its first move. Every line comes from a rule written here and tested
 * (`summary.test.ts`): counts of moves, the labels of the moves, the values
 * of the analysis put into the same words as under a move. Nothing is
 * composed while the app is used, and a phase without errors says so
 * instead of finding a fault.
 */
import { moveNumber, toItalian } from '../board/notation';

import type { Color, Phase, StoredGame } from './game';
import { colorAt, evalAfter, heavier, judgmentAt, lostAt, seenBy, standBefore, verdictAt, type Eval, type Judgment, type Severity } from './reading';
import { inWords, signedEval, standing, type Standing } from './sentence';

export interface Point {
  readonly text: string;
  /** For an error, its move alone: "27. Dd3". Where there is little room this stands for the whole line. */
  readonly label?: string;
  /** The move the point is about: a click goes there. */
  readonly ply?: number;
  readonly kind?: Severity | 'brilliant' | 'great';
}

export interface PhaseSummary {
  /** `game`: the whole game, when Lichess has not said yet where its phases begin. */
  readonly id: Phase | 'game';
  readonly name: string;
  readonly reached: boolean;
  /** The moves it holds, as plies: from the first to one past the last. */
  readonly from: number;
  readonly to: number;
  /** "mosse 1–16". */
  readonly moves: string;
  /** My accuracy in it, when the analysis is whole. */
  readonly accuracy: number | null;
  /** What went well: two at most. */
  readonly good: readonly Point[];
  /** What went wrong, the heaviest first in the order of the game: three at most. */
  readonly bad: readonly Point[];
  /** My Errori and Errori gravi in it, by ply: what can be trained. */
  readonly errors: readonly number[];
  /** Every move of mine in it that the analysis calls an error of any kind. */
  readonly slips: number;
  /** What is said in place of the errors when there is none to list: "Nessun errore in questa fase." */
  readonly note: string;
}

/** What a phase offers to do about it: one thing, the one that serves most. */
export type Exercise =
  /** My errors of that phase of that game that are exercises and not learned yet. */
  | { readonly kind: 'errors'; readonly count: number }
  /** The opening went wrong, or was left early: go and look at it. */
  | { readonly kind: 'opening' }
  /** No error to train, but a low accuracy: puzzles of Lichess on that phase. */
  | { readonly kind: 'puzzles'; readonly theme: 'middlegame' | 'endgame' };

/** Under this accuracy a middlegame or an endgame without errors to train sends to the puzzles of that phase. */
export const LOW_ACCURACY = 75;
/**
 * An opening is left early when the moves Lichess has a name for end within
 * the first two of each side. (In the games of a club player they seldom go
 * beyond the fourth: a wider rule would send every game back to its opening.)
 */
export const EARLY = 5;
/** An opening went wrong with one Errore or Errore grave of mine in it, or with this many slips. */
export const SLIPS = 2;

/**
 * The one exercise of a phase. `errors`: how many errors of mine in it are
 * exercises; `trainable`: how many of those are still to do today.
 * `openings` and `puzzles`: whether those sections can be opened now.
 */
export function exerciseOf(
  game: StoredGame,
  phase: PhaseSummary,
  has: { readonly errors: number; readonly trainable: number; readonly openings: boolean; readonly puzzles: boolean },
): Exercise | null {
  if (!phase.reached) return null;
  if (phase.id === 'opening' && has.openings && game.opening && (phase.errors.length > 0 || phase.slips >= SLIPS || game.opening.ply < EARLY) && phase.accuracy !== null) return { kind: 'opening' };
  if (!has.puzzles) return null;
  // A phase with exercises of its own offers those, and nothing else once they are done for today.
  if (has.errors > 0) return has.trainable > 0 ? { kind: 'errors', count: has.trainable } : null;
  if ((phase.id === 'middlegame' || phase.id === 'endgame') && phase.accuracy !== null && phase.accuracy < LOW_ACCURACY) return { kind: 'puzzles', theme: phase.id };
  return null;
}

export interface Summary {
  /** One sentence for the whole game; empty when there is nothing certain to say. */
  readonly headline: string;
  readonly phases: readonly PhaseSummary[];
}

export const MAX_GOOD = 2;
export const MAX_BAD = 3;
/** «Hai trasformato il vantaggio in vittoria»: beyond this, and never again under the other. */
export const WINNING = 300;
export const KEPT = 150;
/** «Hai mancato un’occasione»: the points the opponent gave, and the points given back at once. */
export const CHANCE = 10;
/** An error decides a game when it takes who made it from above this to below it (centipawns, their side). */
const LOSING = -150;

const NAMES: Readonly<Record<Phase | 'game', string>> = { opening: 'Apertura', middlegame: 'Mediogioco', endgame: 'Finale', game: 'La partita' };
const NUMBERS = ['zero', 'una', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci'];

export const labelOf = (game: StoredGame, ply: number): string => `${moveNumber(ply + 1)}${toItalian(game.sans[ply] ?? '')}`;
/** The number of the move a ply belongs to, from 1. */
export const moveOf = (ply: number): number => Math.floor(ply / 2) + 1;

/** Where the phases of a game begin and end, as plies. */
export function phasesOf(game: StoredGame): { id: Phase | 'game'; from: number; to: number; reached: boolean }[] {
  const plies = game.sans.length;
  if (!game.division) return [{ id: 'game', from: 0, to: plies, reached: plies > 0 }];
  const middle = Math.min(plies, game.division.middle ?? plies);
  const end = Math.min(plies, Math.max(middle, game.division.end ?? plies));
  return [
    { id: 'opening', from: 0, to: middle, reached: middle > 0 },
    { id: 'middlegame', from: middle, to: end, reached: end > middle },
    { id: 'endgame', from: end, to: plies, reached: plies > end },
  ];
}

const mineIn = (game: StoredGame, from: number, to: number): number[] => {
  const plies: number[] = [];
  for (let ply = from; ply < to; ply++) if (colorAt(ply) === game.me) plies.push(ply);
  return plies;
};

/** Where I stood, in a few words, for a line of the summary. */
const stood = (s: Standing | null): string => {
  if (!s) return '';
  switch (s.kind) {
    case 'level':
      return 'la partita era pari';
    case 'ahead':
    case 'behind':
      return `eri in ${inWords(s)}`;
    case 'mating':
      return `avevi matto in ${s.moves}`;
    case 'mated':
      return `l’avversario aveva matto in ${s.moves}`;
  }
};
const then = (before: Standing | null, after: Standing | null): string => {
  if (!after) return '';
  switch (after.kind) {
    case 'level':
      // Level before and level after: said once, with what the move did cost.
      return before?.kind === 'level' ? 'dopo lo era ancora, ma hai ceduto un po’ di terreno' : 'dopo era pari';
    case 'ahead':
      return before?.kind === 'ahead' && before.band === after.band ? 'dopo un po’ meno' : `dopo solo in ${inWords(after)}`;
    case 'behind':
      if (before?.kind !== 'behind') return `dopo era in ${inWords({ ...after, kind: 'ahead' })} l’avversario`;
      return before.band === after.band ? 'dopo ancora di più' : `dopo in ${inWords(after)}`;
    case 'mating':
      return `dopo in ${after.moves}`;
    case 'mated':
      return `dopo l’avversario aveva matto in ${after.moves}`;
  }
};

/** "27. Dd3: eri in netto vantaggio, dopo era in vantaggio l’avversario." */
export function errorLine(game: StoredGame, judgment: Judgment): string {
  const before = standing(seenBy(judgment.before, game.me));
  const after = standing(seenBy(judgment.after, game.me));
  const words = [stood(before), then(before, after)].filter(Boolean).join(', ');
  return `${labelOf(game, judgment.ply)}${words ? `: ${words}` : ''}.`;
}

/** True when the opponent had just given up `CHANCE` points and this move of mine gave as many back. */
export function missedChance(game: StoredGame, judgment: Judgment): boolean {
  if (judgment.ply < 1 || judgment.lost < CHANCE) return false;
  const given = lostAt(game, judgment.ply - 1);
  return given !== null && given >= CHANCE;
}

const list = (items: readonly string[]): string => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)!}`);
const count = (n: number): string => NUMBERS[n] ?? String(n);

/** From my side, the value after every move; null where there is none. */
const mineAfter = (game: StoredGame, ply: number): Eval | null => seenBy(evalAfter(game, ply), game.me);
const cpOf = (value: Eval): number => ('mate' in value ? Math.sign(value.mate) * 10000 : value.cp);

/**
 * «Hai trasformato il vantaggio in vittoria»: I won, at some point I was
 * beyond +3, and from there to the end I never fell under +1.5.
 */
export function converted(game: StoredGame): boolean {
  if (game.winner !== game.me || !game.analysis) return false;
  let since = -1;
  for (let ply = 0; ply < game.analysis.length; ply++) {
    const value = mineAfter(game, ply);
    if (!value) continue;
    const cp = cpOf(value);
    if (cp < KEPT) since = -1;
    else if (since < 0 && cp > WINNING) since = ply;
  }
  return since >= 0;
}

function goodOf(game: StoredGame, phase: { id: Phase | 'game'; from: number; to: number }, last: boolean): Point[] {
  const mine = mineIn(game, phase.from, phase.to);
  const points: Point[] = [];
  for (const kind of ['brilliant', 'great'] as const) {
    const found = mine.filter((ply) => verdictAt(game, ply) === kind);
    if (found.length === 0) continue;
    const name = kind === 'brilliant' ? (found.length === 1 ? 'Una mossa Geniale' : `${capital(count(found.length))} mosse Geniali`) : found.length === 1 ? 'Una Grande mossa' : `${capital(count(found.length))} Grandi mosse`;
    points.push({ text: `${name}: ${list(found.map((ply) => labelOf(game, ply)))}.`, ply: found[0]!, kind });
  }
  if (last && converted(game)) points.push({ text: 'Hai trasformato il vantaggio in vittoria.' });
  const slips = mine.filter((ply) => judgmentAt(game, ply) !== null);
  if (phase.id === 'opening' || phase.id === 'game') {
    // The moves of mine that are still in the opening Lichess names.
    const book = mineIn(game, 0, Math.min(phase.to, game.opening?.ply ?? 0));
    if (book.length >= 2) points.push({ text: `Hai seguito la teoria fino alla mossa ${moveOf(book.at(-1)!)}.` });
    const clean = slips.length === 0 ? mine.length : mine.indexOf(slips[0]!);
    if (clean >= 3) points.push({ text: `Le prime ${clean} mosse sono tutte buone.` });
  } else if (mine.length > 0) {
    const fine = mine.length - slips.length;
    if (mine.length >= 3 && fine * 3 >= mine.length * 2) points.push({ text: fine === mine.length ? `Tutte le ${mine.length} mosse ottime o buone.` : `${fine} mosse su ${mine.length} ottime o buone.` });
  }
  return points.slice(0, MAX_GOOD);
}

const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

/** My errors of a phase worth a line: Errori and Errori gravi, or the Imprecisioni when the whole game has nothing worse. */
function heaviest(game: StoredGame, phase: { from: number; to: number }, withSmall: boolean): Judgment[] {
  const mine = mineIn(game, phase.from, phase.to).flatMap((ply) => judgmentAt(game, ply) ?? []);
  const pool = mine.filter((judgment) => withSmall || judgment.severity !== 'inacc');
  return [...pool]
    .sort(heavier)
    .slice(0, MAX_BAD)
    .sort((a, b) => a.ply - b.ply);
}

/** The whole analysis is there: every move but a last one that mates has its value. */
const whole = (game: StoredGame): boolean => game.analysis !== undefined && !game.partial;

export function summaryOf(game: StoredGame): Summary {
  const known = whole(game);
  const ranges = phasesOf(game);
  const lastReached = [...ranges].reverse().find((range) => range.reached)?.id;
  const all = known ? mineIn(game, 0, game.sans.length).flatMap((ply) => judgmentAt(game, ply) ?? []) : [];
  const onlySmall = all.every((judgment) => judgment.severity === 'inacc');
  const side = game[game.me];
  const phases = ranges.map((range): PhaseSummary => {
    const first = moveOf(range.from);
    const final = moveOf(range.to - 1);
    const base = { id: range.id, name: NAMES[range.id], reached: range.reached, from: range.from, to: range.to, moves: range.reached ? (first === final ? `mossa ${first}` : `mosse ${first}–${final}`) : '' };
    if (!range.reached || !known) return { ...base, accuracy: null, good: [], bad: [], errors: [], slips: 0, note: '' };
    const mine = mineIn(game, range.from, range.to);
    const judged = mine.flatMap((ply) => judgmentAt(game, ply) ?? []);
    const accuracy = range.id === 'game' ? side.accuracy : side.phases?.[range.id];
    const bad = heaviest(game, range, onlySmall);
    const note = bad.length > 0 ? '' : judged.length === 0 ? 'Nessun errore in questa fase.' : judged.length === 1 ? 'Un’imprecisione, nessun errore.' : `${capital(count(judged.length))} imprecisioni, nessun errore.`;
    return {
      ...base,
      accuracy: accuracy ?? null,
      note,
      good: goodOf(game, range, range.id === lastReached),
      bad: bad.map((judgment) => ({
        text: missedChance(game, judgment) ? `Hai mancato un’occasione alla mossa ${moveOf(judgment.ply)} (${toItalian(judgment.san)}).` : errorLine(game, judgment),
        label: labelOf(game, judgment.ply),
        ply: judgment.ply,
        kind: judgment.severity,
      })),
      errors: judged.filter((judgment) => judgment.severity !== 'inacc').map((judgment) => judgment.ply),
      slips: judged.length,
    };
  });
  return { headline: known ? headlineOf(game) : '', phases };
}

/**
 * The moves that turned a game against `loser`: Errori and Errori gravi made
 * from above `from` (centipawns, their side) that left them at `to` or
 * below. As given: from not losing to losing.
 */
export function decisive(game: StoredGame, loser: Color, from = LOSING, to = LOSING): Judgment[] {
  const found: Judgment[] = [];
  for (let ply = 0; ply < (game.analysis?.length ?? 0); ply++) {
    if (colorAt(ply) !== loser) continue;
    const judgment = judgmentAt(game, ply);
    if (!judgment || judgment.severity === 'inacc') continue;
    const before = seenBy(standBefore(game, ply), loser);
    const after = seenBy(evalAfter(game, ply), loser);
    if (before && after && (from === to ? cpOf(before) > from : cpOf(before) >= from) && cpOf(after) <= to) found.push(judgment);
  }
  return found;
}

const atMoves = (plies: readonly number[]): string => {
  const moves = plies.map(moveOf);
  return moves.length === 1 ? `alla mossa ${moves[0]}` : `alla mossa ${list([String(moves[0]), ...moves.slice(1).map((move) => `alla ${move}`)])}`;
};

/** Where I stood on the board when the game ended, in words: "eri in vantaggio (+2,1)". Empty without a last value. */
function atTheEnd(game: StoredGame): { text: string; cp: number } | null {
  const last = (game.analysis?.length ?? 0) - 1;
  const value = last >= 0 ? mineAfter(game, last) : null;
  const s = standing(value);
  if (!value || !s) return null;
  let words: string;
  if (s.kind === 'level') words = 'la partita era pari';
  else if ('moves' in s) words = s.kind === 'mating' ? `avevi matto in ${s.moves}` : `l’avversario aveva matto in ${s.moves}`;
  else if (s.kind === 'ahead') words = `eri in ${inWords(s)} (${signedEval(value)})`;
  else words = `era in ${inWords({ ...s, kind: 'ahead' })} l’avversario (${signedEval(value)})`;
  return { text: words, cp: cpOf(value) };
}

/**
 * One sentence for the game, by the first rule that holds:
 *
 * 1. lost or won on time: where I stood on the board when the time ran out;
 * 2. I resigned without being behind: it says so;
 * 3. a game I lost after being ahead: how many times it slipped away (an
 *    Errore or an Errore grave made from an advantage, +1.5 or more, that
 *    left none), and at which moves; otherwise, for me or for the opponent,
 *    the errors that took the loser from not losing to losing;
 * 4. a game with a winner and none: the winner was never behind and was
 *    ahead from some move to the end;
 * 5. a draw: nobody ever beyond a slight advantage, or who was, and when.
 */
function headline(game: StoredGame): Headline {
  const say = (text: string, named: readonly Judgment[] = []): Headline => ({ text, named: named.map((judgment) => judgment.ply) });
  if (!game.analysis) return say('');
  const end = atTheEnd(game);
  const lost = game.winner !== undefined && game.winner !== game.me;
  const won = game.winner === game.me;
  if (game.status === 'outoftime' && game.winner) {
    if (!end) return say(lost ? 'Hai perso per il tempo.' : 'Hai vinto per il tempo.');
    return say(lost ? `Hai perso per il tempo: sulla scacchiera ${end.text}.` : `Hai vinto per il tempo: sulla scacchiera ${end.text}.`);
  }
  if (game.status === 'resign' && lost && end && end.cp > LOSING) return say(`Hai abbandonato quando ${end.text}.`);

  if (won || lost) {
    const loser: Color = lost ? game.me : game.me === 'white' ? 'black' : 'white';
    const turned = decisive(game, loser);
    if (lost) {
      // First what I had in hand and let go: an error made from an advantage that left none.
      const slipped = decisive(game, loser, KEPT, 50);
      if (slipped.length === 1 && turned.length <= 1) {
        const was = standing(seenBy(slipped[0]!.before, game.me))!;
        return say(`Alla mossa ${moveOf(slipped[0]!.ply)} ${was.kind === 'mating' ? 'avevi matto' : `eri in ${inWords(was)}`}, poi la partita ti è sfuggita.`, slipped);
      }
      if (slipped.length > 1) {
        const shown = slipped.length > 3 ? [...slipped].sort((a, b) => b.lost - a.lost).slice(0, 3).sort((a, b) => a.ply - b.ply) : slipped;
        const clear = shown.every((judgment) => cpOf(seenBy(judgment.before, game.me)!) >= WINNING);
        const times = `La partita ti è sfuggita ${count(slipped.length)} volte`;
        return say(slipped.length > 3 ? `${times}: le più pesanti ${atMoves(shown.map((judgment) => judgment.ply))}.` : `${times}: ${atMoves(shown.map((judgment) => judgment.ply))} eri in ${clear ? 'netto ' : ''}vantaggio.`, shown);
      }
      if (turned.length === 1) return say(`Partita decisa da un errore: ${labelOf(game, turned[0]!.ply)}.`, turned);
      if (turned.length > 1) {
        const shown = turned.length > 3 ? [...turned].sort((a, b) => b.lost - a.lost).slice(0, 3).sort((a, b) => a.ply - b.ply) : turned;
        const named = list(shown.map((judgment) => labelOf(game, judgment.ply)));
        return say(turned.length > 3 ? `Partita decisa da più errori: i più pesanti sono ${named}.` : `Partita decisa da ${count(turned.length)} errori: ${named}.`, shown);
      }
    } else if (turned.length === 1) return say(`Partita decisa da un errore dell’avversario ${atMoves([turned[0]!.ply])}.`, turned);
    else if (turned.length > 1) {
      const shown = turned.length > 3 ? [...turned].sort((a, b) => b.lost - a.lost).slice(0, 3).sort((a, b) => a.ply - b.ply) : turned;
      const where = atMoves(shown.map((judgment) => judgment.ply));
      return say(turned.length > 3 ? `Partita decisa dagli errori dell’avversario: i più pesanti ${where}.` : `Partita decisa dagli errori dell’avversario: ${where}.`, shown);
    }
    // Nobody threw it away: was it one way from some move on?
    const winner: Color = won ? game.me : loser === 'white' ? 'black' : 'white';
    let since = -1;
    let never = true;
    for (let ply = 0; ply < game.analysis.length; ply++) {
      const value = seenBy(evalAfter(game, ply), winner);
      if (!value) continue;
      const cp = cpOf(value);
      if (cp < -50) never = false;
      if (cp < KEPT) since = -1;
      else if (since < 0) since = ply;
    }
    if (never && since >= 0) return say(won ? `Partita dominata: dalla mossa ${moveOf(since)} il vantaggio è sempre stato tuo.` : `Partita in salita: dalla mossa ${moveOf(since)} il vantaggio è sempre stato dell’avversario.`);
    return say('');
  }

  // Nobody won.
  let best = { cp: 0, ply: -1 };
  let worst = { cp: 0, ply: -1 };
  for (let ply = 0; ply < game.analysis.length; ply++) {
    const value = mineAfter(game, ply);
    if (!value) continue;
    const cp = cpOf(value);
    if (cp > best.cp) best = { cp, ply };
    if (cp < worst.cp) worst = { cp, ply };
  }
  if (best.cp < KEPT && worst.cp > -KEPT) return say('Partita equilibrata: nessuno dei due è mai andato oltre un leggero vantaggio.');
  if (best.cp >= WINNING && best.cp >= -worst.cp) return say(`Patta, ma alla mossa ${moveOf(best.ply)} eri in netto vantaggio.`);
  if (worst.cp <= -WINNING) return say(`Patta: alla mossa ${moveOf(worst.ply)} eri in netto svantaggio.`);
  return say('Partita combattuta, finita in parità.');
}

/** The sentence of the summary, and the errors it names (their plies): where the game goes back to is one of them. */
interface Headline {
  text: string;
  named: number[];
}
export const headlineOf = (game: StoredGame): string => headline(game).text;
/** The plies of the errors the sentence of the summary names: none when it names no error. */
export const namedIn = (game: StoredGame): number[] => headline(game).named;
