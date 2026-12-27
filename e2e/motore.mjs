/**
 * The engine in the browser: the real one, in the production build, under
 * its Content-Security-Policy, against the fake Lichess.
 *
 *   node e2e/motore.mjs           everything
 *   node e2e/motore.mjs "fair"    only the groups whose name contains that text
 *
 * What is seen here: from the end of a game to its review without leaving
 * the app and without a click; that during a game no engine exists and its
 * file is not even asked for; that an analysis can be interrupted and goes
 * on from where it was; that it works without the network; that no worker
 * is left behind; that the app stays fluid while the engine works.
 */
import { cpus } from 'node:os';

import { startFakeLichess } from './fake-lichess.mjs';
import { check, clickMove, failed, grouping, launch, login, openPage, problems, says, settles, SHOTS, sleep, startApp } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4187);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

/** A quiet Italian game, 24 plies: long enough to see the analysis at work, and to interrupt it. */
const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 f1e1 a7a6 a2a4 c8e6 c4e6 f7e6 b2b4 c5a7 b1d2 d8e8 d2f1 f6h5'.split(' ');
/** How many engines the app may run at once on this machine: cores less two, from 1 to 6. */
const MOST = Math.min(6, Math.max(1, cpus().length - 2));

const hash = (page) => page.evaluate(() => location.hash);
const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const review = (page, id) => page.locator(`[data-review="${id}"][data-ready="true"]`);
const words = (page) => page.locator('.zone.left.review .words').innerText().catch(() => '');
const onTable = (page, g) => settles(() => page.locator(`.zone.mine[data-game="${g.id}"]`).isVisible(), 8000);
const over = (page) => settles(() => page.locator('.result').isVisible(), 8000);
const single = (id) => fake.log.filter((entry) => entry.method === 'POST' && entry.path === '/api/games/export/_ids' && entry.body === id);

/** The workers of the engine alive in a page, as the browser counts them. */
const engines = (page) => page.workers().filter((worker) => /stockfish/.test(worker.url())).length;
/** The requests of the files of the engine, so far. */
const engineFiles = (seen) => seen.requests.filter((url) => /\/engine\/stockfish/.test(url)).length;

/**
 * Before the app starts: the page writes down, in the order in which they
 * happen on its own thread, every engine it creates and ends, every search
 * it asks an engine, and every request that looks for an opponent. The
 * searches are kept across a reload, to see that nothing is asked twice.
 */
async function watch(page) {
  await page.addInitScript(() => {
    const order = (window.__order = []);
    const asked = () => JSON.parse(sessionStorage.getItem('__asked') ?? '[]');
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url, options) {
        super(url, options);
        this.__engine = /stockfish/.test(String(url));
        if (this.__engine) order.push('open');
      }
      postMessage(message, ...rest) {
        if (this.__engine && typeof message === 'string') {
          if (message.startsWith('position fen ')) this.__fen = message.slice(13);
          const lines = /^setoption name MultiPV value (\d+)/.exec(message);
          if (lines) this.__lines = lines[1];
          // A search is its nodes, its lines and its position: three lines on a position are another search.
          const go = /^go nodes (\d+)/.exec(message);
          if (go) sessionStorage.setItem('__asked', JSON.stringify([...asked(), `${go[1]}x${this.__lines ?? 1} ${this.__fen}`]));
        }
        return super.postMessage(message, ...rest);
      }
      terminate() {
        if (this.__engine) order.push('close');
        return super.terminate();
      }
    };
    const real = window.fetch;
    window.fetch = function (input, init) {
      const url = String(input?.url ?? input);
      if (/\/api\/board\/seek|\/api\/challenge\//.test(url)) order.push('seek');
      return real.call(this, input, init);
    };
  });
}
const order = (page) => page.evaluate(() => window.__order);
const asked = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('__asked') ?? '[]'));
/** How many searches were asked more than once. */
const twice = (list) => list.length - new Set(list).size;

/** What a store of the archive holds. */
const stored = (page, owner, store) =>
  page.evaluate(
    async ([name, store]) => {
      if (!(await indexedDB.databases()).some((db) => db.name === name)) return [];
      return new Promise((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(store)) return db.close(), resolve([]);
          const all = db.transaction(store).objectStore(store).getAll();
          all.onsuccess = () => (db.close(), resolve(all.result));
          all.onerror = () => (db.close(), reject(all.error));
        };
      });
    },
    [`scacchi-${owner}`, store],
  );
const recordOf = async (page, id, owner = fake.account.id) => (await stored(page, owner, 'engine')).find((record) => record.id === id);
/** Everything is found: the judgments, and the labels that come after them. */
const finished = (page, id, ms = 120_000) => settles(async () => (await recordOf(page, id))?.labelled === true, ms);
const found = (record) => (record?.first ?? []).filter(Boolean).length;

/** A logged-in page that writes down what its engines do. */
async function start() {
  const opened = await openPage(browser);
  await watch(opened.page);
  await login(opened.page, fake, BASE);
  // The games arrive by themselves after the login: wait for them, so that nothing else is in the way.
  await settles(async () => (await stored(opened.page, fake.account.id, 'games')).length > 5, 15_000);
  return opened;
}

/** Opens a game in Rivedi from its address and waits for it. */
async function openGame(page, id) {
  await to(page, `#/rivedi/${id}`);
  return settles(() => review(page, id).isVisible(), 8000);
}

