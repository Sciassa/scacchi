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

/** How Lichess calls a game of a given length. */
export type Speed = 'Bullet' | 'Blitz' | 'Rapid' | 'Classical';

/**
 * How Lichess sorts a clock: the seconds a game of 40 moves would give each
 * side, initial time plus forty increments. Under 3 minutes Bullet, under 8
 * Blitz, under 25 Rapid, Classical from there (scalachess, `Speed.scala`).
 */
export function speedOf(minutes: number, increment: number): Speed {
  const estimate = minutes * 60 + 40 * increment;
  return estimate < 180 ? 'Bullet' : estimate < 480 ? 'Blitz' : estimate < 1500 ? 'Rapid' : 'Classical';
}

/** The largest values Lichess takes: 180 minutes, and 180 seconds a move. */
export const MAX_MINUTES = 180;
export const MAX_INCREMENT = 180;
/** A challenge, to a friend or to the computer, takes 60 seconds a move at most (`doc/specs` of lichess-org/api). */
export const MAX_CHALLENGE_INCREMENT = 60;

const time = (minutes: number, increment: number): TimeControl => ({ id: `${minutes}+${increment}`, label: `${minutes}+${increment}`, speed: speedOf(minutes, increment), minutes, increment });

/**
 * A clock by its name, "10+0": whole minutes and whole seconds within what
 * Lichess takes, and not both zero. Null for anything else.
 */
export function parseControl(id: unknown): TimeControl | null {
  const found = typeof id === 'string' ? /^(\d{1,3})\+(\d{1,3})$/.exec(id) : null;
  if (!found) return null;
  const minutes = Number(found[1]);
  const increment = Number(found[2]);
  if (minutes > MAX_MINUTES || increment > MAX_INCREMENT || (minutes === 0 && increment === 0)) return null;
  // "010+00" is not a name of its own.
  return id === `${minutes}+${increment}` ? time(minutes, increment) : null;
}

/** The categories shown, in order. Bullet is not among them: it cannot be played from an app like this one. */
export const SPEEDS: readonly Exclude<Speed, 'Bullet'>[] = ['Blitz', 'Rapid', 'Classical'];

/**
 * The clocks offered for each category. `faster` are the Rapid ones nearest
 * to Blitz: the place to look for who wanted a Blitz against a stranger.
 */
export const PROPOSED: Readonly<Record<Exclude<Speed, 'Bullet'>, { readonly main: readonly TimeControl[]; readonly faster: readonly TimeControl[] }>> = {
  Blitz: { main: [time(3, 0), time(3, 2), time(5, 0), time(5, 3)], faster: [] },
  Rapid: { main: [time(10, 0), time(10, 5), time(15, 10)], faster: [time(8, 0), time(7, 2), time(5, 5)] },
  Classical: { main: [time(30, 0), time(30, 20)], faster: [] },
};

/**
 * What each way of playing is, in a line for who has never seen «10+5». The limits are those of
 * `speedOf`; a Blitz says at once whom it can be played against from here (`refusal`).
 */
export const MODES: Readonly<Record<Exclude<Speed, 'Bullet'>, { readonly icon: 'lightning' | 'timer' | 'hourglass'; readonly about: string }>> = {
  Blitz: { icon: 'lightning', about: 'Veloce: meno di 8 minuti a testa. Solo contro un amico o il computer.' },
  Rapid: { icon: 'timer', about: 'Il tempo di pensare: tra 8 e 25 minuti a testa.' },
  Classical: { icon: 'hourglass', about: 'Lunga: 25 minuti a testa, o più.' },
};

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** A clock in words: what «15+10» means, for who is reading it for the first time. */
export function inWords(control: TimeControl): string {
  const minutes = count(control.minutes, 'minuto', 'minuti');
  const seconds = count(control.increment, 'secondo', 'secondi');
  if (control.increment === 0) return `${minutes} a testa per tutta la partita.`;
  if (control.minutes === 0) return `Nessun minuto di partenza: ${seconds} in più a ogni mossa.`;
  return `${minutes} a testa, più ${seconds} a ogni mossa.`;
}

export const DEFAULT_TIME_CONTROL = '10+0';

export const controlById = (id: string): TimeControl => parseControl(id) ?? time(10, 0);

/**
 * The clocks of the quick-pairing buttons of Lichess for these speeds: a
 * rated seek with one of them also goes to that pool, where an opponent comes
 * in seconds. With any other clock the seek waits in the lobby.
 */
export const QUICK_POOL: readonly string[] = ['10+0', '10+5', '15+10', '30+0', '30+20'];
export const inQuickPool = (control: TimeControl): boolean => QUICK_POOL.includes(control.id);

