import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';

import { memoryDatabase, MIGRATIONS, openDatabase, storage, VERSION } from './db';

const game = (id: string, at = 1): { id: string; at: number; moves: string } => ({ id, at, moves: 'e4 e5' });

describe('the archive in this browser', () => {
  it('creates every store at the current version', async () => {
    const factory = new IDBFactory();
    const db = await openDatabase('scacchi-test', factory);
    expect(db.kind).toBe('disk');
    for (const name of ['games', 'exercises', 'cache', 'meta', 'outbox', 'engine'] as const) expect(await db.table(name).count()).toBe(0);
    expect((await factory.databases())[0]).toMatchObject({ name: 'scacchi-test', version: VERSION });
    db.close();
  });

  it('keeps what is written, also after closing and opening again', async () => {
    const factory = new IDBFactory();
    let db = await openDatabase('scacchi-test', factory);
    await db.table('games').putAll([game('a', 2), game('b', 1)]);
    await db.table('games').put(game('a', 3));
    db.close();
    db = await openDatabase('scacchi-test', factory);
    expect(await db.table('games').count()).toBe(2);
    expect(await db.table('games').get('a')).toEqual(game('a', 3));
    await db.table('games').delete('a');
    expect((await db.table('games').all()).map((g) => g.id)).toEqual(['b']);
    await db.wipe();
    expect(await db.table('games').count()).toBe(0);
    db.close();
  });

  it('answers as an empty archive once closed, without throwing', async () => {
    // The owner changes (demo, then the account) while something read before is still on its way.
    const factory = new IDBFactory();
    const db = await openDatabase('scacchi-test', factory);
    const games = db.table('games');
    await games.put(game('a'));
    db.close();
    storage.full = false;
    expect(await games.get('a')).toBeUndefined();
    expect(await games.all()).toEqual([]);
    expect(await games.count()).toBe(0);
    await games.put(game('late'));
    await games.delete('a');
    expect(storage.full).toBe(false);
    const again = await openDatabase('scacchi-test', factory);
    expect((await again.table('games').all()).map((g) => g.id)).toEqual(['a']);
    again.close();
  });

  it('brings an archive of the first version to this one, with its games, and a place for the engine', async () => {
    const factory = new IDBFactory();
    const old = await openDatabase('scacchi-test', factory, MIGRATIONS.slice(0, 1));
    await old.table('games').put(game('kept'));
    old.close();

    const db = await openDatabase('scacchi-test', factory);
    expect(db.kind).toBe('disk');
    expect(await db.table('games').get('kept')).toEqual(game('kept'));
    await db.table('engine').put({ id: 'kept', at: 1 });
    expect(await db.table('engine').count()).toBe(1);
    db.close();
  });

  it('migrates step by step from any older version, keeping the data', async () => {
    const factory = new IDBFactory();
    const first = MIGRATIONS.slice(0, 1);
    const old = await openDatabase('scacchi-test', factory, first);
    await old.table('games').put(game('kept'));
    old.close();

    const steps: number[] = [];
    const next = [
      ...first,
      (db: IDBDatabase) => {
        steps.push(2);
        db.createObjectStore('second', { keyPath: 'id' });
      },
      (db: IDBDatabase, tx: IDBTransaction) => {
        steps.push(3);
        tx.objectStore('games').createIndex('speed', 'speed');
        db.deleteObjectStore('second');
      },
    ];
    const db = await openDatabase('scacchi-test', factory, next);
    expect(steps).toEqual([2, 3]);
    expect(await db.table('games').get('kept')).toEqual(game('kept'));
    db.close();
    // Opening again runs nothing.
    (await openDatabase('scacchi-test', factory, next)).close();
    expect(steps).toEqual([2, 3]);
  });

  it('works in memory when the browser has no IndexedDB', async () => {
    const db = await openDatabase('scacchi-test', undefined);
    expect(db.kind).toBe('memory');
    await db.table('games').put(game('a'));
    expect(await db.table('games').get('a')).toEqual(game('a'));
    expect(await db.table('games').count()).toBe(1);
  });

  it('works in memory when IndexedDB refuses to open', async () => {
    const broken = {
      open: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    } as unknown as IDBFactory;
    const db = await openDatabase('scacchi-test', broken);
    expect(db.kind).toBe('memory');
    await db.table('meta').put({ key: 'k' });
    expect(await db.table('meta').count()).toBe(1);
  });

  it('works in memory when the database comes from a newer version of the app', async () => {
    const factory = new IDBFactory();
    (await openDatabase('scacchi-test', factory, [...MIGRATIONS, () => {}, () => {}])).close();
    const db = await openDatabase('scacchi-test', factory);
    expect(db.kind).toBe('memory');
  });

  it('when there is no room left, keeps the new things in memory and goes on', async () => {
    const factory = new IDBFactory();
    const db = await openDatabase('scacchi-test', factory);
    const games = db.table('games');
    await games.put(game('on-disk'));
    storage.full = false;
    // A value IndexedDB cannot store stands for a disk that is full: the write fails.
    const tooMuch = { id: 'spilled', at: 5, fn: () => {} } as unknown as { id: string; at: number };
    await games.put(tooMuch);
    expect(storage.full).toBe(true);
    expect(await games.get('spilled')).toBe(tooMuch);
    expect((await games.all()).map((g) => g.id).sort()).toEqual(['on-disk', 'spilled']);
    db.close();
  });

  it('the memory database forgets on request', async () => {
    const db = memoryDatabase();
    await db.table('exercises').put({ id: 'x', due: 1 });
    await db.wipe();
    expect(await db.table('exercises').count()).toBe(0);
  });
});
