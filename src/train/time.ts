/**
 * Where my time goes: three questions, each answered by counting what
 * Lichess recorded. The times come from `clocks`, the phases from
 * `division`, the errors from the judgments of Lichess, the losses on time
 * from the status `outoftime`. Only analysed games, and only from twenty up.
 * Every number keeps the games it was counted from.
 */
import type { Phase, StoredGame } from '../review/game';
import { colorAt, judgmentAt, phaseAt, timeSpent } from '../review/reading';

/** Below this many analysed games the answers would say little: the screen says how many are missing. */
export const ENOUGH_GAMES = 20;

/** A move of a game: where a number comes from. */
export interface Ref {
  readonly gameId: string;
  /** Index from 0; absent when the number is about the whole game. */
  readonly ply?: number;
}

export interface PhaseShare {
  readonly phase: Phase;
  /** Centiseconds I spent in this phase, over all the games. */
  readonly spent: number;
  /** My Mistakes and Blunders in this phase. */
  readonly errors: readonly Ref[];
  readonly moves: number;
}

export interface TimeReport {
  /** Analysed games with clocks: what everything below is counted on. */
  readonly games: number;
  readonly missing: number;
  readonly phases: readonly PhaseShare[];
  /** My errors played faster than my median move of that game, and the others. */
  readonly quick: readonly Ref[];
  readonly slow: readonly Ref[];
  /** Games I lost, and those of them lost on time. */
  readonly lost: readonly Ref[];
  readonly lostOnTime: readonly Ref[];
}

const PHASES: readonly Phase[] = ['opening', 'middlegame', 'endgame'];

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The games the report can count: analysed by Lichess and with the clocks. */
export const countable = (game: StoredGame): boolean => game.analysis !== undefined && game.clocks !== undefined && game.clocks.length > 0;

export function timeReport(all: readonly StoredGame[]): TimeReport {
  const games = all.filter(countable);
  const phases = PHASES.map((phase) => ({ phase, spent: 0, errors: [] as Ref[], moves: 0 }));
  const quick: Ref[] = [];
  const slow: Ref[] = [];
  const lost: Ref[] = [];
  const lostOnTime: Ref[] = [];
  if (games.length < ENOUGH_GAMES) return { games: games.length, missing: ENOUGH_GAMES - games.length, phases, quick, slow, lost, lostOnTime };

  for (const game of games) {
    const mine: { ply: number; spent: number }[] = [];
    for (let ply = 0; ply < game.sans.length; ply++) {
      if (colorAt(ply) !== game.me) continue;
      const spent = timeSpent(game, ply);
      const bucket = phases[PHASES.indexOf(phaseAt(game, ply))]!;
      bucket.moves++;
      if (spent !== null) {
        bucket.spent += spent;
        mine.push({ ply, spent });
      }
      const judged = judgmentAt(game, ply);
      if (judged && judged.severity !== 'inacc') bucket.errors.push({ gameId: game.id, ply });
    }
    const usual = mine.length > 0 ? median(mine.map((move) => move.spent)) : null;
    for (const { ply, spent } of mine) {
      const judged = judgmentAt(game, ply);
      if (!judged || judged.severity === 'inacc' || usual === null) continue;
      (spent < usual ? quick : slow).push({ gameId: game.id, ply });
    }
    if (game.winner !== undefined && game.winner !== game.me) {
      lost.push({ gameId: game.id });
      if (game.status === 'outoftime') lostOnTime.push({ gameId: game.id });
    }
  }
  return { games: games.length, missing: 0, phases, quick, slow, lost, lostOnTime };
}

export const PHASE_NAME: Readonly<Record<Phase, string>> = { opening: 'Apertura', middlegame: 'Mediogioco', endgame: 'Finale' };
const PHASE_IN: Readonly<Record<Phase, string>> = { opening: 'in apertura', middlegame: 'nel mediogioco', endgame: 'nel finale' };

const most = <T,>(items: readonly T[], value: (item: T) => number): T | null => {
  let best: T | null = null;
  for (const item of items) if (value(item) > 0 && (best === null || value(item) > value(best))) best = item;
  return best;
};
const share = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** The three sentences: each one only restates the counts beside it. */
export function timeSentences(report: TimeReport): { phases: string; pace: string; flag: string } {
  const total = report.phases.reduce((sum, phase) => sum + phase.spent, 0);
  const errors = report.phases.reduce((sum, phase) => sum + phase.errors.length, 0);
  const longest = most(report.phases, (phase) => phase.spent);
  const worst = most(report.phases, (phase) => phase.errors.length);
  const phases =
    !longest || total === 0
      ? 'Lichess non ha i tempi di queste partite.'
      : !worst
        ? `Spendi più tempo ${PHASE_IN[longest.phase]}: il ${share(longest.spent, total)}% del totale. L’analisi non segna nessun tuo errore.`
        : longest.phase === worst.phase
          ? `Spendi più tempo ${PHASE_IN[longest.phase]} (${share(longest.spent, total)}%), ed è anche dove sbagli di più: ${worst.errors.length} errori su ${errors}.`
          : `Spendi più tempo ${PHASE_IN[longest.phase]} (${share(longest.spent, total)}%), ma sbagli di più ${PHASE_IN[worst.phase]}: ${worst.errors.length} errori su ${errors}.`;

  const counted = report.quick.length + report.slow.length;
  const pace =
    counted === 0
      ? 'L’analisi non segna errori con un tempo misurabile.'
      : report.quick.length > report.slow.length
        ? `${report.quick.length} errori su ${counted} arrivano su mosse giocate più in fretta del tuo solito in quella partita.`
        : report.quick.length < report.slow.length
          ? `${report.slow.length} errori su ${counted} arrivano dopo aver pensato almeno quanto il tuo solito in quella partita.`
          : `Metà e metà: ${report.quick.length} errori in fretta, ${report.slow.length} dopo aver pensato.`;

  const flag =
    report.lost.length === 0
      ? 'In queste partite non hai mai perso.'
      : report.lostOnTime.length === 0
        ? `Nessuna delle ${report.lost.length} sconfitte è arrivata per il tempo.`
        : report.lostOnTime.length === 1
          ? `Una sconfitta su ${report.lost.length} è arrivata per il tempo.`
          : `${report.lostOnTime.length} sconfitte su ${report.lost.length} sono arrivate per il tempo.`;
  return { phases, pace, flag };
}
