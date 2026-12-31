/**
 * The public page of a player on Lichess, read and put into words: ratings,
 * games, how the rating went, and the score between two players. Account
 * data only: nothing here looks at how somebody plays, and nothing of it is
 * computed here beyond dates and sums.
 */

export interface PerfRow {
  readonly key: string;
  readonly name: string;
  readonly rating: number;
  readonly games: number;
  /** How the rating moved over the last games, as Lichess gives it. */
  readonly progress: number;
  readonly provisional: boolean;
}

export interface Profile {
  readonly id: string;
  readonly name: string;
  readonly title?: string;
  /** When the account was made and last seen, as `Date.now()`. */
  readonly since?: number;
  readonly seen?: number;
  /** Seconds spent playing. */
  readonly played?: number;
  readonly counts?: { readonly all: number; readonly win: number; readonly draw: number; readonly loss: number };
  readonly perfs: readonly PerfRow[];
  /** The account was closed. */
  readonly closed: boolean;
  /** Lichess marked the account for breaking its rules. */
  readonly marked: boolean;
}

/** The speeds shown, in the order of the app: what is played here first. */
const PERFS: readonly (readonly [key: string, name: string])[] = [
  ['rapid', 'Rapid'],
  ['classical', 'Classical'],
  ['blitz', 'Blitz'],
  ['bullet', 'Bullet'],
  ['correspondence', 'Corrispondenza'],
  ['puzzle', 'Puzzle'],
];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const numberOf = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

export function readProfile(raw: unknown): Profile | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.username !== 'string') return null;
  const perfs: PerfRow[] = [];
  const given = isObject(raw.perfs) ? raw.perfs : {};
  for (const [key, name] of PERFS) {
    const perf = given[key];
    if (!isObject(perf)) continue;
    const rating = numberOf(perf.rating);
    const games = numberOf(perf.games) ?? 0;
    if (rating === undefined || games <= 0) continue;
    perfs.push({ key, name, rating, games, progress: numberOf(perf.prog) ?? 0, provisional: perf.prov === true });
  }
  const count = isObject(raw.count) ? raw.count : null;
  const all = count ? numberOf(count.all) : undefined;
  const since = numberOf(raw.createdAt);
  const seen = numberOf(raw.seenAt);
  const played = isObject(raw.playTime) ? numberOf(raw.playTime.total) : undefined;
  return {
    id: raw.id,
    name: raw.username,
    ...(typeof raw.title === 'string' ? { title: raw.title } : {}),
    ...(since !== undefined ? { since } : {}),
    ...(seen !== undefined ? { seen } : {}),
    ...(played !== undefined ? { played } : {}),
    ...(count && all !== undefined ? { counts: { all, win: numberOf(count.win) ?? 0, draw: numberOf(count.draw) ?? 0, loss: numberOf(count.loss) ?? 0 } } : {}),
    perfs,
    closed: raw.disabled === true,
    marked: raw.tosViolation === true,
  };
}

/* ---------- how the rating went ---------- */

export interface Point {
  /** The day, at midnight UTC. */
  readonly at: number;
  readonly rating: number;
}
export interface History {
  readonly key: string;
  readonly name: string;
  readonly points: readonly Point[];
}

const HISTORY_KEYS: Readonly<Record<string, string>> = { Rapid: 'rapid', Classical: 'classical', Blitz: 'blitz', Bullet: 'bullet', Correspondence: 'correspondence' };

/** `GET /api/user/{name}/rating-history`: `[{ name, points: [[year, month from 0, day, rating]] }]`. */
export function readHistory(raw: unknown): History[] {
  if (!Array.isArray(raw)) return [];
  const list: History[] = [];
  for (const entry of raw) {
    if (!isObject(entry) || typeof entry.name !== 'string' || !Array.isArray(entry.points)) continue;
    const key = HISTORY_KEYS[entry.name];
    if (!key) continue;
    const points: Point[] = [];
    for (const point of entry.points) {
      if (!Array.isArray(point) || point.length < 4 || !point.every((value) => typeof value === 'number')) continue;
      const [year, month, day, rating] = point as number[];
      points.push({ at: Date.UTC(year!, month!, day!), rating: rating! });
    }
    points.sort((a, b) => a.at - b.at);
    list.push({ key, name: PERFS.find(([perf]) => perf === key)![1], points });
  }
  return list;
}

/** A line needs two points at least. */
const drawable = (history: History): boolean => history.points.length >= 2;

/** The history to show: that of the speed asked for if it can be drawn, otherwise the one with the most days of play. */
export function mainHistory(list: readonly History[], prefer?: string): History | null {
  const asked = list.find((history) => history.key === prefer);
  if (asked && drawable(asked)) return asked;
  return list.filter(drawable).sort((a, b) => b.points.length - a.points.length)[0] ?? null;
}

const YEAR = 365 * 86_400_000;

/** The last twelve months of a history: the points of that time, after the last one before it, where the line starts. */
export function lastYear(history: History, now: number): Point[] {
  const from = now - YEAR;
  const inside = history.points.filter((point) => point.at >= from);
  const before = history.points.filter((point) => point.at < from).at(-1);
  const points = before ? [{ at: from, rating: before.rating }, ...inside] : inside;
  return points.length >= 2 ? points : history.points.slice(-2);
}

