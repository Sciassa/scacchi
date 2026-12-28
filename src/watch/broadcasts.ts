/**
 * The broadcasts Lichess lists (`/api/broadcast/top`): which rounds are being
 * played now, which come next, which have just ended. Nothing is judged
 * here: the three groups follow the fields of each round.
 */

export interface Listed {
  readonly tourId: string;
  readonly tourName: string;
  readonly roundId: string;
  readonly roundName: string;
  /** Milliseconds; missing when Lichess does not know yet. */
  readonly startsAt?: number;
  /** "Starts when the round before it ends". */
  readonly afterPrevious: boolean;
  readonly ongoing: boolean;
  readonly finishedAt?: number;
  readonly url: string;
  /** Where it is played and with which time control, as the organisers wrote them. */
  readonly place?: string;
  readonly time?: string;
}

export interface Top {
  readonly live: readonly Listed[];
  readonly upcoming: readonly Listed[];
  readonly recent: readonly Listed[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const num = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

/** One entry of the list, or null when it is not a round that can be named. */
export function readListed(raw: unknown): Listed | null {
  if (!isObject(raw) || !isObject(raw.tour) || !isObject(raw.round)) return null;
  const { tour, round } = raw;
  const tourId = str(tour.id);
  const roundId = str(round.id);
  const tourName = str(tour.name);
  if (!tourId || !roundId || !tourName) return null;
  const info = isObject(tour.info) ? tour.info : {};
  const startsAt = num(round.startsAt);
  const finishedAt = num(round.finishedAt);
  const place = str(info.location);
  const time = str(info.tc);
  return {
    tourId,
    tourName,
    roundId,
    roundName: str(round.name) ?? '',
    ...(startsAt !== undefined ? { startsAt } : {}),
    afterPrevious: round.startsAfterPrevious === true,
    ongoing: round.ongoing === true,
    ...(finishedAt !== undefined ? { finishedAt } : {}),
    url: str(round.url) ?? str(tour.url) ?? '',
    ...(place ? { place } : {}),
    ...(time ? { time } : {}),
  };
}

const isOver = (raw: unknown, listed: Listed): boolean => listed.finishedAt !== undefined || (isObject(raw) && isObject(raw.round) && raw.round.finished === true);

/**
 * The list, in three groups and in the order Lichess gives: a round is live
 * when Lichess says `ongoing`, over when it has an end, and to come otherwise.
 */
export function readTop(raw: unknown): Top {
  const live: Listed[] = [];
  const upcoming: Listed[] = [];
  const recent: Listed[] = [];
  const seen: string[] = [];
  const take = (entry: unknown): void => {
    const listed = readListed(entry);
    if (!listed || seen.includes(listed.roundId)) return;
    seen.push(listed.roundId);
    if (listed.ongoing) live.push(listed);
    else if (isOver(entry, listed)) recent.push(listed);
    else upcoming.push(listed);
  };
  if (isObject(raw)) {
    for (const entry of Array.isArray(raw.active) ? raw.active : []) take(entry);
    for (const entry of Array.isArray(raw.upcoming) ? raw.upcoming : []) take(entry);
    const past = isObject(raw.past) && Array.isArray(raw.past.currentPageResults) ? raw.past.currentPageResults : [];
    for (const entry of past) take(entry);
  }
  // The soonest first, the most recent first.
  upcoming.sort((a, b) => (a.startsAt ?? Infinity) - (b.startsAt ?? Infinity));
  recent.sort((a, b) => (b.finishedAt ?? b.startsAt ?? 0) - (a.finishedAt ?? a.startsAt ?? 0));
  return { live, upcoming, recent };
}

const DAY = 86_400_000;

/** The calendar day of a moment, in the user's own zone (or the one given): days are counted there, not in blocks of 24 hours. */
function dayIn(ms: number, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...(timeZone ? { timeZone } : {}) }).formatToParts(new Date(ms));
  const get = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  return Math.round(Date.UTC(get('year'), get('month') - 1, get('day')) / DAY);
}

const clockIn = (ms: number, timeZone?: string): string => new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) }).format(new Date(ms));
const dateIn = (ms: number, timeZone?: string): string => new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', ...(timeZone ? { timeZone } : {}) }).format(new Date(ms)).replace(/\./g, '');

/** When a round begins, in the user's own time: "oggi alle 15:30", "domani alle 09:00", "sab 3 gen alle 15:00". */
export function startText(round: Pick<Listed, 'startsAt' | 'afterPrevious'>, now: number, timeZone?: string): string {
  if (round.startsAt === undefined) return round.afterPrevious ? 'Quando finisce il turno prima' : 'Orario non indicato';
  const away = dayIn(round.startsAt, timeZone) - dayIn(now, timeZone);
  const at = `alle ${clockIn(round.startsAt, timeZone)}`;
  if (away === 0) return round.startsAt < now ? `Doveva iniziare oggi ${at}` : `Oggi ${at}`;
  if (away === 1) return `Domani ${at}`;
  if (away === -1) return `Doveva iniziare ieri ${at}`;
  const date = dateIn(round.startsAt, timeZone);
  return away < 0 ? `Doveva iniziare ${date} ${at}` : `${date[0]!.toUpperCase()}${date.slice(1)} ${at}`;
}

/** When a round ended, in the user's own time: "Finito oggi alle 18:02", "Finito ieri", "Finito sab 3 gen". */
export function endText(round: Pick<Listed, 'finishedAt'>, now: number, timeZone?: string): string {
  if (round.finishedAt === undefined) return 'Finito';
  const away = dayIn(now, timeZone) - dayIn(round.finishedAt, timeZone);
  if (away <= 0) return `Finito oggi alle ${clockIn(round.finishedAt, timeZone)}`;
  if (away === 1) return 'Finito ieri';
  return `Finito ${dateIn(round.finishedAt, timeZone)}`;
}

/**
 * When a list kept from before was given by Lichess, to complete «l'elenco
 * è quello…»: "delle 14:32", "di ieri alle 14:32", "del 3 gennaio alle 14:32".
 */
export function keptText(at: number, now: number, timeZone?: string): string {
  const zone = timeZone ? { timeZone } : {};
  const hour = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', ...zone }).format(new Date(at));
  const days = Math.round((dayIn(now, timeZone) - dayIn(at, timeZone)) / DAY);
  if (days <= 0) return `delle ${hour}`;
  if (days === 1) return `di ieri alle ${hour}`;
  return `del ${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', ...zone }).format(new Date(at))} alle ${hour}`;
}