/* ---------- what can be played from an app that is not Lichess ---------- */

/**
 * Why this clock cannot be played against this kind of opponent, in words for
 * the screen; null when it can. The rules are those of Lichess for the Board
 * API: a stranger only at Rapid and Classical, a friend or the computer from
 * Blitz, Bullet never.
 */
export function refusal(control: TimeControl, opponent: Opponent['id']): string | null {
  const speed = speedOf(control.minutes, control.increment);
  if (speed === 'Bullet') return 'Lichess non permette il Bullet dalle altre app: scegli un tempo da 3+0 in su.';
  if (opponent === 'random') return speed === 'Blitz' ? 'Lichess non lo permette dalle altre app.' : null;
  if (control.increment > MAX_CHALLENGE_INCREMENT) return `Contro un amico o il computer Lichess accetta al massimo ${MAX_CHALLENGE_INCREMENT} secondi per mossa.`;
  return null;
}

/** The nearest clock a stranger can be met with, for who chose a Blitz: the fastest Rapid offered. */
export const NEAREST_RAPID = '5+5';

/**
 * Who is played when the choice cannot be: with a Blitz a stranger is not
 * allowed, and the choice moves to the friend or the computer, whichever was
 * used last. The choice itself is not changed: back at Rapid it is there again.
 */
export function opponentFor(control: TimeControl, chosen: Opponent['id'], other: Exclude<Opponent['id'], 'random'>): Opponent['id'] {
  return chosen === 'random' && speedOf(control.minutes, control.increment) === 'Blitz' ? other : chosen;
}

/* ---------- favourites ---------- */

export const MAX_FAVOURITES = 4;
export const DEFAULT_FAVOURITES: readonly string[] = [DEFAULT_TIME_CONTROL];

/** Makes safe a list of favourites found in storage or in a file: valid clocks, each once, four at most. */
export function sanitizeFavourites(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_FAVOURITES];
  const found: string[] = [];
  for (const id of value) {
    const control = parseControl(id);
    if (control && !found.includes(control.id) && found.length < MAX_FAVOURITES) found.push(control.id);
  }
  return found;
}

/** The list with `id` added at the end, or taken away. A fifth favourite is not added: the list comes back as it was. */
export function toggleFavourite(list: readonly string[], id: string): string[] {
  if (list.includes(id)) return list.filter((other) => other !== id);
  return list.length >= MAX_FAVOURITES || !parseControl(id) ? [...list] : [...list, id];
}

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
  return { id: label, label, speed: SPEED_NAMES[speed] ?? speedOf(minutes, increment), minutes, increment };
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
  /** The account that named that friend ('' before anyone logged in): another account in this browser does not see it. */
  owner: string;
  /** The friend or the computer, whichever was chosen last: who is played when a stranger cannot be. */
  other: Exclude<Opponent['id'], 'random'>;
}

export const DEFAULT_CHOICES: Readonly<Choices> = {
  control: DEFAULT_TIME_CONTROL,
  opponent: DEFAULT_OPPONENT,
  rated: true,
  level: 1,
  friend: '',
  owner: '',
  other: 'computer',
};

/**
 * The choices as this account may see them: the friend named by another account of this browser
 * is forgotten, everything else (the clock, the level) is of the browser and stays.
 */
export function choicesFor(choices: Choices, account: string): Choices {
  const others = choices.owner !== '' && choices.owner !== account;
  return { ...choices, friend: others ? '' : choices.friend, opponent: others && choices.opponent === 'friend' ? DEFAULT_CHOICES.opponent : choices.opponent, owner: account };
}

/** A Lichess username: letters, digits, dash and underscore. */
export const isUsername = (name: string): boolean => /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,29}$/.test(name);

/** Makes safe whatever was found in storage. */
export function sanitizeChoices(value: unknown): Choices {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const level = Number(raw.level);
  return {
    control: parseControl(raw.control)?.id ?? DEFAULT_CHOICES.control,
    opponent: OPPONENTS.some((o) => o.id === raw.opponent) ? (raw.opponent as Opponent['id']) : DEFAULT_CHOICES.opponent,
    rated: typeof raw.rated === 'boolean' ? raw.rated : DEFAULT_CHOICES.rated,
    level: Number.isInteger(level) && level >= 1 && level <= 8 ? level : DEFAULT_CHOICES.level,
    friend: typeof raw.friend === 'string' && isUsername(raw.friend) ? raw.friend : '',
    owner: typeof raw.owner === 'string' && raw.owner.length <= 40 ? raw.owner : '',
    other: raw.other === 'friend' || raw.other === 'computer' ? raw.other : raw.opponent === 'friend' ? 'friend' : DEFAULT_CHOICES.other,
  };
}
