/** Asking the tablebase of Lichess, with what it already said kept in the archive. */
import { LichessError, pauseLeft, request } from '../lichess/http.svelte';
import { table } from '../store/db';
import { positionKey } from './exercises';
import { readTable, type Table } from './endings';

interface Kept {
  readonly key: string;
  readonly at: number;
  readonly raw: unknown;
}

const cache = () => table<'cache', Kept>('cache');
const memory = new Map<string, Table | null>();

/**
 * What the tablebase says of a position. Null when it does not have it
 * (in the demo: outside the recorded lines). Throws when it cannot be asked.
 */
export async function askTable(fen: string): Promise<Table | null> {
  const key = `tb:${positionKey(fen)}`;
  if (memory.has(key)) return memory.get(key)!;
  const kept = await cache()
    .then((store) => store.get(key))
    .catch(() => undefined);
  let found = kept ? readTable(kept.raw) : null;
  if (!found) {
    // During the minute Lichess asked for, say so at once instead of waiting in silence.
    if (pauseLeft() > 0) throw new LichessError('rate', 429);
    try {
      const raw = await request('/standard', { host: 'tablebase', query: { fen }, purpose: 'tablebase' });
      found = readTable(raw);
      if (found) void cache().then((store) => store.put({ key, at: Date.now(), raw }).catch(() => {}));
    } catch (error) {
      // «Not found» is an answer: the tablebase does not have the position. A fault of Lichess is not.
      if (!(error instanceof LichessError && error.kind === 'refused' && error.status < 500 && error.status !== 403)) throw error;
      found = null;
    }
  }
  memory.set(key, found);
  return found;
}
