/** What can be chosen before a game: how much time, and against whom. */
import type { IconName } from '../ui/icons';

export interface TimeControl {
  readonly id: string;
  /** Shown very large: "15+10", "3 giorni". */
  readonly label: string;
  /** The name Lichess gives to games of this length. */
  readonly speed: 'Rapid' | 'Classical' | 'Corrispondenza';
  /** Minutes each and seconds added per move. Absent for correspondence. */
  readonly minutes?: number;
  readonly increment?: number;
  /** Days per move, for correspondence. */
  readonly days?: number;
}

/** The Board API of Lichess allows Rapid, Classical and correspondence against people. */
export const TIME_CONTROLS: readonly TimeControl[] = [
  { id: '10+5', label: '10+5', speed: 'Rapid', minutes: 10, increment: 5 },
  { id: '15+10', label: '15+10', speed: 'Rapid', minutes: 15, increment: 10 },
  { id: '30+0', label: '30+0', speed: 'Classical', minutes: 30, increment: 0 },
  { id: '30+20', label: '30+20', speed: 'Classical', minutes: 30, increment: 20 },
  { id: '3d', label: '3 giorni', speed: 'Corrispondenza', days: 3 },
];

export interface Opponent {
  readonly id: 'random' | 'friend' | 'computer';
  readonly title: string;
  readonly detail: string;
  readonly icon: IconName;
  /** What the main button says when this opponent is chosen. */
  readonly action: string;
}

export const OPPONENTS: readonly Opponent[] = [
  { id: 'random', title: 'Avversario casuale', detail: 'Vicino al tuo punteggio', icon: 'shuffle', action: 'Cerca avversario' },
  { id: 'friend', title: 'Un amico', detail: 'Con il nome utente o un link', icon: 'user-plus', action: 'Crea la sfida' },
  { id: 'computer', title: 'Computer', detail: 'Otto livelli', icon: 'cpu', action: 'Gioca contro il computer' },
];

export const DEFAULT_TIME_CONTROL = '15+10';
export const DEFAULT_OPPONENT: Opponent['id'] = 'random';