/**
 * The line of a history in a box `width` by `height`: time from left to
 * right, the highest rating at the top. One path, ready for `d`.
 */
export function chartPath(points: readonly Point[], width: number, height: number): string {
  if (points.length < 2) return '';
  const first = points[0]!.at;
  const span = Math.max(1, points.at(-1)!.at - first);
  const low = Math.min(...points.map((point) => point.rating));
  const high = Math.max(...points.map((point) => point.rating));
  const range = Math.max(1, high - low);
  const round = (value: number): number => Math.round(value * 10) / 10;
  return points.map((point, i) => `${i === 0 ? 'M' : 'L'}${round(((point.at - first) / span) * width)} ${round(height - ((point.rating - low) / range) * height)}`).join(' ');
}

/** "Rapid, ultimi 12 mesi: da 1760 a 1823. Il punto più alto è 1840." */
export function historyInWords(history: History, now: number): string {
  const points = lastYear(history, now);
  if (points.length < 2) return '';
  const from = points[0]!.rating;
  const to = points.at(-1)!.rating;
  const high = Math.max(...history.points.map((point) => point.rating));
  const recent = points[0]!.at >= now - YEAR - 86_400_000;
  const moved = from === to ? `fermo a ${to}` : `da ${from} a ${to}`;
  return `${history.name}, ${recent ? 'ultimi 12 mesi' : 'le ultime partite'}: ${moved}. Il punto più alto è ${high}.`;
}

/* ---------- two players ---------- */

export interface Cross {
  readonly games: number;
  readonly mine: number;
  readonly theirs: number;
}

/** `GET /api/crosstable/{me}/{them}`: `{ users: { id: score }, nbGames }`. */
export function readCross(raw: unknown, me: string, them: string): Cross | null {
  if (!isObject(raw) || !isObject(raw.users)) return null;
  const games = numberOf(raw.nbGames);
  const mine = numberOf(raw.users[me.toLowerCase()]);
  const theirs = numberOf(raw.users[them.toLowerCase()]);
  return games === undefined || mine === undefined || theirs === undefined ? null : { games, mine, theirs };
}

/** A score with its half point, as it is written in Italian: 1,5. */
export const scoreText = (score: number): string => String(score).replace('.', ',');

/** "Tra voi 3 partite: 2 a 1 per te." */
export function crossInWords(cross: Cross): string {
  if (cross.games === 0) return 'Non vi siete mai incontrati.';
  const games = cross.games === 1 ? 'Tra voi una partita' : `Tra voi ${cross.games} partite`;
  if (cross.mine === cross.theirs) return `${games}: ${scoreText(cross.mine)} pari.`;
  const [high, low] = cross.mine > cross.theirs ? [cross.mine, cross.theirs] : [cross.theirs, cross.mine];
  return `${games}: ${scoreText(high)} a ${scoreText(low)} per ${cross.mine > cross.theirs ? 'te' : 'l’avversario'}.`;
}

/* ---------- dates and sums, in words ---------- */

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const monthOf = (at: number): string => {
  const date = new Date(at);
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

/** "Su Lichess da marzo 2021" */
export const sinceInWords = (since: number): string => `Su Lichess da ${monthOf(since)}`;

/** Days of the calendar between two moments, in local time. */
function daysBetween(then: number, now: number): number {
  const day = (at: number): number => {
    const date = new Date(at);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return Math.round((day(now) - day(then)) / 86_400_000);
}

/** "visto oggi", "visto ieri", "visto 3 giorni fa", "visto a marzo 2024" */
export function seenInWords(seen: number, now: number): string {
  const days = daysBetween(seen, now);
  if (days <= 0) return 'visto oggi';
  if (days === 1) return 'visto ieri';
  if (days <= 30) return `visto ${days} giorni fa`;
  return `visto a ${monthOf(seen)}`;
}

/** Thousands with the point, as in Italian: 12.480. */
export const count = (value: number): string => String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, '.');

/** "412 ore di gioco", "40 minuti di gioco" */
export function playedInWords(seconds: number): string {
  const hours = Math.round(seconds / 3600);
  if (hours >= 2) return `${count(hours)} ore di gioco`;
  const minutes = Math.round(seconds / 60);
  return minutes === 1 ? 'un minuto di gioco' : `${minutes} minuti di gioco`;
}

/** "1.204 partite: 590 vinte, 71 patte, 543 perse." */
export function countsInWords(counts: NonNullable<Profile['counts']>): string {
  if (counts.all === 0) return 'Nessuna partita.';
  const games = counts.all === 1 ? 'Una partita' : `${count(counts.all)} partite`;
  return `${games}: ${count(counts.win)} vinte, ${count(counts.draw)} patte, ${count(counts.loss)} perse.`;
}

/** "+8", "−12", and nothing for a rating that did not move. */
export const progressText = (progress: number): string => (progress === 0 ? '' : progress > 0 ? `+${progress}` : `−${-progress}`);
