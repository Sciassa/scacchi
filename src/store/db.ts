/**
 * What the app remembers in this browser: games and their analysis,
 * exercises, answers about openings. IndexedDB, with a numbered schema and
 * one migration per number.
 *
 * Nothing here is required for the app to work. If the browser has no
 * IndexedDB, refuses it (private windows) or runs out of room, the same
 * stores live in memory for as long as the page does.
 */

/** Every store, with the type of what it holds. Add a store: add a migration. */
export interface Schema {
  /** A game as Lichess exports it, plus when we last asked. Key: the game id. */
  games: { readonly id: string; readonly at: number };
  /** A position to train, with its place in the calendar. Key: its own id. */
  exercises: { readonly id: string; readonly due: number };
  /** Answers worth keeping (openings, tablebase, evaluations). Key: the question. */
  cache: { readonly key: string; readonly at: number };
  /** Single values: where the import arrived, the copy of the repertoire, the choices. */
  meta: { readonly key: string };
  /** What still has to be told to Lichess (puzzle results). Key: its own id. */
  outbox: { readonly id: string; readonly at: number };
  /** What the engine found in a game, finished or not. Key: the game id. */
  engine: { readonly id: string; readonly at: number };
}
export type StoreName = keyof Schema;

const KEY: Readonly<Record<StoreName, string>> = { games: 'id', exercises: 'id', cache: 'key', meta: 'key', outbox: 'id', engine: 'id' };

/**
 * One step per version, never edited after it has shipped: version N is
 * reached by running steps 0…N-1 in order, from wherever the browser was.
 */
export const MIGRATIONS: readonly ((db: IDBDatabase, tx: IDBTransaction) => void)[] = [
  // 1: the first schema.
  (db) => {
    db.createObjectStore('games', { keyPath: 'id' }).createIndex('at', 'at');
    db.createObjectStore('exercises', { keyPath: 'id' }).createIndex('due', 'due');
    db.createObjectStore('cache', { keyPath: 'key' }).createIndex('at', 'at');
    db.createObjectStore('meta', { keyPath: 'key' });
    db.createObjectStore('outbox', { keyPath: 'id' }).createIndex('at', 'at');
  },
  // 2: the analysis of the engine, game by game.
  (db) => {
    db.createObjectStore('engine', { keyPath: 'id' }).createIndex('at', 'at');
  },
];
export const VERSION = MIGRATIONS.length;

export interface Table<T> {
  get(key: string): Promise<T | undefined>;
  all(): Promise<T[]>;
  count(): Promise<number>;
  put(value: T): Promise<void>;
  putAll(values: readonly T[]): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

export interface Database {
  /** 'disk' when IndexedDB answers, 'memory' when the page is all there is. */
  readonly kind: 'disk' | 'memory';
  table<N extends StoreName, T extends Schema[N] = Schema[N]>(name: N): Table<T>;
  /** Forgets everything in every store. */
  wipe(): Promise<void>;
  close(): void;
}

/** Shown in Aspetto: where the data is, and whether the last write found room. */
export const storage: { kind: 'disk' | 'memory'; full: boolean } = { kind: 'memory', full: false };

const wait = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
  });

function memoryTable<T>(key: string, rows = new Map<string, T>()): Table<T> {
  const id = (value: T): string => String((value as Record<string, unknown>)[key]);
  return {
    get: (k) => Promise.resolve(rows.get(k)),
    all: () => Promise.resolve([...rows.values()]),
    count: () => Promise.resolve(rows.size),
    put: (value) => Promise.resolve(void rows.set(id(value), value)),
    putAll: (values) => Promise.resolve(values.forEach((value) => rows.set(id(value), value))),
    delete: (k) => Promise.resolve(void rows.delete(k)),
    clear: () => Promise.resolve(rows.clear()),
  };
}

export function memoryDatabase(): Database {
  const tables = new Map<StoreName, Table<unknown>>();
  const table = (name: StoreName): Table<unknown> => tables.get(name) ?? (tables.set(name, memoryTable(KEY[name])), tables.get(name)!);
  return {
    kind: 'memory',
    table: <N extends StoreName, T extends Schema[N]>(name: N) => table(name) as Table<T>,
    wipe: async () => void (await Promise.all([...tables.values()].map((t) => t.clear()))),
    close: () => {},
  };
}

/**
 * A table on disk. A write that finds no room is kept in memory instead, and
 * what is read comes from both: the app goes on, and loses that part with the page.
 */
