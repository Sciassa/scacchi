/** What can be chosen before a game: how much time, and against whom. */
import type { IconName } from '../ui/icons';

export interface TimeControl {
  readonly id: string;
  /** Shown very large: "10+0". */
  readonly label: string;
  /** The name Lichess gives to games of this length. */
  readonly speed: string;
  /** Minutes each and seconds added per move. */
  readonly minutes: number;
  readonly increment: number;
}

/**
 * The Board API of Lichess plays Rapid and Classical against people.
 * Correspondence needs a screen of its own and is not here yet.
 */
export const TIME_CONTROLS: readonly TimeControl[] = [
  { id: '10+0', label: '10+0', speed: 'Rapid', minutes: 10, increment: 0 },
  { id: '10+5', label: '10+5', speed: 'Rapid', minutes: 10, increment: 5 },
  { id: '15+10', label: '15+10', speed: 'Rapid', minutes: 15, increment: 10 },
  { id: '30+0', label: '30+0', speed: 'Classical', minutes: 30, increment: 0 },
  { id: '30+20', label: '30+20', speed: 'Classical', minutes: 30, increment: 20 },
];

export const DEFAULT_TIME_CONTROL = '10+0';

export const controlById = (id: string): TimeControl => TIME_CONTROLS.find((c) => c.id === id) ?? TIME_CONTROLS[0]!;

const SPEED_NAMES: Readonly<Record<string, string>> = {
  ultraBullet: 'UltraBullet',
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
};

/** The time control of a game Lichess tells us about: milliseconds in, the usual label out. */
export function controlOf(initialMs: number, incrementMs: number, speed = ''): TimeControl {
  const minutes = initialMs / 60_000;
  const increment = Math.round(incrementMs / 1000);
  const shown = Number.isInteger(minutes) ? String(minutes) : minutes === 0.5 ? '½' : minutes.toFixed(1).replace('.', ',');
  const label = `${shown}+${increment}`;
  return { id: label, label, speed: SPEED_NAMES[speed] ?? '', minutes, increment };
}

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
  { id: 'friend', title: 'Un amico', detail: 'Con il suo nome utente', icon: 'user-plus', action: 'Sfida' },
  { id: 'computer', title: 'Computer', detail: 'Otto livelli', icon: 'cpu', action: 'Gioca contro il computer' },
];

export const DEFAULT_OPPONENT: Opponent['id'] = 'random';
export const AI_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** The choices of the screen before a game, as they are remembered between visits. */
export interface Choices {
  control: string;
  opponent: Opponent['id'];
  /** Rated or casual, against people. */
  rated: boolean;
  /** Level of the computer, 1 to 8. */
  level: number;
  /** Username of the friend challenged last. */
  friend: string;
}

export const DEFAULT_CHOICES: Readonly<Choices> = {
  control: DEFAULT_TIME_CONTROL,
  opponent: DEFAULT_OPPONENT,
  rated: true,
  level: 1,
  friend: '',
};

/** A Lichess username: letters, digits, dash and underscore. */
export const isUsername = (name: string): boolean => /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,29}$/.test(name);

/** Makes safe whatever was found in storage. */
export function sanitizeChoices(value: unknown): Choices {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const level = Number(raw.level);
  return {
    control: TIME_CONTROLS.some((c) => c.id === raw.control) ? (raw.control as string) : DEFAULT_CHOICES.control,
    opponent: OPPONENTS.some((o) => o.id === raw.opponent) ? (raw.opponent as Opponent['id']) : DEFAULT_CHOICES.opponent,
    rated: typeof raw.rated === 'boolean' ? raw.rated : DEFAULT_CHOICES.rated,
    level: Number.isInteger(level) && level >= 1 && level <= 8 ? level : DEFAULT_CHOICES.level,
    friend: typeof raw.friend === 'string' && isUsername(raw.friend) ? raw.friend : '',
  };
}
