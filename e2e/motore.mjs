/**
 * The engine in the browser: the real one, in the production build, under
 * its Content-Security-Policy, against the fake Lichess.
 *
 *   node e2e/motore.mjs                 everything, with the light edition of Stockfish
 *   node e2e/motore.mjs "fair"          only the groups whose name contains that text
 *   EDITION=full node e2e/motore.mjs    the same groups with the complete edition: every page
 *                                       downloads it first, and then it is the one that analyses
 *
 * What is seen here: from the end of a game to its review without leaving
 * the app and without a click; that during a game no engine exists and its
 * file is not even asked for; that an analysis can be interrupted and goes
 * on from where it was; that it works without the network; that no worker
 * is left behind; that the app stays fluid while the engine works.
 */
import { cpus } from 'node:os';

import { startFakeLichess } from './fake-lichess.mjs';
import { check, clickMove, EDITION, failed, grouping, launch, login, openPage, problems, says, settles as within, SHOTS, sleep, startApp } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4187);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

/** A quiet Italian game, 24 plies: long enough to see the analysis at work, and to interrupt it. */
const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 f1e1 a7a6 a2a4 c8e6 c4e6 f7e6 b2b4 c5a7 b1d2 d8e8 d2f1 f6h5'.split(' ');
/** True when the whole suite runs with the complete edition. */
const FULL = EDITION === 'full';
/** The complete edition is about half as fast, and takes seconds to start: every wait is three times as patient. */
const settles = FULL ? (probe, ms = 4000) => within(probe, ms * 3) : within;
/** What a record made by the edition in use carries. */
const VERSION = FULL ? /^stockfish-19-single\// : /^stockfish-19-lite-single\//;
/**
 * How many engines the app may run at once on this machine: cores less two,
 * from 1 to 6. Of the complete edition fewer, by memory: `start` lowers it
 * to what the browser of the test says.
 */