function diskTable<T>(db: IDBDatabase, name: StoreName, gone: () => boolean = () => false): Table<T> {
  const spill = new Map<string, T>();
  const overflow = memoryTable<T>(KEY[name], spill);
  const store = (mode: IDBTransactionMode): IDBObjectStore => db.transaction(name, mode).objectStore(name);
  const write = async (values: readonly T[]): Promise<void> => {
    // The archive became somebody else's while this was on its way: there is nowhere to write it.
    if (gone()) return;
    try {
      const tx = db.transaction(name, 'readwrite');
      const target = tx.objectStore(name);
      for (const value of values) target.put(value);
      await done(tx);
    } catch {
      storage.full = true;
      await overflow.putAll(values);
    }
  };
  const all = async (): Promise<T[]> => {
    if (gone()) return [];
    const rows = (await wait(store('readonly').getAll())) as T[];
    if (spill.size === 0) return rows;
    const id = (value: T): string => String((value as Record<string, unknown>)[KEY[name]]);
    return [...rows.filter((row) => !spill.has(id(row))), ...spill.values()];
  };
  return {
    // A database that was closed (its owner left) answers as an empty one: asking it would throw.
    get: async (key) => (gone() ? undefined : (spill.get(key) ?? ((await wait(store('readonly').get(key))) as T | undefined))),
    all,
    count: async () => (gone() ? 0 : spill.size === 0 ? wait(store('readonly').count()) : (await all()).length),
    put: (value) => write([value]),
    putAll: (values) => write(values),
    delete: async (key) => {
      spill.delete(key);
      if (!gone()) await wait(store('readwrite').delete(key));
    },
    clear: async () => {
      spill.clear();
      if (!gone()) await wait(store('readwrite').clear());
    },
  };
}

/** Opens (and brings up to date) the database with this name. Never rejects. */
export async function openDatabase(name: string, factory: IDBFactory | undefined = globalThis.indexedDB, migrations = MIGRATIONS): Promise<Database> {
  if (!factory) return memoryDatabase();
  try {
    const request = factory.open(name, migrations.length);
    request.onupgradeneeded = (event) => {
      const tx = request.transaction!;
      for (let step = event.oldVersion; step < migrations.length; step++) migrations[step]!(request.result, tx);
    };
    // Another tab holds an older version open: do not wait for it for ever.
    request.onblocked = () => {};
    const db = await wait(request);
    // A newer version of the app opened it in another tab: let it upgrade.
    let closed = false;
    db.onversionchange = () => {
      closed = true;
      db.close();
    };
    const tables = new Map<StoreName, Table<unknown>>();
    storage.kind = 'disk';
    return {
      kind: 'disk',
      table: <N extends StoreName, T extends Schema[N]>(store: N) => {
        if (!tables.has(store)) tables.set(store, diskTable<unknown>(db, store, () => closed));
        return tables.get(store) as Table<T>;
      },
      wipe: async () => {
        for (const store of Object.keys(KEY) as StoreName[]) await diskTable(db, store).clear();
        tables.clear();
      },
      close: () => {
        closed = true;
        db.close();
      },
    };
  } catch {
    // Forbidden, broken or from a newer version of the app: the page is all there is.
    return memoryDatabase();
  }
}

let current: { name: string; opening: Promise<Database> } | null = null;

/** The database of who is using the app: one per account, and one for the demo. */
const onSwitch: (() => void)[] = [];
/** Calls `listener` when the archive becomes somebody else's: what was read from the old one is stale. */
export function onDatabaseChange(listener: () => void): () => void {
  onSwitch.push(listener);
  return () => void onSwitch.splice(onSwitch.indexOf(listener) >>> 0, 1);
}

export function useDatabase(owner: string): void {
  const name = `scacchi-${owner}`;
  if (current?.name === name) return;
  void current?.opening.then((db) => db.close());
  storage.kind = 'memory';
  storage.full = false;
  current = { name, opening: openDatabase(name) };
  for (const listener of onSwitch) listener();
}

/** The archive was emptied by its owner: whoever read from it reads again, as for a new owner. */
export function databaseEmptied(): void {
  for (const listener of onSwitch) listener();
}

export function database(): Promise<Database> {
  if (!current) useDatabase('demo');
  return current!.opening;
}

export const table = async <N extends StoreName, T extends Schema[N] = Schema[N]>(name: N): Promise<Table<T>> => (await database()).table<N, T>(name);

/** A single remembered value. */
export async function recall<T>(key: string): Promise<T | undefined> {
  const row = await (await table<'meta', { key: string; value: T }>('meta')).get(key);
  return row?.value;
}
export async function remember(key: string, value: unknown): Promise<void> {
  await (await table<'meta', { key: string; value: unknown }>('meta')).put({ key, value });
}