/** The longest sample game Lichess has not analysed: the engine has work for a while. */
const longest = () => [...fake.sample.state.unanalysed].sort((a, b) => fake.sample.games.raw(b).moves.split(' ').length - fake.sample.games.raw(a).moves.split(' ').length)[0];

await group('From the game to its review: no click, no other window, no wait', async () => {
  const { page, seen, context } = await start();
  const g = fake.startGame({ color: 'white', source: 'lobby', moves: ITALIAN });
  check('the game takes the screen', await onTable(page, g));
  await sleep(1500);
  check('during the game: no engine, and its files were never asked for', engines(page) === 0 && engineFiles(seen) === 0 && (await order(page)).length === 0, `${engines(page)} ${engineFiles(seen)} ${(await order(page)).join(' ')}`);

  fake.opponent(g.id).resign();
  await over(page);
  const ended = Date.now();
  check('the game is over: the analysis starts by itself, while I look at the result', (await settles(() => engines(page) >= 1, 15_000)) && (await hash(page)) === '#/gioca', `${engines(page)} ${await hash(page)}`);
  console.log(`      engine at work ${Date.now() - ended} ms after the result`);
  check('never more engines than this machine allows', engines(page) <= MOST, `${engines(page)} of ${MOST}`);

  // Lichess is slow to give the game back: the review does not wait for it.
  fake.once(/POST \/api\/games\/export\/_ids/, { wait: 5000 });
  const rivedi = page.locator('.zone.mine .next a.b.main');
  check('the main action is "Rivedi"', (await rivedi.innerText()).trim() === 'Rivedi');
  await rivedi.click();
  check('Rivedi: the game is there at once, before Lichess answers', (await settles(() => review(page, g.id).isVisible(), 2500)) && single(g.id).length <= 1, String(single(g.id).length));
  check('the analysis is already on its way, or done', /Stockfish analizza la partita, qui\.|La tua precisione/.test(await words(page)), await words(page));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  check('the game can be walked meanwhile', await settles(async () => (await page.locator('.zone.left.review').getAttribute('data-ply')) === '1'));
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  check('first pass over: the summary, by Stockfish', await settles(async () => /La tua precisione/.test(await words(page)), 60_000), await words(page));
  check('it ends, and is kept with the version of the engine', (await finished(page, g.id)) && /^stockfish-19-lite-single\//.test((await recordOf(page, g.id)).version), JSON.stringify((await recordOf(page, g.id))?.version));
  check('when the work is over the engines are closed', await settles(() => engines(page) === 0, 10_000), String(engines(page)));
  const marks = await order(page);
  check('every engine created was ended', marks.filter((mark) => mark === 'open').length === marks.filter((mark) => mark === 'close').length, marks.join(' '));
  check('I never left the app: one window, one address', context.pages().length === 1 && seen.urls.every((url) => url.startsWith(BASE)), seen.urls.filter((url) => !url.startsWith(BASE)).join(' '));
  check('nothing asks me to go to Lichess', (await page.getByText('Analizza su Lichess').count()) === 0 && (await page.locator('.zone.left.review .actions a[href^="https://lichess.org"]').count()) === 0);
  check('no search was asked twice', twice(await asked(page)) === 0, String(twice(await asked(page))));
  await page.screenshot({ path: `${SHOTS}/motore-fine-partita.png` });
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1, `${fake.overlaps} ${fake.together}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Fair play: during a game the engine does not exist', async () => {
  const { page, seen, context } = await start();
  const id = longest();
  /** Starts the analysis of the long game and waits for the engines to be at work. */
  const atWork = async () => (await openGame(page, id)) && (await settles(async () => engines(page) >= 1 && found(await recordOf(page, id)) >= 2, 30_000));
  /** From `since` on: no engine alive, none created, no file of the engine asked for. */
  const none = async (since) => engines(page) === 0 && !(await order(page)).slice(since.marks).includes('open') && engineFiles(seen) === since.files;
  const now = async () => ({ marks: (await order(page)).length, files: engineFiles(seen) });

  // 1. A game begins while the engine works: started on the site of Lichess, not here.
  check('the engine is at work on an old game', await atWork());
  let g = fake.startGame({ color: 'black', source: 'friend', moves: [] });
  const began = Date.now();
  check('a game begins: every engine is ended at once', await settles(() => engines(page) === 0, 3000), String(engines(page)));
  console.log(`      engines gone ${Date.now() - began} ms after the game was announced`);
  let since = await now();
  await onTable(page, g);
  await to(page, `#/rivedi/${id}`);
  await sleep(1200);
  check('during the game: the address of a review opens nothing', (await page.locator('.zone.left.review').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
  fake.move(g.id, 'e2e4');
  await sleep(1200);
  check('during the game: no engine, none created, its files never asked for', await none(since), `${engines(page)} ${(await order(page)).slice(since.marks).join(' ')} ${engineFiles(seen) - since.files}`);

  // 2. The page is opened again in the middle of the game: an analysis waits in the archive, and stays there.
  await page.reload();
  await settles(() => fake.open('event').length === 1, 8000);
  await sleep(2500);
  check('a page opened during the game: no engine, though an analysis is waiting', engines(page) === 0 && (await order(page)).length === 0 && (await recordOf(page, id))?.done === false, `${engines(page)} ${(await order(page)).join(' ')} ${JSON.stringify((await recordOf(page, id))?.done)}`);
  const files = engineFiles(seen);
  await sleep(1000);
  check('a page opened during the game: the files of the engine are not asked for', engineFiles(seen) === files);
  fake.opponent(g.id).resign();
  check('the game is over and no other goes on: the analysis goes on by itself', await settles(() => engines(page) >= 1, 20_000), String(engines(page)));

  // 3. What goes on is not known: no stream of events.
  await context.setOffline(true);
  fake.cut('event');
  check('state unknown: every engine is ended', await settles(() => engines(page) === 0, 20_000), String(engines(page)));
  since = await now();
  await sleep(2500);
  check('state unknown: none is created', await none(since), `${engines(page)} ${(await order(page)).slice(since.marks).join(' ')}`);
  await context.setOffline(false);
  check('state known again: the analysis goes on', await settles(() => engines(page) >= 1, 30_000), String(engines(page)));

  // 4. Only a correspondence game: the engine stays closed, for every position.
  const letters = fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  check('correspondence: every engine is ended', await settles(() => engines(page) === 0, 5000), String(engines(page)));
  since = await now();
  await openGame(page, id);
  check('correspondence: the review says why there is no analysis', await says(page, 'Con una partita per corrispondenza in corso il motore resta spento'), await words(page));
  await sleep(2000);
  check('correspondence: no engine, none created, no file asked for', await none(since), `${engines(page)} ${(await order(page)).slice(since.marks).join(' ')}`);
  await page.screenshot({ path: `${SHOTS}/motore-corrispondenza.png` });
  fake.finish(letters.id, 'resign', 'black');
  check('correspondence over: the analysis goes on', await settles(() => engines(page) >= 1, 20_000), String(engines(page)));

  // 5. Looking for an opponent: the engine stops before the request leaves.
  since = await now();
  await page.keyboard.press('1');
  await page.getByRole('button', { name: /Cerca avversario|Un’altra 10\+0/ }).first().click();
  check('a search: it reaches Lichess', await settles(() => fake.seeks.size === 1, 6000));
  let marks = (await order(page)).slice(since.marks);
  check('a search: the engines were ended before the request left', marks.includes('close') && marks.includes('seek') && marks.lastIndexOf('close') < marks.indexOf('seek') && !marks.slice(marks.indexOf('seek')).includes('open'), marks.join(' '));
  await sleep(1500);
  check('while searching: no engine', engines(page) === 0 && !(await order(page)).slice(since.marks + marks.indexOf('seek')).includes('open'), String(engines(page)));
  g = fake.pair({ color: 'white' });
  await onTable(page, g);
  await sleep(1000);
  check('the game found: still none', engines(page) === 0);
  fake.finish(g.id, 'aborted');
  check('that game called off: the analysis goes on, and ends', (await settles(() => engines(page) >= 1, 20_000)) && (await finished(page, id)), JSON.stringify(found(await recordOf(page, id))));
  check('at the end no engine is left', await settles(() => engines(page) === 0, 10_000), String(engines(page)));
  marks = await order(page);
  check('every engine created was ended', marks.filter((mark) => mark === 'open').length === marks.filter((mark) => mark === 'close').length, marks.join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Fair play: the demo beside an account', async () => {
  /** A page of the same browser on the demo, on the list of its games. */
  const demoPage = async (context) => {
    const opened = await openPage(browser, { context });
    await watch(opened.page);
    await opened.page.goto(`${BASE}?demo#/rivedi`);
    return opened;
  };
  const unanalysed = async (page) => {
    await settles(async () => (await page.locator('.games .row').count()) > 5, 8000);
    return page.locator('.row', { hasText: 'da analizzare' }).evaluateAll((rows) => rows.map((row) => row.getAttribute('data-id')));
  };
  const closed = (page) => settles(() => page.getByText('Torna disponibile a fine partita').isVisible(), 6000);

  // 1. One tab plays, another opens the demo: the demo is closed, and does not touch the stream.
  const mine = await start();
  let g = fake.startGame({ color: 'white', source: 'lobby', moves: [] });
  await onTable(mine.page, g);
  const streams = fake.log.filter((entry) => entry.path === '/api/stream/event').length;
  let demo = await demoPage(mine.context);
  check('a game in the other tab: the demo is closed', await closed(demo.page));
  await to(demo.page, '#/rivedi/demo0013');
  await sleep(2500);
  check('a game in the other tab: no engine in the demo, none created, its files never asked for', engines(demo.page) === 0 && (await order(demo.page)).length === 0 && engineFiles(demo.seen) === 0, `${engines(demo.page)} ${(await order(demo.page)).join(' ')} ${engineFiles(demo.seen)}`);
  check('the demo has not opened a stream of its own, and the one of the game is still there', fake.open('event').length === 1 && fake.log.filter((entry) => entry.path === '/api/stream/event').length === streams, `${fake.open('event').length} ${fake.log.filter((entry) => entry.path === '/api/stream/event').length - streams}`);
  check('the tab that plays is still the one that plays', (await onTable(mine.page, g)) && (await mine.page.getByText('Gioca qui').count()) === 0);
  await demo.page.screenshot({ path: `${SHOTS}/motore-demo-chiusa.png` });

  // The game ends: the demo opens by itself, and its engine works.
  fake.opponent(g.id).resign();
  await over(mine.page);
  await to(demo.page, '#/rivedi');
  const ids = await unanalysed(demo.page);
  check('the game is over: the demo opens again', ids.length >= 1, ids.join(' '));
  await openGame(demo.page, ids[0]);
  check('and its engine works', await settles(() => engines(demo.page) >= 1, 20_000), `${engines(demo.page)} ${await words(demo.page)}`);

  // Another game, started on the site this time: the engine of the demo ends at once.
  g = fake.startGame({ color: 'black', source: 'friend', moves: [] });
  check('another game begins: the engine of the demo is ended at once', await settles(() => engines(demo.page) === 0, 3000), String(engines(demo.page)));
  check('and the demo is closed again', await closed(demo.page));
  fake.finish(g.id, 'aborted');
  check('that game called off: the demo opens again', await settles(() => review(demo.page, ids[0]).isVisible(), 8000));
  check('no errors in the console of the demo', problems(demo.seen).length === 0, problems(demo.seen).join(' | '));

  // 2. Only the demo is open, in a browser where an account is saved: it keeps watch by itself.
  await mine.page.close();
  check('the tab that played is gone: the demo takes the stream, and only that', await settles(() => fake.open('event').length === 1, 8000));
  await demo.page.close();
  await settles(() => fake.open('event').length === 0, 5000);
  const from = fake.log.length;
  demo = await demoPage(mine.context);
  check('the demo alone: it opens the stream of events', await settles(() => fake.open('event').length === 1, 8000));
  const again = await unanalysed(demo.page);
  await openGame(demo.page, again[0]);
  check('the demo alone: no game is going on, the engine works', (await settles(() => engines(demo.page) >= 1, 20_000)) || /La tua precisione/.test(await words(demo.page)), `${engines(demo.page)} ${await words(demo.page)}`);
  g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins on the site: the engine of the demo is ended at once', await settles(() => engines(demo.page) === 0, 3000), String(engines(demo.page)));
  check('the demo is closed, and the game is not played there', (await closed(demo.page)) && (await demo.page.locator(`.zone.mine[data-game="${g.id}"]`).count()) === 0);
  const asked = fake.log.slice(from).map((entry) => `${entry.method} ${entry.path}`);
  check('all the demo asked Lichess is the stream of events', asked.length > 0 && asked.every((line) => line === 'GET /api/stream/event'), [...new Set(asked)].join(' | '));

  // A tab that plays is opened: it takes the stream by itself, and the game is there.
  const real = await openPage(browser, { context: mine.context });
  await real.page.goto(`${BASE}#/gioca`);
  check('a tab that plays takes the stream from the demo by itself', (await onTable(real.page, g)) && (await real.page.getByText('Gioca qui').count()) === 0, await real.page.locator('.zone.right').innerText().catch(() => ''));
  check('one stream of events', await settles(() => fake.open('event').length === 1, 5000), String(fake.open('event').length));
  await sleep(1500);
  check('the demo is still closed, told by the tab that plays', (await closed(demo.page)) && engines(demo.page) === 0);
  fake.finish(g.id, 'aborted');
  check('the game is over: the demo opens again', await settles(() => review(demo.page, again[0]).isVisible(), 8000));
  check('no errors in the console', problems(demo.seen).length === 0 && problems(real.seen).length === 0, [...problems(demo.seen), ...problems(real.seen)].join(' | '));
  await mine.context.close();

  // 3. No account saved: the demo is as it was, and Lichess never hears of it.
  const before = fake.log.length;
  const plain = await openPage(browser);
  await watch(plain.page);
  await plain.page.goto(`${BASE}?demo#/rivedi`);
  const free = await unanalysed(plain.page);
  await openGame(plain.page, free[0]);
  check('without an account: the engine of the demo works', await settles(() => engines(plain.page) >= 1, 20_000), String(engines(plain.page)));
  check('without an account: Lichess is never asked anything', fake.log.length === before, fake.log.slice(before).map((entry) => entry.path).join(' '));
});

await group('Interruptions: a reload, another section, another game', async () => {
  const { page, seen } = await start();
  const id = longest();
  const total = fake.sample.games.raw(id).moves.split(' ').length + 1;

  // A reload in the middle.
  await openGame(page, id);
  check('the analysis is at work', await settles(async () => found(await recordOf(page, id)) >= 8, 60_000), String(found(await recordOf(page, id))));
  const before = found(await recordOf(page, id));
  await page.reload();
  await settles(() => review(page, id).isVisible(), 10_000);
  const shown = async () => Number(/^(\d+)/.exec(await page.locator('.zone.left.review .progress').innerText().catch(() => ''))?.[1] ?? -1);
  check('after a reload it goes on from where it was', await settles(async () => (await shown()) >= before || /La tua precisione/.test(await words(page)), 20_000), `${await shown()} of ${total}, ${before} before`);

  // Another section, and back.
  const there = found(await recordOf(page, id));
  await page.keyboard.press('6');
  await settles(async () => (await hash(page)) === '#/aspetto');
  check('in another section it goes on', await settles(async () => found(await recordOf(page, id)) > there || (await recordOf(page, id)).done, 30_000), `${found(await recordOf(page, id))} ${there}`);
  await page.keyboard.press('2');
  await openGame(page, id);
  check('it ends', await finished(page, id));
  check('back in Rivedi: the summary is there', await settles(async () => /La tua precisione/.test(await words(page)), 8000), await words(page));
  // Each interruption may leave behind the searches that were in flight: one for each engine.
  let again = twice(await asked(page));
  check('nothing was done twice, but for what the reload cut', again <= MOST, `${again} of ${(await asked(page)).length}`);
  check('one analysis of that game in the archive', (await stored(page, fake.account.id, 'engine')).filter((record) => record.id === id).length === 1 && (await stored(page, fake.account.id, 'games')).filter((game) => game.id === id).length === 1);

  // "Un'altra 10+0" while the game just played is being analysed.
  await page.keyboard.press('1');
  const g = fake.startGame({ color: 'white', source: 'lobby', moves: ITALIAN });
  await onTable(page, g);
  fake.opponent(g.id).resign();
  await over(page);
  check('the game just played is being analysed', await settles(() => engines(page) >= 1, 15_000));
  const mark = (await order(page)).length;
  await page.getByRole('button', { name: 'Un’altra 10+0' }).click();
  check('"Un’altra 10+0": the search reaches Lichess', await settles(() => fake.seeks.size === 1, 6000));
  const marks = (await order(page)).slice(mark);
  check('"Un’altra 10+0": the engines stop before the search leaves', marks.includes('close') && marks.lastIndexOf('close') < marks.indexOf('seek') && !marks.slice(marks.indexOf('seek')).includes('open'), marks.join(' '));
  check('"Un’altra 10+0": no engine while searching', await settles(() => engines(page) === 0, 3000), String(engines(page)));
  const next = fake.pair({ color: 'black' });
  await onTable(page, next);
  await sleep(800);
  check('during the next game: no engine', engines(page) === 0);
  fake.finish(next.id, 'aborted');
  check('after it: the analysis goes on by itself, and ends', await finished(page, g.id), String(found(await recordOf(page, g.id))));
  again = twice(await asked(page)) - again;
  check('nothing was done twice, but for what the search cut', again <= MOST, String(again));
  check('at the end no engine is left', await settles(() => engines(page) === 0, 10_000), String(engines(page)));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Without the network', async () => {
  // In the demo there is no account and no game to cheat in: the engine works offline too.
  const { page, seen, context } = await openPage(browser);
  await watch(page);
  await page.goto(`${BASE}?demo#/rivedi`);
  await settles(async () => (await page.locator('.games .row').count()) > 5, 8000);
  const ids = await page.locator('.row', { hasText: 'da analizzare' }).evaluateAll((rows) => rows.map((row) => row.getAttribute('data-id')));
  check('the demo has two games without analysis', ids.length >= 2, ids.join(' '));
  await openGame(page, ids[0]);
  check('with the network: the first game is analysed', await settles(async () => /La tua precisione/.test(await words(page)), 120_000));
  await settles(() => engines(page) === 0, 120_000);
  check('the files of the engine are kept for later', await settles(() => page.evaluate(async () => (await (await caches.open('scacchi-engine-19-lite')).keys()).length === 2), 8000));
  await context.setOffline(true);
  await page.keyboard.press('2');
  await settles(async () => (await page.locator('.games .row').count()) > 5, 8000);
  await openGame(page, ids[1]);
  check('without the network: the engine starts all the same', await settles(() => engines(page) >= 1, 20_000), `${engines(page)} ${await words(page)}`);
  check('without the network: the second game is analysed', await settles(async () => /La tua precisione/.test(await words(page)), 120_000), await words(page));
  await context.setOffline(false);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));

  // With an account, no network means not knowing whether a game goes on: the strict rule wins.
  const mine = await start();
  const id = longest();
  await mine.context.setOffline(true);
  fake.cut('event');
  await settles(() => mine.page.getByText('Torna disponibile').first().isVisible(), 20_000).catch(() => false);
  await to(mine.page, `#/rivedi/${id}`);
  await sleep(2500);
  check('with an account and no network: no engine, because a game might be going on', engines(mine.page) === 0 && (await order(mine.page)).length === 0, `${engines(mine.page)} ${(await order(mine.page)).join(' ')}`);
  await mine.context.setOffline(false);
});

await group('Twenty games in a row: no engine left behind', async () => {
  const { page, seen } = await start();
  const ids = [];
  let most = 0;
  for (let i = 0; i < 20; i++) {
    const g = fake.startGame({ color: 'white', source: 'lobby', moves: ITALIAN.slice(0, 4 + i) });
    if (!(await onTable(page, g))) throw new Error(`game ${i + 1} did not open`);
    check(`game ${i + 1}: no engine while it is played`, await settles(() => engines(page) === 0, 3000), String(engines(page)));
    fake.finish(g.id, 'resign', 'white');
    await over(page);
    ids.push(g.id);
    most = Math.max(most, engines(page));
    // Every other game is followed at once by the next one, while its analysis is still going.
    if (i % 2 === 0) await finished(page, g.id, 60_000);
    most = Math.max(most, engines(page));
  }
  check('all twenty are analysed in the end', await settles(async () => (await stored(page, fake.account.id, 'engine')).filter((record) => ids.includes(record.id) && record.labelled).length === 20, 240_000), String((await stored(page, fake.account.id, 'engine')).filter((record) => ids.includes(record.id) && record.labelled).length));
  check('no engine is left', await settles(() => engines(page) === 0, 10_000), String(engines(page)));
  const marks = await order(page);
  const opened = marks.filter((mark) => mark === 'open').length;
  check('every engine created was ended', opened === marks.filter((mark) => mark === 'close').length, `${opened} ${marks.length - opened}`);
  check('never more engines than this machine allows', most <= MOST, `${most} of ${MOST}`);
  const list = await asked(page);
  console.log(`      ${opened} engines created, ${list.length} searches, ${twice(list)} asked twice`);
  check('the positions of the opening were searched once, not twenty times', list.filter((line) => line.endsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).length <= 2, String(list.filter((line) => line.includes('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).length));
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1, `${fake.overlaps} ${fake.together}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

/**
 * demo0002 is a game Lichess analysed, in which the engine finds one Geniale
 * (25.Bxg6, a bishop for a pawn) and where 27.Qd3 is a Blunder of mine for
 * Lichess, which played 27.Bf5.
 */
const LABELS = 'demo0002';
const right = (page) => page.locator('.zone.right.review').innerText().catch(() => '');
const game = async (page, id) => (await stored(page, fake.account.id, 'games')).find((row) => row.id === id);

await group('The labels Lichess does not give: Geniale in Rivedi, and the judgments of Lichess untouched', async () => {
  const { page, seen } = await start();
  const theirs = fake.sample.games.raw(LABELS).analysis.map((entry) => entry.judgment?.name ?? '');
  check('a game Lichess analysed is opened', await openGame(page, LABELS));
  const summary = await words(page);
  check('its numbers are there at once, and they are of Lichess', /La tua precisione/.test(summary) && /secondo Lichess|Lichess non segnala|momento da rivedere/.test(summary), summary);
  check('the engine starts by itself, only for what Lichess does not give', await settles(() => engines(page) >= 1, 15_000), String(engines(page)));
  check('the labels arrive, and say whose they are', await settles(async () => /Secondo Stockfish/.test(await words(page)), 180_000), await words(page));
  check('my Geniale is among them', (await page.locator('.praised button', { hasText: '25. Axg6' }).count()) === 1, await page.locator('.praised').innerText().catch(() => ''));
  check('when they are found the engines are closed', await settles(() => engines(page) === 0, 10_000), String(engines(page)));

  const record = await recordOf(page, LABELS);
  check('no second pass on a game Lichess judged: the first, and three lines where a label could be earned', record.again.length === 0 && record.second.every((found) => !found) && record.wide.length > 0 && record.wide.length < record.moves.length / 2, `${record.again.length} ${record.wide.length} of ${record.moves.length}`);
  const kept = await game(page, LABELS);
  check('the analysis is still the one of Lichess, judgment by judgment', kept.by === undefined && kept.analysis.map((entry) => entry.judgment ?? '').join() === theirs.join());
  check('the labels are stored with the game, and none is on a move Lichess judged', kept.labels[48]?.kind === 'brilliant' && Object.keys(kept.labels).every((ply) => !theirs[ply]), JSON.stringify(kept.labels[48]));
  const brilliant = Object.values(kept.labels).filter((praise) => praise.kind === 'brilliant').length;
  check('Geniale is rare: one or two in this game', brilliant >= 1 && brilliant <= 2, String(brilliant));
  check('the accuracy is still the one of Lichess', (await words(page)).includes(`${Math.round(fake.sample.games.raw(LABELS).players.white.analysis.accuracy)}%`), await words(page));

  // On the board: the whole effect, the room in its colour, and a sentence that can be checked.
  await page.locator('.praised button', { hasText: '25. Axg6' }).click();
  check('Geniale: the large word, on the move', await settles(async () => (await page.locator('.judged h2').innerText().catch(() => '')) === 'Geniale'), await words(page));
  check('Geniale: what is offered, and whose first choice it is', (await words(page)).replace(/\s+/g, ' ').includes('Offre l’Alfiere in g6. È la prima scelta di Stockfish.'), await words(page));
  check('Geniale: its mark is on the line of the game, with its symbol because the move is mine', (await page.locator('.strip .mark[data-kind="brilliant"]:not(.theirs)').count()) >= 1, String(await page.locator('.strip .mark[data-kind="brilliant"]').count()));
  await page.keyboard.press('ArrowLeft');
  await sleep(300);
  await page.keyboard.press('ArrowRight');
  check('stepping onto it plays the effect: animations run on the board', await settles(() => page.evaluate(() => document.querySelector('.stage .cb').getAnimations({ subtree: true }).length > 0), 2000));
  await page.screenshot({ path: `${SHOTS}/motore-geniale.png` });

  // La migliore is said beside its move, without the large word.
  const best = Object.entries(kept.labels).find(([ply, praise]) => praise.kind === 'best' && Number(ply) % 2 === 0);
  if (best) {
    await to(page, `#/rivedi/${LABELS}/${Number(best[0]) + 1}`);
    check('La migliore: a quiet line, no large word', (await settles(async () => (await words(page)).includes('La migliore: è la prima scelta di Stockfish.'))) && (await page.locator('.judged').count()) === 0, await words(page));
  }

  // Found once: a reload shows them without any engine.
  const before = (await asked(page)).length;
  await page.reload();
  await settles(() => review(page, LABELS).isVisible(), 8000);
  await page.keyboard.press('Home');
  check('after a reload the labels are there', await settles(async () => /Secondo Stockfish/.test(await words(page)), 5000), await words(page));
  await sleep(2500);
  check('and nothing is asked of an engine again', engines(page) === 0 && (await asked(page)).length === before && (await order(page)).length === 0, `${engines(page)} ${(await asked(page)).length - before}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('After an error: what to play, how it is punished, another move, try here', async () => {
  const { page, seen } = await start();
  await to(page, `#/rivedi/${LABELS}/53`);
  await settles(() => review(page, LABELS).isVisible(), 8000);
  check('27.Qd3 is an error of mine for Lichess', (await settles(async () => /Errore grave/.test(await words(page)))) && /Lichess giocava Af5\./.test(await words(page)), await words(page));
  check('the second board offers both: what to play, and how it is punished', await settles(async () => /Cosa giocare/.test(await right(page)) && /Come ti punisce/.test(await right(page)), 120_000), await right(page));
  check('whose the second line is: said in words', (await words(page)).includes('«Come ti punisce» è la linea di Stockfish.'), await words(page));
  await page.locator('.zone.right.review [role=radio]', { hasText: 'Come ti punisce' }).click();
  check('the punishment begins with the move of the other side', await settles(async () => /27… \S+/.test((await page.locator('.zone.right.review .moves').innerText()).replace(/\s+/g, ' ')), 4000), await right(page));
  await page.screenshot({ path: `${SHOTS}/motore-punisce.png` });
  // The labels are still on their way, or done: either way wait, so that the counts below are of what is asked by hand.
  await finished(page, LABELS, 180_000);
  await settles(() => engines(page) === 0, 15_000);

  // Find the move, with another move: the engine looks at it.
  await page.getByRole('button', { name: 'Trova la mossa' }).click();
  await settles(async () => /Trova la mossa/.test(await words(page)));
  await clickMove(page, 'c2', 'e4');
  check('another move: Stockfish looks at it, with one engine', await settles(async () => /Stockfish guarda la tua mossa\./.test(await words(page)) || /C’è di meglio/.test(await words(page))), await words(page));
  check('it has better, and says by how much', await settles(async () => /C’è di meglio/.test(await words(page)), 40_000) && /perde più di 2 punti di probabilità di vittoria/.test(await words(page)), await words(page));
  check('one engine at most answered', engines(page) <= 1, String(engines(page)));
  check('the second board shows how Stockfish answers', /Come risponde Stockfish/.test(await right(page)) && /27… hxg6/.test((await right(page)).replace(/\s+/g, ' ')), await right(page));
  check('never "wrong"', !/sbagliat/i.test(await words(page)));
  await clickMove(page, 'g6', 'f5');
  check('the move of Lichess is La migliore', await settles(async () => (await page.locator('.judged h2').innerText().catch(() => '')) === 'La migliore'), await words(page));
  await page.keyboard.press('Escape');

  // Try here: any move, for both sides, and one gesture back.
  await settles(async () => /Errore grave/.test(await words(page)));
  await page.getByRole('button', { name: 'Prova qui' }).click();
  const value = page.locator('.words .value');
  check('try here: Stockfish evaluates the position', (await settles(async () => /^[+−]\d+,\d$|^0,0$|^[−]?#\d+$/.test((await value.innerText().catch(() => '')).trim()), 30_000)) && (await says(page, 'Vantaggio del Bianco secondo Stockfish.')), await words(page));
  const first = (await value.innerText()).trim();
  await clickMove(page, 'g8', 'h8');
  check('a move of the other side is played', await settles(async () => (await value.getAttribute('data-trial')) === '1'));
  check('the evaluation follows it', await settles(async () => !(await value.evaluate((el) => el.classList.contains('dim'))) && (await value.innerText()).trim() !== first && (await value.innerText()).trim() !== '…', 30_000), `${first} -> ${await value.innerText()}`);
  check('the moves tried are written, and the line of Stockfish is beside', /27… Rh8/.test(await words(page)) && /Stockfish giocherebbe/.test(await right(page)), `${await words(page)} | ${await right(page)}`);
  await page.screenshot({ path: `${SHOTS}/motore-prova-qui.png` });
  await page.keyboard.press('Escape');
  check('one gesture goes back to the game, on the same move', (await settles(async () => /Errore grave/.test(await words(page)))) && (await hash(page)) === `#/rivedi/${LABELS}/53`, await hash(page));
  check('nothing goes on by itself: a little later the engine is closed', await settles(() => engines(page) === 0, 15_000), String(engines(page)));

  // Fair play: a game starts while a position is being tried.
  await page.getByRole('button', { name: 'Prova qui' }).click();
  await clickMove(page, 'g8', 'h8');
  await settles(() => engines(page) >= 1, 5000);
  const g = fake.startGame({ color: 'white', source: 'friend' });
  check('a game starts while I try a position: the engine is gone, and the game takes the screen', (await settles(() => engines(page) === 0, 3000)) && (await onTable(page, g)), String(engines(page)));
  await sleep(2000);
  check('and none comes back during the game', engines(page) === 0, String(engines(page)));
  fake.finish(g.id, 'aborted');
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The games of before: analysed while the app is still, one engine, never during a game', async () => {
  const { page, seen } = await start();
  await sleep(3000);
  check('with the switch off nothing starts by itself', engines(page) === 0 && (await order(page)).length === 0, `${engines(page)}`);
  await to(page, '#/aspetto');
  const toggle = page.getByRole('switch', { name: 'Analizza le partite vecchie' });
  await toggle.waitFor();
  check('the switch is in Aspetto', (await toggle.getAttribute('aria-checked')) === 'false');
  // What it should take first, as the archive is before anything is analysed.
  const wanted = (await stored(page, fake.account.id, 'games')).sort((a, b) => b.at - a.at).slice(0, 20).filter((row) => !row.analysis);
  await toggle.click();
  check('switched on, and remembered', (await toggle.getAttribute('aria-checked')) === 'true' && (await page.evaluate(() => localStorage.getItem('scacchi:motore'))) === '{"old":true}');
  check('not at once: only when the app has been still for a while', (await sleep(5000), engines(page) === 0), String(engines(page)));
  check('then one engine starts, by itself', await settles(() => engines(page) === 1, 30_000), String(engines(page)));
  let most = 0;
  for (let i = 0; i < 10; i++) {
    most = Math.max(most, engines(page));
    await sleep(300);
  }
  check('one engine, never more', most === 1, String(most));
  const first = await settles(async () => (await stored(page, fake.account.id, 'engine')).length > 0, 10_000);
  // On a fast machine the first game may be over already, and a second one begun: the first is the oldest record.
  const record = first ? (await stored(page, fake.account.id, 'engine')).sort((a, b) => a.at - b.at)[0] : null;
  check('it is one of the last twenty games, and the most recent that nobody analysed', record !== null && wanted[0]?.id === record.id, `${record?.id} ${wanted[0]?.id}`);

  // A game starts: it stops at once. It ends: the game just played comes first.
  const g = fake.startGame({ color: 'white', source: 'friend', moves: ITALIAN.slice(0, 6) });
  check('a game starts: the engine is gone', (await settles(() => engines(page) === 0, 3000)) && (await onTable(page, g)), String(engines(page)));
  await sleep(2500);
  check('and stays away for the whole game, however still the app is', engines(page) === 0, String(engines(page)));
  fake.finish(g.id, 'resign', 'white');
  await over(page);
  check('after the game its own analysis comes first', await settles(async () => (await recordOf(page, g.id)) !== undefined, 20_000));
  check('and what was found of the old game was kept', found(await recordOf(page, record.id)) > 0, String(found(await recordOf(page, record.id))));

  // Switched off: what is running stops, and nothing starts again.
  await finished(page, g.id, 90_000);
  await to(page, '#/aspetto');
  check('still again: the old games go on', await settles(() => engines(page) === 1, 40_000), String(engines(page)));
  await toggle.click();
  check('switched off: the engine stops', await settles(() => engines(page) === 0, 5000), String(engines(page)));
  await sleep(3000);
  check('and nothing starts again', engines(page) === 0, String(engines(page)));
  const marks = await order(page);
  check('every engine created was ended', marks.filter((mark) => mark === 'open').length === marks.filter((mark) => mark === 'close').length, marks.join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('It stays fluid while the engine works', async () => {
  const { page, seen } = await start();
  const id = longest();
  /** Frames and long tasks of the page for a while, and how often the line of the advantage was redrawn. */
  const measure = (ms) =>
    page.evaluate(
      (ms) =>
        new Promise((resolve) => {
          const frames = [];
          const long = [];
          const redrawn = [];
          const tasks = new PerformanceObserver((list) => long.push(...list.getEntries().map((entry) => Math.round(entry.duration))));
          tasks.observe({ entryTypes: ['longtask'] });
          const strip = document.querySelector('.strip');
          const lines = new MutationObserver(() => redrawn.push(performance.now()));
          if (strip) lines.observe(strip, { subtree: true, attributes: true, attributeFilter: ['d'] });
          const from = performance.now();
          let last = from;
          const tick = (now) => {
            frames.push(now - last);
            last = now;
            if (now - from < ms) return requestAnimationFrame(tick);
            tasks.disconnect();
            lines.disconnect();
            // The busiest second: how many times the line was redrawn in it.
            const times = redrawn.filter((at, i) => i === 0 || at - redrawn[i - 1] > 4);
            const busiest = Math.max(0, ...times.map((at) => times.filter((other) => other >= at && other < at + 1000).length));
            const sorted = [...frames].sort((a, b) => a - b);
            resolve({ frames: frames.length, worst: Math.round(sorted.at(-1)), p95: Math.round(sorted[Math.floor(sorted.length * 0.95)]), slow: frames.filter((frame) => frame > 34).length, long, busiest });
          };
          requestAnimationFrame(tick);
        }),
      ms,
    );

  // The line of the advantage, while it is drawn.
  await openGame(page, id);
  await settles(() => engines(page) >= 1, 20_000);
  const drawing = await measure(3000);
  console.log(`      in Rivedi, engine at work: ${JSON.stringify(drawing)}`);
  check('the line is redrawn at most ten times a second', drawing.busiest >= 1 && drawing.busiest <= 10, String(drawing.busiest));
  check('Rivedi: no long work on the page while the engine goes', drawing.long.every((ms) => ms < 120), drawing.long.join(' '));

  // Geniale, the heaviest effect, in Aspetto, while the engine works.
  await page.keyboard.press('6');
  await settles(async () => (await hash(page)) === '#/aspetto');
  await sleep(900);
  const busy = engines(page);
  const [effect] = await Promise.all([measure(2600), page.locator('.effects button', { hasText: 'Geniale' }).click()]);
  console.log(`      Geniale with ${busy} engine(s) at work: ${JSON.stringify(effect)}`);
  check('the engine was at work during the effect', busy >= 1 && engines(page) >= 1, `${busy} ${engines(page)}`);
  check('Geniale: no long work on the page', effect.long.every((ms) => ms < 120), effect.long.join(' '));
  check('Geniale: the frames keep coming (95 in 100 within two frames of 60 Hz)', effect.p95 <= 34, JSON.stringify(effect));

  // The same effect with the engine at rest, to compare.
  await finished(page, id);
  await settles(() => engines(page) === 0, 10_000);
  await sleep(500);
  const [rest] = await Promise.all([measure(2600), page.locator('.effects button', { hasText: 'Geniale' }).click()]);
  console.log(`      Geniale with the engine at rest: ${JSON.stringify(rest)}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await browser.close();
await app.close();
await fake.close();

console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