let MOST = Math.min(6, Math.max(1, cpus().length - 2));
/** How many complete engines the memory allows: three, two with 8 GB or when the browser does not say, one with less. */
const byMemory = (memory) => (memory === undefined ? 2 : memory > 8 ? 3 : memory >= 8 ? 2 : 1);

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
      // Every file of the engine this page asks the site for, to say which page asked.
      if (/\/engine\//.test(url)) (window.__files ??= []).push(url.split('/').pop());
      // The download of the complete edition, when it is cut.
      if (/\/engine\/stockfish-19-single/.test(url)) init?.signal?.addEventListener('abort', () => order.push('cut'));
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
/** The files of the engine this browser keeps. */
const kept = (page) => page.evaluate(async () => (await (await caches.open('scacchi-engine-19-lite')).keys()).map((request) => request.url.split('/').pop()));
/** With the complete edition: wait until the page has it, so that it is the one that analyses from the first game on. */
const complete = async (page) => !FULL || within(async () => (await kept(page)).includes('stockfish-19-single.wasm'), 90_000);
const finished = (page, id, ms = 120_000) => settles(async () => (await recordOf(page, id))?.labelled === true, ms);
const found = (record) => (record?.first ?? []).filter(Boolean).length;

/** A logged-in page that writes down what its engines do. */
async function start(options = {}) {
  const opened = await openPage(browser, options);
  await watch(opened.page);
  await login(opened.page, fake, BASE);
  // The games arrive by themselves after the login: wait for them, so that nothing else is in the way.
  await settles(async () => (await stored(opened.page, fake.account.id, 'games')).length > 5, 15_000);
  if (FULL) {
    check('the complete edition is in this browser before anything else', await complete(opened.page));
    MOST = Math.min(MOST, byMemory(await opened.page.evaluate(() => navigator.deviceMemory)));
  }
  // What was asked of the engine's files so far: with the complete edition, its download.
  return { ...opened, files: engineFiles(opened.seen) };
}

/** Opens a game in Rivedi from its address and waits for it. */
async function openGame(page, id) {
  await to(page, `#/rivedi/${id}`);
  return settles(() => review(page, id).isVisible(), 8000);
}

/** The longest sample game Lichess has not analysed: the engine has work for a while. */
const longest = () => [...fake.sample.state.unanalysed].sort((a, b) => fake.sample.games.raw(b).moves.split(' ').length - fake.sample.games.raw(a).moves.split(' ').length)[0];

await group('From the game to its review: no click, no other window, no wait', async () => {
  const { page, seen, context, files } = await start();
  const g = fake.startGame({ color: 'white', source: 'lobby', moves: ITALIAN });
  check('the game takes the screen', await onTable(page, g));
  await sleep(1500);
  check('during the game: no engine, and its files were never asked for', engines(page) === 0 && engineFiles(seen) === files && (await order(page)).length === 0, `${engines(page)} ${engineFiles(seen) - files} ${(await order(page)).join(' ')}`);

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
  check('it ends, and is kept with the version of the engine', (await finished(page, g.id)) && VERSION.test((await recordOf(page, g.id)).version), JSON.stringify((await recordOf(page, g.id))?.version));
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
  // The stream of events falls and opens again, four times. Each time Lichess says again which games go on, but a moment
  // after it has answered: in that moment nothing is known yet, and the analysis that waits must go on waiting.
  for (let i = 0; i < 4; i++) {
    const opened = fake.calls(/GET \/api\/stream\/event/).length;
    fake.cut('event');
    await settles(() => fake.calls(/GET \/api\/stream\/event/).length > opened && fake.open('event').length === 1, 20_000);
    await sleep(700);
  }
  check('correspondence, the stream of events opened again four times: never an engine, never a file', await none(since), `${engines(page)} ${(await order(page)).slice(since.marks).join(' ')} ${engineFiles(seen) - since.files}`);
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
  await complete(plain.page);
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
  await page.keyboard.press('7');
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
  await complete(page);
  await settles(async () => (await page.locator('.games .row').count()) > 5, 8000);
  const ids = await page.locator('.row', { hasText: 'da analizzare' }).evaluateAll((rows) => rows.map((row) => row.getAttribute('data-id')));
  check('the demo has two games without analysis', ids.length >= 2, ids.join(' '));
  await openGame(page, ids[0]);
  check('with the network: the first game is analysed', await settles(async () => /La tua precisione/.test(await words(page)), 120_000));
  await settles(() => engines(page) === 0, 120_000);
  const wanted = FULL ? ['stockfish-19-single.js', 'stockfish-19-single.wasm'] : ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];
  check('the files of the engine are kept for later', await settles(async () => {
    const files = await kept(page);
    return wanted.every((file) => files.includes(file)) && (FULL || files.length === 2);
  }, 8000), (await kept(page)).join(' '));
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
  await settles(() => mine.page.locator('.zone.closed[data-closed="unknown"]').first().isVisible(), 20_000).catch(() => false);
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
  const phases = fake.sample.games.raw(LABELS).players.white.analysis.phases;
  check('its numbers are there at once, and they are of Lichess', /La tua precisione/.test(summary), summary);
  const columns = await right(page);
  check('the accuracy of each phase is there at once too', Object.values(phases).every((value) => columns.includes(`${value}%`)), columns);
  check('the engine starts by itself, only for what Lichess does not give', await settles(() => engines(page) >= 1, 15_000), String(engines(page)));
  check('while the engine works the columns wait, and say so', /Stockfish sta finendo di guardare la partita/.test(await right(page)) && (await page.locator('.phase .points').count()) === 0, await right(page));
  check('the labels arrive, and the columns fill all at once', await settles(async () => (await page.locator('.phases[data-settled="true"]').count()) === 1, 180_000), await right(page));
  check('my Geniale is among the good points of its phase', (await page.locator('.phase[data-phase="middlegame"] .good button', { hasText: 'Una mossa Geniale: 25. Axg6.' }).count()) === 1, await right(page));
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
  await page.locator('.phase .good button', { hasText: '25. Axg6' }).click();
  check('Geniale: the large word, on the move', await settles(async () => (await page.locator('.judged h2').innerText().catch(() => '')) === 'Geniale'), await words(page));
  check('Geniale: what is offered, and whose first choice it is', (await words(page)).replace(/\s+/g, ' ').includes('Offre l’Alfiere in g6. È la prima scelta di Stockfish.'), await words(page));
  check('Geniale: its mark is on the line of the game, with its symbol because the move is mine', (await page.locator('.strip .mark[data-kind="brilliant"]:not(.theirs)').count()) >= 1, String(await page.locator('.strip .mark[data-kind="brilliant"]').count()));
  await page.keyboard.press('ArrowLeft');
  await sleep(300);
  await page.keyboard.press('ArrowRight');
  check('stepping onto it plays the effect: animations run on the board', await settles(() => page.evaluate(() => document.querySelector('.stage .cb').getAnimations({ subtree: true }).length > 0), 2000));
  await page.screenshot({ path: `${SHOTS}/motore-geniale.png` });

  // Beside a move that is no error: not the summary of the game, but what follows it, asked to the engine here.
  const names = () => page.locator('.zone.right.review [role=radiogroup]').first().locator('[role=radio]').allInnerTexts();
  check('Geniale: beside it, what happens if the offer is accepted, and how the game goes on', await settles(async () => (await names()).join('|') === 'Se accetta l’offerta|Come continua', 40_000), (await names()).join('|'));
  check('…the line takes the bishop, in Italian notation', /25… hxg6/.test(await right(page)) && !/[NBQ][a-h]?x?[a-h][1-8]/.test(await right(page)), await right(page));
  check('…with the count of the pieces along that line, and nothing more', (await page.locator('.zone.right.review [data-note]').innerText()).trim() === 'Dai un alfiere e prendi un alfiere e due pedoni.', await right(page));
  check('…the summary of the game is not there', !/Com’è andata/.test(await right(page)));
  check('…and whose those lines are is said: the analysis is of Lichess, the lines of Stockfish', (await words(page)).replace(/\s+/g, ' ').includes('Analisi di Lichess. Le linee accanto sono di Stockfish.'), await words(page));
  await page.screenshot({ path: `${SHOTS}/motore-geniale-accanto.png` });
  await page.getByRole('button', { name: 'Rivedila' }).click();
  check('«Rivedila» plays the move again, with its effect, and stays on it', (await settles(() => page.evaluate(() => document.querySelector('.stage .cb').getAnimations({ subtree: true }).length > 0), 3000)) && (await settles(async () => (await page.locator('.zone.left.review').getAttribute('data-ply')) === '48', 4000)));

  // La migliore is said beside its move, without the large word.
  // (Inside the opening the same move is «Da manuale»: the first after it is looked for.)
  const best = Object.entries(kept.labels).find(([ply, praise]) => praise.kind === 'best' && Number(ply) % 2 === 0 && Number(ply) >= kept.opening.ply);
  if (best) {
    await to(page, `#/rivedi/${LABELS}/${Number(best[0]) + 1}`);
    check('La migliore: a quiet line, no large word, and whose first choice it is', (await settles(async () => /La migliore\./.test(await words(page)) && (await words(page)).includes('La prima scelta è quella di Stockfish.'))) && (await page.locator('.judged').count()) === 0, await words(page));
    check('La migliore: beside it, how the game goes on', await settles(async () => /^Come continua/.test((await right(page)).trim()) && (await page.locator('.zone.right.review [data-line]').count()) === 1, 40_000), await right(page));
  }

  // Found once: a reload shows them without any engine.
  const before = (await asked(page)).length;
  await page.reload();
  await settles(() => review(page, LABELS).isVisible(), 8000);
  await page.keyboard.press('Home');
  check('after a reload the labels are there', await settles(async () => (await page.locator('.phases[data-settled="true"]').count()) === 1 && /Una mossa Geniale: 25\. Axg6\./.test(await right(page)), 5000), await right(page));
  await sleep(2500);
  check('and nothing is asked of an engine again', engines(page) === 0 && (await asked(page)).length === before && (await order(page)).length === 0, `${engines(page)} ${(await asked(page)).length - before}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A move Stockfish has not finished with: it says so, and its word is given once', async () => {
  const { page, seen } = await start();
  // Everything said of the move on the board, in order, as the page shows it: no word may be taken back.
  await page.evaluate(() => {
    window.__said = [];
    setInterval(() => {
      const large = document.querySelector('.zone.left.review .judged h2')?.textContent?.trim();
      const small = document.querySelector('.zone.left.review .say')?.getAttribute('data-verdict');
      const now = large || small || '';
      if (now && window.__said.at(-1) !== now) window.__said.push(now);
    }, 30);
  });
  // Straight to 25. Axg6 of a game Lichess analysed: the engine starts now, and has not seen the move.
  await to(page, `#/rivedi/${LABELS}/49`);
  check('the move is on the board, and the engine has just begun', (await settles(() => review(page, LABELS).isVisible(), 8000)) && (await settles(async () => (await page.locator('.zone.left.review').getAttribute('data-ply')) === '48', 4000)));
  check('it says that Stockfish is still looking at it, and not «Ottima»', (await settles(async () => /Stockfish sta ancora guardando questa mossa\./.test(await words(page)), 6000)) && !/Ottima|Buona|La migliore/.test(await words(page)), await words(page));
  check('the numbers of Lichess are said meanwhile: they do not change', /Analisi di Lichess\./.test(await words(page)), await words(page));
  await page.screenshot({ path: `${SHOTS}/motore-la-sta-guardando.png` });
  check('without leaving the move, its word arrives: Geniale', await settles(async () => (await page.locator('.judged h2').innerText().catch(() => '')) === 'Geniale', 180_000), await words(page));
  const said = await page.evaluate(() => window.__said);
  check('one word, given once: nothing was said before it and taken back', said.join(' > ') === 'awaited > Geniale', said.join(' > '));
  check('its sentence is there too', (await words(page)).replace(/\s+/g, ' ').includes('Offre l’Alfiere in g6.'), await words(page));

  // When the engine has finished, every move has its word for good: nothing is «still looked at».
  await finished(page, LABELS);
  const kept = await game(page, LABELS);
  const plain = kept.analysis.findIndex((entry, ply) => ply >= kept.opening.ply && !entry.judgment && !kept.labels[ply] && ply < kept.analysis.length - 1);
  await to(page, `#/rivedi/${LABELS}/${plain + 1}`);
  check('a move without a label, after the engine has finished: its word, at once', (await settles(async () => /Ottima|Buona|unica mossa/.test(await words(page)), 4000)) && !/sta ancora guardando/.test(await words(page)), await words(page));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('After an error: what it costs is acted in the middle, what to play stands at the right; another move; try here', async () => {
  const { page, seen } = await start();
  // With the board in reach (`?banco`), on the move before the error, and with the engine done with this game: its answers are at hand.
  await page.goto(`${BASE}?banco#/rivedi/${LABELS}/52`);
  await settles(() => review(page, LABELS).isVisible(), 8000);
  await finished(page, LABELS, 180_000);
  await settles(() => engines(page) === 0, 15_000);
  const fenOf = () => page.evaluate(() => window.banco.fen);
  const centre = () => page.locator('.zone.left.review').getAttribute('data-centre');
  const line = page.locator('.zone.right.review .line');
  // Everything that moves, written down at every frame: the middle, the moves under the sentence, the second board.
  const record = () =>
    page.evaluate(() => {
      window.rec = [];
      const look = () => {
        if (!window.rec) return;
        const zone = document.querySelector('.zone.left.review');
        const beside = document.querySelector('.zone.right.review .line');
        window.rec.push({ at: performance.now(), ply: Number(zone?.dataset.ply), centre: zone?.dataset.centre, on: [...document.querySelectorAll('.punish button.on')].map((el) => el.textContent.trim()).join(','), air: document.querySelectorAll('.stage .cb-air').length, besideAir: document.querySelectorAll('.zone.right.review .cb-air').length, shown: Number(beside?.dataset.shown ?? -1), waits: beside?.dataset.waits === 'true', dim: beside ? Number(getComputedStyle(beside.querySelector('.board')).opacity) : 1, fen: window.banco.fen });
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
  const recorded = () => page.evaluate(() => [window.rec, (window.rec = null)][0]);
  const runs = (states, of) => states.map((state) => state[of]).filter((value, i, all) => value !== all[i - 1]);

  await record();
  await page.keyboard.press('ArrowRight');
  check('27.Qd3 is a grave error of mine, on the values of Lichess; the better move is not in the sentence', (await settles(async () => /Errore grave/.test(await words(page)))) && (await settles(async () => /Eri in netto vantaggio \(\+3,5\)\. Ora è in vantaggio l’avversario \(−2,2\)\. Così perdi un alfiere per un pedone\./.test((await words(page)).replace(/\s+/g, ' ')), 20_000)) && !/Meglio/.test(await words(page)) && /Analisi di Lichess\. Il seguito è di Stockfish\./.test(await words(page)), await words(page));
  check('the scene starts by itself, after the effect of the error', await settles(async () => (await centre()) === 'scene', 10_000), await centre());
  await page.screenshot({ path: `${SHOTS}/motore-perche.png` });
  check('and when it is over the second board plays the better move', await settles(async () => (await centre()) === 'quiet' && (await line.getAttribute('data-shown')) === '1', 20_000), `${await centre()} ${await line.getAttribute('data-shown')}`);
  await sleep(1400);
  const scene = (await recorded()).filter((state) => state.ply === 52);
  const truth = scene.find((state) => state.centre === 'effect').fen;
  const acted = scene.filter((state) => state.centre === 'scene');
  check('first the effect of the error, then the scene, then nothing', runs(scene, 'centre').join(' ') === 'effect scene quiet' && acted[0].at - scene[0].at > 1500, `${runs(scene, 'centre').join(' ')} ${Math.round(acted[0].at - scene[0].at)}`);
  check('the scene is the answer of Stockfish, four half-moves at most: each move lights up under the sentence as it is played', runs(acted, 'on').filter(Boolean).join(' | ') === '27… hxg6 | 28. Dxg6+' && (await page.locator('.punish button').allInnerTexts()).join(' | ') === '27… hxg6 | 28. Dxg6+', runs(acted, 'on').join(' | '));
  check('what it costs can be counted: the moves leave the board and fall, and the pieces go home', acted.some((state) => state.air === 1) && new Set(acted.map((state) => state.fen.split(' ')[0])).size === 3 && scene.at(-1).fen === truth && (await fenOf()) === truth, `${new Set(acted.map((state) => state.fen)).size} ${await fenOf()}`);
  check('the move the screen is on never changed', (await hash(page)) === `#/rivedi/${LABELS}/53` && scene.every((state) => state.ply === 52), await hash(page));
  const busy = scene.filter((state) => state.centre !== 'quiet');
  check('meanwhile the second board waits, dimmed, with its move not played', busy.every((state) => state.waits && state.shown === 0 && state.besideAir === 0) && acted.some((state) => state.dim < 0.4), JSON.stringify(busy.find((state) => !state.waits || state.shown !== 0) ?? null));
  const after = scene.filter((state) => state.centre === 'quiet');
  check('then it lights up and plays the better move, once, with a small flight: never two things moving together', after.some((state) => state.besideAir === 1) && after.at(-1).shown === 1 && after.at(-1).dim > 0.99 && scene.every((state) => !(state.besideAir > 0 && (state.air > 0 || state.centre !== 'quiet'))), JSON.stringify(after.at(-1)));
  check('the right side: the better move as its title, one line from the same facts, its board and its line', (await page.locator('.zone.right.review [data-better]').innerText()).trim() === 'Meglio 27. Af5' && (await page.locator('.zone.right.review [data-said]').innerText()).trim() === 'L’alfiere è salvo e resti a +3,5.' && (await line.locator('.cb').count()) === 1 && /27\. Af5/.test((await line.locator('.sheet').innerText()).replace(/\s+/g, ' ')), await right(page));
  check('nothing of the old second board is left', !/Cosa giocare|Come ti punisce|Mostrami perché/.test(`${await words(page)} ${await right(page)} ${await page.locator('.zone.left.review').innerText()}`));
  check('nothing temporary is left on the board', await settles(async () => (await page.locator('.stage .cb-air').count()) === 0, 3000));

  // Once for each move in a visit: back on it, nothing is acted again.
  await page.keyboard.press('ArrowLeft');
  await record();
  await page.keyboard.press('ArrowRight');
  await sleep(4500);
  const again = (await recorded()).filter((state) => state.ply === 52);
  check('back on the move: the scene does not start again by itself, and the second board is lit at once after the effect', !again.some((state) => state.centre === 'scene') && again.at(-1).shown === 1 && again.at(-1).fen === truth, runs(again, 'centre').join(' '));

  // «Rivedi il perché» plays it again; Esc ends it.
  const why = page.getByRole('button', { name: 'Rivedi il perché' });
  await why.click();
  check('«Rivedi il perché» plays the scene again', (await settles(async () => (await centre()) === 'scene', 1500)) && (await settles(async () => (await fenOf()) !== truth, 4000)), await centre());
  await page.keyboard.press('Escape');
  check('Esc ends it: the move is back on the board, and nothing is left behind', (await settles(async () => (await centre()) === 'quiet' && (await fenOf()) === truth, 1500)) && (await settles(async () => (await page.locator('.stage .cb-air').count()) === 0, 3000)) && (await hash(page)) === `#/rivedi/${LABELS}/53`, `${await centre()} ${await fenOf()}`);
  await why.hover();
  check('its line of help says what it does', await settles(async () => (await page.locator('#help-why').innerText()).trim() === 'Rifà sulla scacchiera come vieni punito, mossa per mossa.'), await page.locator('#help-why').innerText());

  // A move of the answer, pressed: its position on the large board, until it is pressed again.
  const answer = page.locator('.punish button').first();
  await answer.click();
  check('a move under the sentence shows its position on the large board', (await settles(async () => (await fenOf()) !== truth && (await answer.getAttribute('aria-pressed')) === 'true', 1500)) && (await fenOf()).startsWith('r4rk1/2p1q3/1n3pp1/'), await fenOf());
  await answer.click();
  check('pressed again, the move of the game is back', await settles(async () => (await fenOf()) === truth && (await answer.getAttribute('aria-pressed')) === 'false', 1500), await fenOf());

  // Something pressed before the scene starts: it does not start, and it is a press away.
  await page.getByRole('button', { name: 'Prossimo momento' }).click();
  await page.keyboard.press('F9');
  const third = Number(await page.locator('.zone.left.review').getAttribute('data-ply'));
  await record();
  await settles(() => why.isEnabled(), 30_000);
  await sleep(3500);
  const touched = await recorded();
  check('something pressed meanwhile: the scene does not start by itself, and the button is there', third !== 52 && !touched.some((state) => state.centre === 'scene') && (await why.isEnabled()) && (await line.getAttribute('data-shown')) === '1', `${third} ${runs(touched, 'centre').join(' ')}`);
  await to(page, `#/rivedi/${LABELS}/53`);
  await settles(async () => /Errore grave/.test(await words(page)));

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
  check('try here: Stockfish evaluates the position', (await settles(async () => /^[+−]\d+,\d$|^0,0$|^[−]?#\d+$/.test((await value.innerText().catch(() => '')).trim()), 30_000)) && /(La partita è pari|vantaggio|svantaggio|matto in \d+).*, secondo Stockfish\./.test(await words(page)) && !/Vantaggio del Bianco/.test(await words(page)), await words(page));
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

await group('The line on the second board, at my pace', async () => {
  const { page, seen, context } = await start();
  await to(page, `#/rivedi/${LABELS}/53`);
  await settles(() => review(page, LABELS).isVisible(), 8000);
  const line = page.locator('.zone.right.review .line');
  const state = () => line.evaluate((el) => ({ id: el.dataset.line, shown: Number(el.dataset.shown), of: Number(el.dataset.of), playing: el.dataset.playing === 'true' }));
  const controls = page.getByRole('group', { name: 'La linea sulla seconda scacchiera' });
  const pick = (name) => page.locator('.zone.right.review [role=radio]', { hasText: name }).click();
  const reaches = (n, ms = 12_000) => settles(async () => (await state()).shown >= n, ms);
  const same = (a, b) => a.id === b.id && a.shown === b.shown && a.playing === b.playing;
  const ply = () => page.locator('.zone.left.review').getAttribute('data-ply').then(Number);
  const inView = (selector) =>
    line.locator(selector).evaluate((el) => {
      const list = el.closest('ol').getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return el.getAttribute('aria-current') === 'step' && box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
    });

  // Beside an error: the better move, played once; the rest of its line goes at my pace.
  await finished(page, LABELS, 180_000);
  check('beside an error the better move is played once, and then nothing goes on by itself', (await settles(async () => (await page.locator('.zone.left.review').getAttribute('data-centre')) === 'quiet' && (await state()).shown === 1 && !(await state()).playing, 30_000)) && (await sleep(2600), same({ id: 'best', shown: 1, playing: false }, await state())), JSON.stringify(await state().catch(() => null)));
  check('under the small board: back, play, forward; how fast is not chosen here', (await controls.getByRole('button', { name: 'Fai scorrere la linea' }).isVisible()) && (await controls.getByRole('button', { name: 'Mossa precedente' }).isVisible()) && (await controls.getByRole('button', { name: 'Mossa successiva' }).isVisible()) && (await controls.getByRole('radio').count()) === 0 && (await page.locator('.transport [role=radiogroup]').count()) === 0);
  await controls.getByRole('button', { name: 'Fai scorrere la linea' }).click();
  check('asked to, the line plays on', (await settles(async () => (await state()).playing)) && (await reaches(3)), JSON.stringify(await state()));
  await controls.getByRole('button', { name: 'Pausa' }).click();
  const stopped = await state();
  check('paused half way', !stopped.playing && stopped.shown >= 3 && stopped.shown < stopped.of, JSON.stringify(stopped));
  await sleep(2600);
  check('paused, it stays where it is', same(stopped, await state()), JSON.stringify(await state()));
  await page.keyboard.press('Shift+ArrowRight');
  check('Maiusc → one move forward, still paused', await settles(async () => (await state()).shown === stopped.shown + 1 && !(await state()).playing));
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  check('Maiusc ← back', await settles(async () => (await state()).shown === stopped.shown - 1));
  check("the keys alone stayed the game's", (await ply()) === 52);
  check('the move shown is in view among the moves', await inView('.sheet [aria-current=step]'));
  for (let i = 0; i < stopped.of + 2; i++) await page.keyboard.press('Shift+ArrowRight');
  check('the last move of the line is reached, shown and in view; there is nothing after it', (await settles(async () => (await state()).shown === stopped.of && (await state()).id === 'best')) && (await inView('.sheet li:last-child button:last-child')) && (await controls.getByRole('button', { name: 'Mossa successiva' }).isDisabled()), JSON.stringify(await state()));
  await line.locator('.sheet button').nth(1).click();
  check('a move of the line can be clicked', await settles(async () => (await state()).shown === 2 && !(await state()).playing));
  await page.keyboard.press('ArrowLeft');
  check('another move of the game, at once', await settles(async () => (await ply()) === 51));
  await page.keyboard.press('ArrowRight');
  check('back on the error: its better move again, played once', await settles(async () => (await ply()) === 52 && (await state()).id === 'best' && (await state()).shown === 1 && !(await state()).playing, 8000), JSON.stringify(await state().catch(() => null)));

  // Beside a praised move there are two lines: they play by themselves, as they did, one after the other.
  await to(page, `#/rivedi/${LABELS}/49`);
  check('beside a Geniale: two lines, and the first one starts by itself', (await settles(async () => (await page.locator('.zone.right.review [role=radio]').count()) >= 2 && (await state()).playing && (await state()).shown >= 1, 40_000)) && (await controls.getByRole('button', { name: 'Pausa' }).isVisible()), JSON.stringify(await state().catch(() => null)));
  const names = (await page.locator('.zone.right.review .line > [role=radiogroup] [role=radio]').allInnerTexts()).map((name) => name.trim());
  check('the two lines of a Geniale', names.join(' | ') === 'Se accetta l’offerta | Come continua', names.join(' | '));
  for (const name of names) {
    await pick(name);
    check(`«${name}»: chosen, it plays from its start`, (await settles(async () => (await state()).playing)) && (await reaches(2)), JSON.stringify(await state()));
    await controls.getByRole('button', { name: 'Pausa' }).click();
    const paused = await state();
    check(`«${name}»: paused half way`, !paused.playing && paused.shown >= 2 && paused.shown < paused.of, JSON.stringify(paused));
    await sleep(2600);
    check(`«${name}»: paused, it stays where it is`, same(paused, await state()), JSON.stringify(await state()));
    check(`«${name}»: the move shown is in view in its list`, await inView('.moves [aria-current=step]'));
    // Paused, and the move of the game changes at once: the line of the other move, then this one from its start.
    await page.keyboard.press('ArrowLeft');
    check(`«${name}»: another move of the game, at once`, await settles(async () => (await ply()) === 47));
    await page.keyboard.press('ArrowRight');
    check(`«${name}»: back on the move, its first line plays again from the start`, await settles(async () => (await ply()) === 48 && (await state()).id !== undefined && (await state()).playing, 20_000), JSON.stringify(await state().catch(() => null)));
    await reaches(1);
  }
  await pick(names[0]);
  await controls.getByRole('button', { name: 'Pausa' }).click();
  const whole = await state();
  for (let i = 0; i < whole.of + 2 && (await state()).id === whole.id; i++) await page.keyboard.press('Shift+ArrowRight');
  check('forward past the end of the first line: the second one, at its start', await settles(async () => (await state()).id !== whole.id && (await state()).shown === 0 && !(await state()).playing), JSON.stringify(await state()));
  await page.keyboard.press('Shift+ArrowLeft');
  check('back from the start of the second: the end of the first', await settles(async () => (await state()).id === whole.id && (await state()).shown === whole.of), JSON.stringify(await state()));
  check('the last move of the line is shown, and in view', await inView('.moves li:last-child button'));
  await page.keyboard.press('Shift+Space');
  check('Maiusc Spazio at the end of a line: that line once more', await settles(async () => (await state()).id === whole.id && (await state()).playing && (await state()).shown <= 2), JSON.stringify(await state()));
  await page.keyboard.press('Shift+Space');
  check("Spazio alone is the game's: it did not start it", (await page.locator('.zone.left.review .transport').getAttribute('data-playing')) === 'false' && (await ply()) === 48);

  // How fast things go by themselves is one choice for the whole app: it is made in Aspetto, and remembered.
  const paceTo = async (name) => {
    const back = await page.evaluate(() => location.hash);
    await page.evaluate(() => (location.hash = '#/aspetto'));
    const choice = page.getByRole('radiogroup', { name: 'Scorrimento delle mosse' });
    await choice.getByRole('radio', { name, exact: true }).click();
    const chosen = await settles(async () => (await choice.getByRole('radio', { checked: true }).innerText()) === name);
    await page.evaluate((hash) => (location.hash = hash), back);
    await settles(() => review(page, LABELS).isVisible(), 8000);
    return chosen;
  };
  check('«Scorrimento delle mosse» is in Aspetto, and what is chosen there is kept', (await paceTo('Veloce')) && (await page.evaluate(() => localStorage.getItem('scacchi:ritmo'))) === 'veloce');
  const t0 = Date.now();
  await pick(names[1]);
  await reaches(3, 6000);
  const fast = Date.now() - t0;
  await paceTo('Lenta');
  const t1 = Date.now();
  await pick(names[0]);
  await reaches(3, 12_000);
  const slow = Date.now() - t1;
  check('fast is about four times quicker than slow', slow > fast * 2.4 && fast < 2400, `${fast} ms, ${slow} ms`);
  await page.reload();
  await settles(() => review(page, LABELS).isVisible(), 8000);
  await page.evaluate(() => (location.hash = '#/aspetto'));
  check('the speed is remembered', await settles(async () => (await page.getByRole('radiogroup', { name: 'Scorrimento delle mosse' }).getByRole('radio', { checked: true }).innerText()) === 'Lenta'));
  await page.evaluate(() => localStorage.removeItem('scacchi:ritmo'));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));

  // With the animations off nothing starts by itself, and the controls are there. The first page
  // goes first: two pages of the same account, each with its own stream of events, take it from
  // each other here (the fake Lichess keeps one), and every time the state is unknown for a moment
  // and the screen is closed and opened again, with the line back at its start.
  await context.close();
  const calm = await start({ reducedMotion: 'reduce' });
  await to(calm.page, `#/rivedi/${LABELS}/53`);
  await settles(() => review(calm.page, LABELS).isVisible(), 8000);
  const still = calm.page.locator('.zone.right.review .line');
  await settles(() => still.isVisible(), 20_000);
  await sleep(2500);
  const quiet = await still.evaluate((el) => ({ shown: Number(el.dataset.shown), playing: el.dataset.playing === 'true' }));
  check('animations off: the line does not start by itself', !quiet.playing && quiet.shown === 1, JSON.stringify(quiet));
  await calm.page.getByRole('group', { name: 'La linea sulla seconda scacchiera' }).getByRole('button', { name: 'Mossa successiva' }).click();
  check('animations off: the controls move it', await settles(async () => (await still.getAttribute('data-shown')) === '2'), await still.evaluate((el) => JSON.stringify({ ...el.dataset, text: el.innerText.slice(0, 200) })).catch((error) => String(error)));
  check('animations off: the game does not play by itself either', (await calm.page.locator('.zone.left.review .transport').getAttribute('data-playing')) === 'false');
  await calm.context.close();
});

await group('The games of before: analysed while the app is still, one engine, never during a game', async () => {
  const { page, seen } = await start();
  await sleep(3000);
  check('with the switch off nothing starts by itself', engines(page) === 0 && (await order(page)).length === 0, `${engines(page)} ${(await order(page)).join(' ')}`);
  await to(page, '#/aspetto');
  const toggle = page.getByRole('switch', { name: 'Analizza le partite vecchie' });
  await toggle.waitFor();
  check('the switch is in Aspetto', (await toggle.getAttribute('aria-checked')) === 'false');
  // What it should take first, as the archive is before anything is analysed.
  const wanted = (await stored(page, fake.account.id, 'games')).sort((a, b) => b.at - a.at).slice(0, 20).filter((row) => !row.analysis);
  await toggle.click();
  check('switched on, and remembered', (await toggle.getAttribute('aria-checked')) === 'true' && (await page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:motore') ?? '{}').old)) === true);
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

// The group that follows chooses the edition by hand, like a person in Aspetto: it is the same with any `EDITION`.
if (!FULL) await group('The complete edition: downloaded once, never during a game, the light one meanwhile', async () => {
  const WASM = /stockfish-19-single\.wasm/;
  const hits = (what) => app.hits.filter((path) => what.test(path)).length;
  const using = (page) => page.locator('.using.motor').innerText().catch(() => '');
  const urls = (page) => page.workers().map((worker) => worker.url()).filter((url) => /stockfish/.test(url));
  const light = (url) => /stockfish-19-lite-single\.js/.test(url);
  const megabytes = async (page) => Number(/(\d+) di 99 MB/.exec(await using(page))?.[1] ?? -1);
  const choose = (page, name) => page.getByRole('radiogroup', { name: 'Edizione di Stockfish' }).getByRole('radio', { name }).click();

  const { page, seen } = await start();
  await to(page, '#/aspetto');
  check('the tests start with the light edition: it is in use, and nothing of the complete one was asked for', (await settles(async () => /In uso: Stockfish 19 leggero\./.test(await using(page)))) && hits(/stockfish-19-single/) === 0, await using(page));

  // 1. Completo: the download is seen, and the light one analyses meanwhile.
  app.slow = WASM;
  await choose(page, 'Completo');
  check('Completo: the download starts and says how far it is', await settles(async () => (await megabytes(page)) >= 0 && /Intanto analizza il leggero\./.test(await using(page)), 8000), await using(page));
  const first = await megabytes(page);
  check('it advances', await settles(async () => (await megabytes(page)) > first, 5000), await using(page));
  await page.screenshot({ path: `${SHOTS}/motore-completo-scarica.png` });
  // The shortest of the games nobody analysed: the games after it wait for it to end.
  const begun = [...fake.sample.state.unanalysed].sort((a, b) => fake.sample.games.raw(a).moves.split(' ').length - fake.sample.games.raw(b).moves.split(' ').length)[0];
  await openGame(page, begun);
  check('meanwhile the light edition analyses: nobody waits for 99 MB', (await settles(async () => urls(page).length >= 1 && found(await recordOf(page, begun)) >= 2, 30_000)) && urls(page).every(light), urls(page).join(' '));

  // 2. A game begins: the download is cut like the engines, and nothing of the engine is asked for during it.
  const cut = app.cut;
  let g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: the download is cut at once, and the engines are ended', await settles(() => app.cut === cut + 1 && engines(page) === 0, 5000), `${app.cut - cut} ${engines(page)}`);
  await onTable(page, g);
  const during = hits(/\/engine\//);
  await sleep(2500);
  check('during the game: nothing of the engine is asked for, and no engine exists', hits(/\/engine\//) === during && engines(page) === 0, `${hits(/\/engine\//) - during} ${engines(page)}`);
  check('half a download is not kept', !(await kept(page)).some((file) => WASM.test(file)), (await kept(page)).join(' '));
  await to(page, '#/aspetto');
  await sleep(600);
  check('during the game Aspetto has no engine to speak of: the section is closed or says it waits', !/Scarico il completo/.test(await using(page)), await using(page));

  // The game is over: it starts again by itself, from the beginning, and this time it arrives.
  app.slow = null;
  fake.finish(g.id, 'aborted');
  check('the game is over: the download starts again by itself, and ends', await settles(async () => (await kept(page)).some((file) => WASM.test(file)), 60_000), (await kept(page)).join(' '));
  check('the site was asked for it twice: the one that was cut, and the whole one', hits(WASM) === 2, String(hits(WASM)));
  await to(page, '#/aspetto');
  check('Aspetto: the complete edition is in use', await settles(async () => /In uso: Stockfish 19 completo\./.test(await using(page)), 8000), await using(page));
  await page.screenshot({ path: `${SHOTS}/motore-completo.png` });

  // 3. One engine for a game: what the light one began, the light one goes on with.
  const before = found(await recordOf(page, begun));
  await openGame(page, begun);
  check('the game the light one began goes on with it, though the complete one is here', (await settles(async () => found(await recordOf(page, begun)) > before || (await recordOf(page, begun)).done, 40_000)) && /^stockfish-19-lite-single\//.test((await recordOf(page, begun)).version) && urls(page).every(light), `${(await recordOf(page, begun)).version} ${urls(page).join(' ')}`);

  // A game that nobody began: the complete one, from start to end.
  g = fake.startGame({ color: 'white', source: 'lobby', moves: ITALIAN });
  await onTable(page, g);
  fake.opponent(g.id).resign();
  await over(page);
  check('a new game: the complete edition analyses it', (await settles(async () => /^stockfish-19-single\//.test((await recordOf(page, g.id))?.version ?? '') && urls(page).some((url) => !light(url)), 240_000)), `${(await recordOf(page, g.id))?.version} ${urls(page).join(' ')}`);
  const memory = await page.evaluate(() => navigator.deviceMemory);
  let most = urls(page).filter((url) => !light(url)).length;
  for (let i = 0; i < 20 && !(await recordOf(page, g.id))?.done; i++) {
    most = Math.max(most, urls(page).filter((url) => !light(url)).length);
    await sleep(200);
  }
  check('never more complete engines than the memory allows', most >= 1 && most <= Math.min(MOST, byMemory(memory)), `${most}, memory ${memory}, cores allow ${MOST}`);
  console.log(`      complete engines at once: ${most} (deviceMemory ${memory}, cores allow ${MOST})`);
  check('it ends, with the version of the complete edition', (await within(async () => (await recordOf(page, g.id))?.labelled === true, 240_000)) && /^stockfish-19-single\//.test((await recordOf(page, g.id)).version), JSON.stringify((await recordOf(page, g.id))?.version));

  // 4. Once is enough: after a reload it is here, and the site is not asked again.
  await page.reload();
  await settles(() => fake.open('event').length === 1, 8000);
  await to(page, '#/aspetto');
  check('after a reload the complete edition is still in use', await settles(async () => /In uso: Stockfish 19 completo\./.test(await using(page)), 8000), await using(page));
  let other = fake.startGame({ color: 'black', source: 'lobby', moves: ITALIAN.slice(0, 16) });
  await onTable(page, other);
  fake.opponent(other.id).resign();
  await over(page);
  check('and it analyses from what this browser keeps: the site is not asked for it again', (await settles(async () => urls(page).some((url) => !light(url)) || /^stockfish-19-single\//.test((await recordOf(page, other.id))?.version ?? ''), 30_000)) && hits(WASM) === 2, `${urls(page).join(' ')} ${hits(WASM)}`);
  await within(async () => (await recordOf(page, other.id))?.labelled === true, 240_000);
  await settles(() => engines(page) === 0, 15_000);
  await openGame(page, begun);
  await sleep(1500);
  check('what the light one analysed stays valid: opening it again starts no engine', engines(page) === 0 && (await recordOf(page, begun)).labelled === true && /^stockfish-19-lite-single\//.test((await recordOf(page, begun)).version), `${engines(page)} ${(await recordOf(page, begun)).version}`);

  // 5. Leggero: the choice is obeyed at once.
  await to(page, '#/aspetto');
  await choose(page, 'Leggero');
  check('Leggero: the light edition is in use', await settles(async () => /In uso: Stockfish 19 leggero\./.test(await using(page))), await using(page));
  check('the choice is kept in this browser', (await page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:motore')).edition)) === 'lite');

  // 6. The complete engine does not start (here: its file is broken): the light one takes over, and it is said.
  await choose(page, 'Completo');
  await settles(async () => /In uso: Stockfish 19 completo\./.test(await using(page)));
  await finished(page, begun, 240_000);
  await settles(() => engines(page) === 0, 15_000);
  await page.evaluate(async () => {
    const cache = await caches.open('scacchi-engine-19-lite');
    const key = (await cache.keys()).find((request) => /stockfish-19-single\.js$/.test(request.url));
    await cache.put(new URL(key.url).pathname, new Response('throw new Error("broken on purpose");', { headers: { 'content-type': 'text/javascript' } }));
  });
  other = fake.startGame({ color: 'white', source: 'lobby', moves: ITALIAN.slice(0, 20) });
  await onTable(page, other);
  fake.opponent(other.id).resign();
  await over(page);
  check('the complete engine does not start: the light one analyses the game, from start to end', (await within(async () => (await recordOf(page, other.id))?.labelled === true, 240_000)) && /^stockfish-19-lite-single\//.test((await recordOf(page, other.id)).version), JSON.stringify((await recordOf(page, other.id))?.version));
  await to(page, '#/aspetto');
  check('and Aspetto says so', await settles(async () => /Il motore completo non è partito su questo computer.*da adesso analizza il leggero\./.test(await using(page))), await using(page));
  await page.screenshot({ path: `${SHOTS}/motore-completo-ricaduta.png` });
  check('no engine is left', await settles(() => engines(page) === 0, 15_000), String(engines(page)));
  const marks = await order(page);
  check('every engine created was ended', marks.filter((mark) => mark === 'open').length === marks.filter((mark) => mark === 'close').length, marks.join(' '));
  check('no errors in the console, but the broken file', problems(seen).filter((line) => !/broken on purpose/.test(line)).length === 0, problems(seen).join(' | '));

  // 7. A search for an opponent: the download is cut before the request leaves.
  const second = await start();
  await to(second.page, '#/aspetto');
  app.slow = WASM;
  await choose(second.page, 'Completo');
  await settles(async () => (await megabytes(second.page)) >= 1, 8000);
  await to(second.page, '#/gioca');
  await second.page.keyboard.press('1');
  await second.page.getByRole('button', { name: /Cerca avversario/ }).first().click();
  check('a search: it reaches Lichess', await settles(() => fake.seeks.size === 1, 6000));
  const then = await order(second.page);
  check('a search: the download was cut before the request left', then.includes('cut') && then.indexOf('cut') < then.indexOf('seek'), then.join(' '));
  const asked = hits(/\/engine\//);
  await sleep(2000);
  check('while searching: nothing of the engine is asked for', hits(/\/engine\//) === asked && engines(second.page) === 0);
  await second.page.getByRole('button', { name: /Annulla/ }).first().click();
  check('the search called off: the download starts again', await settles(async () => (await megabytes(second.page).catch(() => -1)) >= 0 || hits(/\/engine\//) > asked, 15_000));
  app.slow = null;
  await second.context.close();

  // 8. Correspondence: the engine stays closed, and so does its download.
  const third = await start();
  const letters = fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  await settles(() => third.page.evaluate(() => document.body.innerText.length > 0), 2000);
  await sleep(1500);
  await to(third.page, '#/aspetto');
  const quiet = hits(/\/engine\//);
  const mark = app.hits.length;
  await choose(third.page, 'Completo');
  await sleep(2500);
  check('correspondence: Completo is chosen, nothing is downloaded, and it says when it will be', hits(/\/engine\//) === quiet && /Il completo si scarica a partita finita, mai durante\./.test(await using(third.page)), `${app.hits.slice(mark).filter((path) => /\/engine\//.test(path)).join(' ')} | first page: ${(await page.evaluate(() => window.__files ?? [])).join(' ')} / ${await using(page)} | this page: ${(await third.page.evaluate(() => window.__files ?? [])).join(' ')} / ${await using(third.page)}`);
  fake.finish(letters.id, 'resign', 'black');
  check('correspondence over: it comes by itself', await settles(async () => (await kept(third.page)).some((file) => WASM.test(file)), 60_000));
  await third.context.close();

  // 9. A computer that never chose: the complete edition is the default, and comes by itself.
  const fresh = await openPage(browser);
  await fresh.context.addInitScript(() => localStorage.setItem('scacchi:motore', '{"old":false}'));
  const was = hits(WASM);
  await fresh.page.goto(`${BASE}?demo#/aspetto`);
  check('no choice saved, on a computer: the complete edition is downloaded by itself', (await settles(async () => (await kept(fresh.page)).some((file) => WASM.test(file)), 60_000)) && hits(WASM) === was + 1 && /In uso: Stockfish 19 completo\./.test(await using(fresh.page)), await using(fresh.page));
  await fresh.context.close();

  // 10. The site does not send it: it is said, with the way out, and «Riprova» is never a dead button.
  const unlucky = await openPage(browser);
  await unlucky.page.goto(`${BASE}?demo#/aspetto`);
  await settles(async () => /In uso: Stockfish 19 leggero\./.test(await using(unlucky.page)));
  app.refuse = /stockfish-19-single/;
  await choose(unlucky.page, 'Completo');
  const retry = unlucky.page.locator('.using.motor').getByRole('button', { name: /Riprov/ });
  check('the site refuses the complete edition: it is said, and the light one stays', (await settles(async () => /Il sito non manda il motore completo \(errore 503\): resta il leggero\. Riprova tra poco\./.test(await using(unlucky.page)), 8000)) && (await retry.isVisible()), await using(unlucky.page));
  await unlucky.page.screenshot({ path: `${SHOTS}/motore-completo-rifiutato.png` });
  const refused = hits(/stockfish-19-single/);
  await retry.click();
  check('Riprova: it says it is trying, and the site is asked again', (await settles(async () => /Riprovo…/.test(await retry.innerText().catch(() => '')), 1500)) && (await settles(() => hits(/stockfish-19-single/) > refused, 5000)), String(hits(/stockfish-19-single/) - refused));
  app.refuse = null;
  await settles(async () => /^Riprova$/.test((await retry.innerText().catch(() => '')).trim()), 5000);
  await retry.click();
  check('Riprova, when the site answers: the complete edition arrives', await settles(async () => /In uso: Stockfish 19 completo\./.test(await using(unlucky.page)), 60_000), await using(unlucky.page));
  await unlucky.context.close();

  // 11. A phone: the light edition, no choice, and the complete one is never asked for, whatever was saved.
  const phone = await openPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.context.addInitScript(() => localStorage.setItem('scacchi:motore', '{"old":false,"edition":"full"}'));
  const sofar = hits(/stockfish-19-single/);
  await phone.page.goto(`${BASE}?demo#/aspetto`);
  await sleep(2500);
  check('on a phone: the light edition, said in words, and no choice', /Sul telefono analizza Stockfish 19 leggero\./.test(await using(phone.page)) && (await phone.page.getByRole('radiogroup', { name: 'Edizione di Stockfish' }).count()) === 0, await using(phone.page));
  check('on a phone: the complete edition is never asked for', hits(/stockfish-19-single/) === sofar, String(hits(/stockfish-19-single/) - sofar));
  await phone.page.screenshot({ path: `${SHOTS}/motore-telefono.png`, fullPage: true });
  await phone.context.close();
});

/** How much the flight has given up to keep its frames (`spare` in `board/air.ts`): nothing, on a machine that keeps up. */
const lightened = (page) => page.evaluate(() => Number(document.documentElement.dataset.flight ?? 0));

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
  // The complete engine takes a few seconds to be ready: the measure starts when the line has begun to be drawn.
  await settles(async () => found(await recordOf(page, id)) >= 1, 30_000);
  const drawing = await measure(3000);
  console.log(`      in Rivedi, engine at work: ${JSON.stringify(drawing)}`);
  check('the line is redrawn at most ten times a second', drawing.busiest >= 1 && drawing.busiest <= 10, String(drawing.busiest));
  check('Rivedi: no long work on the page while the engine goes', drawing.long.every((ms) => ms < 120), drawing.long.join(' '));

  // Geniale, the heaviest effect, in Aspetto, while the engine works: the piece leaves the board and flies.
  // At the size of a laptop: these machines draw without a graphics card, and at 2560×1080 that alone
  // decides the count, whatever the engine does. On a real screen the flight is watched with `?fps`.
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.keyboard.press('7');
  await settles(async () => (await hash(page)) === '#/aspetto');
  await sleep(900);
  const busy = engines(page);
  const [effect] = await Promise.all([measure(2600), page.locator('.effects button', { hasText: 'Geniale' }).click()]);
  console.log(`      Geniale with ${busy} engine(s) at work: ${JSON.stringify(effect)}, made lighter by ${await lightened(page)}`);
  check('the engine was at work during the effect', busy >= 1 && engines(page) >= 1, `${busy} ${engines(page)}`);
  check('Geniale: no long work on the page', effect.long.every((ms) => ms < 120), effect.long.join(' '));
  check('Geniale: the frames keep coming (95 in 100 within two frames of 60 Hz)', effect.p95 <= 34, JSON.stringify(effect));

  // The same effect with the engine at rest, to compare.
  await finished(page, id);
  await settles(() => engines(page) === 0, 10_000);
  await sleep(500);
  const [rest] = await Promise.all([measure(2600), page.locator('.effects button', { hasText: 'Geniale' }).click()]);
  console.log(`      Geniale with the engine at rest: ${JSON.stringify(rest)}`);
  console.log(`      the flight was made lighter by ${await lightened(page)} (0: whole)`);
  check('Geniale at rest: the frames keep coming', rest.p95 <= 34, JSON.stringify(rest));
  // The board is flat again 0.9 s after the landing: the measure ends about there.
  check('Geniale: nothing of the flight is left on the board', await settles(async () => (await page.locator('.stage .cb-air, .stage .cb.cb-aloft').count()) === 0, 3000));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await browser.close();
await app.close();
await fake.close();

console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
