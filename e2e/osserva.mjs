/**
 * Osserva against the fake Lichess: the list of broadcasts with my own
 * time, a round on the wall (thirty games moving for a simulated hour, one
 * board updated per move, the swap with the large board), fair play, the
 * permission of an old token, 429, a lost network, the demo and the sizes.
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/osserva.mjs [filter]
 */
import { animatedProps, check, failed, grouping, launch, leadOn, login, measureLayout, openPage, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp } from './harness.mjs';
import { startFakeLichess } from './fake-lichess.mjs';

const fake = await startFakeLichess();
const app = await startApp(4184);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const hash = (page) => page.evaluate(() => location.hash);
const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const list = (page) => page.locator('.zone.right.rounds');
const wall = (page) => page.locator('.zone.right.wall');
const at = (page, name) => wall(page).getAttribute(`data-${name}`);
const tiles = (page) => page.locator('.wall .tile');
const round = () => fake.sample.broadcast.roundId;
const boards = () => fake.sample.broadcast.boards;
const plies = () => Object.fromEntries(boards().map((board) => [board.id, board.ply]));
const streams = () => fake.open('broadcast').length;
const asked = (pattern) => fake.log.filter((entry) => pattern.test(`${entry.method} ${entry.path}`));
const tail = (n = 8) => fake.log.slice(-n).map((entry) => `${entry.method} ${entry.path} ${entry.status}`).join(' | ');

/** Lets the fake clock run in small steps: the streams live in real time and must not look silent. */
async function pass(page, ms, step = 2500) {
  for (let left = ms; left > 0; left -= step) {
    await page.clock.runFor(Math.min(step, left));
    await sleep(120);
  }
}

/** Lets the fake clock run, half a second at a time, until something is true; false if it never is within `limit` of that time. */
async function until(page, probe, limit = 30_000) {
  for (let spent = 0; spent <= limit; spent += 500) {
    if (await settles(probe, 150)) return true;
    await page.clock.runFor(500);
    await sleep(60);
  }
  return false;
}
const reads = (page, pattern) => settles(() => page.getByText(pattern).first().isVisible(), 300);

/** A logged-in page on the list of broadcasts. */
async function start(options = {}) {
  const opened = await openPage(browser, options);
  if (options.clock) await opened.page.clock.install(options.clock === true ? {} : options.clock);
  await login(opened.page, fake, BASE);
  await opened.page.keyboard.press('5');
  await settles(async () => (await hash(opened.page)) === '#/osserva');
  await settles(async () => (await list(opened.page).getAttribute('data-status')) === 'ready', 8000);
  return opened;
}

/** The wall of the recorded round, its games and their moves arrived. */
async function open(page) {
  await to(page, `#/osserva/${round()}`);
  return settles(async () => (await at(page, 'status')) === 'ready' && (await at(page, 'stream')) === 'live' && (await page.locator('.wall .moves button').count()) > 0, 10000);
}

/** One more move on the wall, and the name of the game that moved. */
function move() {
  const before = plies();
  if (!fake.broadcastMove()) return null;
  const after = plies();
  return Object.keys(after).find((id) => after[id] !== before[id]) ?? null;
}

/** The text of a line with ordinary spaces: around the dots of the list they are the kind that does not break. */
const spaced = (text) => text.replace(/\u00a0/g, ' ');

await group('What is being broadcast', async () => {
  const { page, seen } = await start();
  check('key 5 opens Osserva, on the list', (await hash(page)) === '#/osserva' && (await list(page).count()) === 1);
  const top = asked(/GET \/api\/broadcast\/top$/);
  check('the list is asked once, through the queue', top.length === 1 && fake.together === 1, `${top.length} ${fake.together}`);
  check('nothing else of a broadcast is asked before I choose', asked(/broadcast\/(-|round|stream)/).length === 0 && streams() === 0, tail());
  check('live rounds first, in large type', (await says(page, 'In diretta adesso')) && (await list(page).getAttribute('data-live')) !== '0');
  const first = list(page).locator('.list.big a').first();
  check('the first one is the tournament of the recorded round', (await first.getAttribute('href')) === `#/osserva/${round()}` && (await first.innerText()).includes('FIDE World Rapid'), await first.innerText());
  check('each round says its name, the place and the time control', spaced(await first.innerText()).includes('Round 5 · Istanbul, Türkiye · 15 min + 10 sec / move'), await first.innerText());
  check('rounds to come and rounds just over are listed too', (await says(page, 'Prossimi turni')) && (await says(page, 'Finiti da poco')) && Number(await list(page).getAttribute('data-upcoming')) > 0 && Number(await list(page).getAttribute('data-recent')) > 0);
  await page.screenshot({ path: `${SHOTS}/osserva-elenco.png` });

  // From the keyboard: the first round opens with Enter.
  await first.focus();
  await page.keyboard.press('Enter');
  check('a round opens on the wall', await settles(async () => (await hash(page)) === `#/osserva/${round()}` && (await at(page, 'status')) === 'ready', 8000), await hash(page));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Nothing live: the next rounds, in my own time', async () => {
  // Saturday 27 March 2027, 21:30 in Rome: the night the clocks go forward.
  const now = new Date('2027-03-27T21:30:00+01:00').getTime();
  const entry = (id, name, round) => ({ tour: { id: `t${id}`, name, slug: 't', createdAt: now - 9e8, url: 'https://lichess.org/broadcast/t/t' }, round: { id: `round00${id}`, name: `Round ${id}`, slug: 'r', createdAt: now - 9e8, url: 'https://lichess.org/broadcast/t/r/x', ...round } });
  const body = {
    active: [
      entry(1, 'Torneo di stasera', { startsAt: new Date('2027-03-27T22:15:00+01:00').getTime() }),
      entry(2, 'Torneo di domani', { startsAt: new Date('2027-03-28T09:00:00+02:00').getTime() }),
      entry(3, 'Torneo di sabato', { startsAt: new Date('2027-04-03T15:00:00+02:00').getTime() }),
      entry(4, 'Torneo a catena', { startsAfterPrevious: true }),
    ],
    upcoming: [],
    past: { currentPage: 1, maxPerPage: 20, currentPageResults: [entry(5, 'Torneo di oggi', { finished: true, finishedAt: new Date('2027-03-27T18:02:00+01:00').getTime() }), entry(6, 'Torneo di ieri', { finished: true, finishedAt: new Date('2027-03-26T23:50:00+01:00').getTime() })], previousPage: null, nextPage: 2 },
  };
  fake.once(/GET \/api\/broadcast\/top/, { status: 200, body }, 5);
  fake.keepAlive = 100;
  const { page, seen } = await start({ timezoneId: 'Europe/Rome', locale: 'it-IT', clock: { time: now } });
  check('nothing live: it says so, in large type', await says(page, 'Adesso non c’è niente in diretta.'));
  const text = spaced(await list(page).innerText());
  check('a round later today: "Oggi alle 22:15"', text.includes('Round 1 · Oggi alle 22:15'), text);
  check('a round tomorrow, across the change of the clocks: "Domani alle 09:00"', text.includes('Round 2 · Domani alle 09:00'), text);
  check('a round next week: the day and the hour', text.includes('Round 3 · Sab 3 apr alle 15:00'), text);
  check('a round without an hour: it starts when the one before ends', text.includes('Round 4 · Quando finisce il turno prima'), text);
  check('rounds just over: today with the hour, then the day', text.includes('Round 5 · Finito oggi alle 18:02') && text.includes('Round 6 · Finito ieri'), text);
  check('the soonest round comes first', text.indexOf('Torneo di stasera') < text.indexOf('Torneo di domani') && text.indexOf('Torneo di domani') < text.indexOf('Torneo di sabato'));
  await page.screenshot({ path: `${SHOTS}/osserva-niente-in-diretta.png` });

  // The list is asked again once a minute while it is in front, never more often.
  const before = asked(/broadcast\/top/).length;
  await pass(page, 50_000);
  check('the list is not asked again within the minute', asked(/broadcast\/top/).length === before, String(asked(/broadcast\/top/).length - before));
  await pass(page, 75_000);
  check('…and once after it', await settles(() => asked(/broadcast\/top/).length - before >= 1 && asked(/broadcast\/top/).length - before <= 2, 6000), String(asked(/broadcast\/top/).length - before));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A round on the wall', async () => {
  const { page, seen } = await start();
  check('the wall opens: thirty games, one large and the others small', (await open(page)) && (await at(page, 'games')) === '30' && (await tiles(page).count()) === 29, `${await at(page, 'status')} ${await at(page, 'stream')} ${await at(page, 'games')}`);
  const first = boards()[0];
  check('the large game is the first board', (await at(page, 'big')) === first.id);
  check('the round is asked once, then one stream of moves is opened', asked(/GET \/api\/broadcast\/-\/-\//).length === 1 && asked(/GET \/api\/stream\/broadcast\/round/).length === 1 && streams() === 1, tail());
  check('they go to lichess.org without the token: a public round is given to anyone', asked(/broadcast\/(-|stream)/).every((entry) => !entry.auth && entry.host === 'lichess'));
  check('one request at a time; the stream stays beside the queue', fake.together === 1, String(fake.together));
  const near = await page.locator('.wall .near').innerText();
  check('beside the large board: both players with title, rating and federation', near.includes('Magnus Carlsen') && near.includes('GM · 2792 · NOR · Bianco') && near.includes('Aydin Suleymanli') && near.includes('GM · 2581 · AZE · Nero'), near);
  // The last clock each side has in the PGN, among the moves played so far.
  const clockOf = (side) => first.moves.slice(0, first.ply).filter((_, i) => i % 2 === side).at(-1).clock.replace(/^0:/, '').replace(/^0(\d:)/, '$1');
  const clocks = `${await page.locator('.wall .player[data-side=white] .clock').getAttribute('aria-label')} ${await page.locator('.wall .player[data-side=black] .clock').getAttribute('aria-label')}`;
  check('…their clocks, as Lichess wrote them', clocks === `Orologio: ${clockOf(0)} Orologio: ${clockOf(1)}`, `${clocks} // ${clockOf(0)} ${clockOf(1)}`);
  check('…the moves in Italian notation', near.includes('Cf3') && near.includes('Ab5') && !/\bNf3\b/.test(near));
  check('…and the name of the opening Lichess gives, said in Italian', near.includes('Partita Spagnola') && !near.includes('Ruy Lopez'), near.slice(0, 200));
  const tile = tiles(page).first();
  const label = await tile.getAttribute('aria-label');
  check('a small board says who plays and the last move', /^Fabiano Caruana contro .+, ultima mossa \d+(\.|…) \S+\. Portala sulla scacchiera grande\.$/.test(label), label);
  const caption = await tile.innerText();
  check('a small board shows names, ratings and clocks', /Caruana\s+2701\s+\d+:\d\d/.test(caption) && /\d{4}\s+\d+:\d\d/.test(caption.split('\n').slice(0, 3).join(' ')), caption);
  check('every game is in sight at once on a 21:9 screen', (await page.locator('.wall .grid').getAttribute('data-fits')) === 'true' && (await page.locator('.wall .tile[data-drawn=true]').count()) === 29 && (await page.locator('.wall .tile .cb').count()) === 29);
  await page.screenshot({ path: `${SHOTS}/osserva-parete.png` });

  // A move arrives: only that board changes.
  await page.evaluate(() => {
    window.__touched = new Set();
    new MutationObserver((records) => {
      for (const record of records) {
        const tile = (record.target instanceof Element ? record.target : record.target.parentElement)?.closest('.tile');
        if (tile) window.__touched.add(tile.dataset.game);
      }
    }).observe(document.querySelector('.wall .grid'), { subtree: true, childList: true, attributes: true, characterData: true });
  });
  move(); // The first board is the large one.
  const moved = move();
  const ply = boards().find((board) => board.id === moved).ply;
  check('a move arrives on a small board', await settles(async () => (await page.locator(`.wall .tile[data-game="${moved}"]`).getAttribute('data-ply')) === String(ply), 6000), `${moved} ${ply}`);
  await sleep(500);
  const touched = await page.evaluate(() => [...window.__touched]);
  check('…and only that board is touched', touched.length === 1 && touched[0] === moved, touched.join(' '));
  check('the large board followed its own game', (await at(page, 'ply')) === String(first.ply) && (await at(page, 'moved')) === '2', `${await at(page, 'ply')} ${first.ply} ${await at(page, 'moved')}`);

  // Looking back through the large game, and back to the live position.
  const live = await at(page, 'ply');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  check('← goes back through the moves', await settles(async () => (await at(page, 'ply')) === String(Number(live) - 2)));
  move();
  for (let i = 0; i < 29; i++) move();
  await sleep(600);
  check('while I look back, a new move does not pull the board away', (await at(page, 'ply')) === String(Number(live) - 2));
  await page.getByRole('button', { name: 'Torna alla diretta' }).click();
  check('“Torna alla diretta” shows the last move again', await settles(async () => (await at(page, 'ply')) === String(first.ply)), `${await at(page, 'ply')} ${first.ply}`);
  await page.locator('.wall .moves button').first().click();
  check('a move of the list can be clicked', await settles(async () => (await at(page, 'ply')) === '1'));
  await page.keyboard.press('End');
  await settles(async () => (await at(page, 'ply')) === String(first.ply));
  // The same keys and the same small buttons as everywhere moves are gone through.
  await page.keyboard.press('ArrowUp');
  check('↑: the starting position', await settles(async () => (await at(page, 'ply')) === '0'));
  await page.keyboard.press('ArrowDown');
  check('↓: the last move', await settles(async () => (await at(page, 'ply')) === String(first.ply)));
  const steps = page.getByRole('group', { name: 'Le mosse della partita' });
  await steps.getByRole('button', { name: 'Mossa precedente' }).click();
  check('small buttons: back', await settles(async () => (await at(page, 'ply')) === String(first.ply - 1)));
  await steps.getByRole('button', { name: 'Posizione iniziale' }).click();
  check('small buttons: the start', await settles(async () => (await at(page, 'ply')) === '0'));
  for (let i = 0; i < 20; i++) await page.keyboard.down('ArrowRight');
  await page.keyboard.up('ArrowRight');
  check('→ held down: it runs through the moves and stops at the last', await settles(async () => (await at(page, 'ply')) === String(Math.min(20, first.ply))), await at(page, 'ply'));
  await steps.getByRole('button', { name: 'Ultima posizione' }).click();
  check('small buttons: the last position, and the game is followed again', await settles(async () => (await at(page, 'ply')) === String(first.ply) && (await page.getByRole('button', { name: 'Torna alla diretta' }).count()) === 0));
  // Material: a number beside the player who is ahead, counted on the pieces of the large board.
  const leads = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.wall .player')].map((el) => [el.dataset.side, el.querySelector('[data-lead]')?.dataset.lead ?? ''])));
  const agreed = async () => {
    const lead = await leadOn(page);
    const shown = await leads();
    if (shown.white !== (lead > 0 ? String(lead) : '') || shown.black !== (lead < 0 ? String(-lead) : '')) return false;
    if (lead === 0) return true;
    // Who does not see the number hears which colour is ahead, and by how much.
    const points = Math.abs(lead) === 1 ? '1 punto' : `${Math.abs(lead)} punti`;
    return (await page.locator('.wall .player [data-lead] .sr-only').textContent()) === `Il ${lead > 0 ? 'Bianco' : 'Nero'} è avanti di ${points} di materiale`;
  };
  const met = new Set();
  let wrong = '';
  for (let back = 0; back < Math.min(first.ply, 30) && !wrong; back++) {
    if (!(await settles(agreed, 2000))) wrong = `${await at(page, 'ply')}: ${JSON.stringify(await leads())} with ${await leadOn(page)} on the board`;
    met.add(Math.sign(await leadOn(page)));
    await page.keyboard.press('ArrowLeft');
    await settles(async () => (await at(page, 'ply')) === String(first.ply - back - 1), 2000);
  }
  check('material: a number beside who is ahead and nobody else, with the words for who does not see it, at every position looked at', wrong === '' && met.size >= 2, `${wrong} ${[...met].join()}`);
  await page.keyboard.press('ArrowDown');
  await settles(async () => (await at(page, 'ply')) === String(first.ply));
  check('one stream for all of it', asked(/GET \/api\/stream\/broadcast\/round/).length === 1 && streams() === 1);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A small board and the large one change places', async () => {
  const { page, seen } = await start();
  await open(page);
  const big = await at(page, 'big');
  const order = await tiles(page).evaluateAll((all) => all.map((tile) => tile.dataset.game));
  const chosen = order[7];
  const requests = fake.log.length;
  await tiles(page).nth(7).click();
  await sleep(120);
  const props = await animatedProps(page);
  check('the swap animates transform and opacity only', props.length > 0 && props.every((prop) => prop === 'transform' || prop === 'opacity'), props.join(' '));
  check('the small board becomes the large one', await settles(async () => (await at(page, 'big')) === chosen && (await hash(page)) === `#/osserva/${round()}/${chosen}`), await hash(page));
  const after = await tiles(page).evaluateAll((all) => all.map((tile) => tile.dataset.game));
  check('the large one takes its place, and nothing else moves', after[7] === big && after.every((id, i) => i === 7 || id === order[i]), after.join(' '));
  check('the swap asks nothing to Lichess', fake.log.length === requests, tail(3));
  await sleep(900);
  check('nothing is left of the flight', (await page.locator('.fly').count()) === 0);
  const name = boards().find((board) => board.id === chosen).tags.find(([key]) => key === 'White')[1].split(',')[0];
  check('the players beside the board are those of the new game', (await page.locator('.wall .player[data-side=white] .name').innerText()).includes(name.trim()), name);
  await page.screenshot({ path: `${SHOTS}/osserva-scambio.png` });

  // The address is enough to find the same game again.
  await page.reload();
  check('after a reload the same game is the large one', await settles(async () => (await at(page, 'big')) === chosen && (await at(page, 'stream')) === 'live', 10000), await at(page, 'big'));

  // From the keyboard.
  await tiles(page).nth(2).focus();
  const next = await tiles(page).nth(2).getAttribute('data-game');
  await page.keyboard.press('Enter');
  check('a small board is chosen from the keyboard too', await settles(async () => (await at(page, 'big')) === next));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Thirty games moving for an hour', async () => {
  fake.keepAlive = 100;
  const { context, page, seen } = await start({ clock: true });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    await sleep(300);
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const of = (name) => metrics.find((m) => m.name === name).value;
    return { heap: of('JSHeapUsedSize'), nodes: of('Nodes'), listeners: of('JSEventListeners'), boards: await page.locator('.wall .tile .cb').count(), flights: await page.locator('.fly').count() };
  };
  await open(page);
  let sent = 0;
  let early;
  // An hour, half a minute at a time: every step a dozen games move, and now and then two boards change places.
  for (let step = 1; step <= 120; step++) {
    for (let i = 0; i < 12; i++) if (move()) sent++;
    // In steps shorter than the silence a stream tolerates: the streams live in real time.
    await pass(page, 30_000, 6000);
    if (step % 10 === 0) {
      // With the clock held, a real click would wait for a frame that never comes.
      await tiles(page).nth(step % 29).evaluate((tile) => tile.click());
      await page.clock.runFor(1000);
    }
    if (step === 15) {
      await settles(async () => Number(await at(page, 'moved')) >= sent - 2, 8000);
      early = await measure();
    }
  }
  check('an hour of moves: all of them arrived', await settles(async () => Number(await at(page, 'moved')) === sent, 15000), `${await at(page, 'moved')} of ${sent}`);
  check('…more than a thousand of them', sent > 1000, String(sent));
  // The last swap flies in real time, whatever the clock of the page says: it is let land.
  await sleep(900);
  const late = await measure();
  // Every small board shows the position Lichess has for it.
  const wrong = [];
  for (const board of boards()) {
    const tile = page.locator(`.wall .tile[data-game="${board.id}"]`);
    if ((await tile.count()) === 1 && (await tile.getAttribute('data-ply')) !== String(board.ply)) wrong.push(board.id);
  }
  check('every board is where Lichess says', wrong.length === 0, wrong.join(' '));
  check('one stream of moves the whole hour, never opened again', asked(/GET \/api\/stream\/broadcast\/round/).length === 1 && streams() === 1, `${asked(/GET \/api\/stream\/broadcast\/round/).length} ${streams()}`);
  check('the round was asked once', asked(/GET \/api\/broadcast\/-\/-\//).length === 1);
  check('the page does not grow', late.nodes <= early.nodes * 1.05 && late.listeners <= early.listeners + 5 && late.boards === early.boards && late.flights === 0, `nodes ${early.nodes} -> ${late.nodes}, listeners ${early.listeners} -> ${late.listeners}, boards ${early.boards} -> ${late.boards}, flights ${late.flights}`);
  check('memory is stable', late.heap - early.heap < 3_000_000, `${Math.round(early.heap / 1024)} kB -> ${Math.round(late.heap / 1024)} kB`);
  check('one request at a time', fake.together === 1, String(fake.together));

  // Leaving the section closes the stream; nothing of the wall is left.
  await page.keyboard.press('1');
  check('leaving Osserva closes the stream', await settles(async () => streams() === 0 && (await hash(page)) === '#/gioca', 6000), String(streams()));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Only the boards in sight are drawn', async () => {
  const { page, seen } = await start({ viewport: { width: 1920, height: 1080 } });
  await open(page);
  const drawn = () => page.locator('.wall .tile[data-drawn=true]').count();
  const made = () => page.locator('.wall .tile .cb').count();
  check('on a 16:9 screen the wall scrolls', (await page.locator('.wall .grid').getAttribute('data-fits')) === 'false');
  const first = await drawn();
  check('only the boards in sight exist', first > 0 && first < 29 && (await made()) === first, `${first} drawn, ${await made()} made`);
  check('the others keep their place: nothing shifts when they are drawn', await page.locator('.wall .grid').evaluate((grid) => grid.scrollHeight > grid.clientHeight * 2));
  await page.locator('.wall .grid').evaluate((grid) => (grid.scrollTop = grid.scrollHeight));
  check('scrolling draws the ones that come into sight and drops the ones that leave', await settles(async () => (await page.locator('.wall .tile').last().getAttribute('data-drawn')) === 'true' && (await page.locator('.wall .tile').first().getAttribute('data-drawn')) === 'false' && (await made()) === (await drawn()), 5000), `${await drawn()} drawn, ${await made()} made`);
  const hidden = await page.locator('.wall .tile').first().getAttribute('data-game');
  const before = boards().find((board) => board.id === hidden).ply;
  for (let i = 0; i < 30; i++) move();
  await page.locator('.wall .grid').evaluate((grid) => (grid.scrollTop = 0));
  check('a board that comes back shows where its game is now', await settles(async () => (await page.locator('.wall .tile').first().getAttribute('data-drawn')) === 'true' && Number(await page.locator('.wall .tile').first().getAttribute('data-ply')) > before && (await page.locator('.wall .tile').first().locator('.cb').count()) === 1, 6000));
  await page.screenshot({ path: `${SHOTS}/osserva-16-9.png` });
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A game ends, a round ends', async () => {
  // The first board is one move from its end.
  const first = boards()[0];
  first.ply = first.moves.length - 1;
  const { page, seen } = await start();
  await open(page);
  check('a game still being played has no link to its opening', (await page.getByRole('link', { name: 'Le tre vie su questa apertura' }).count()) === 0 && (await says(page, 'In diretta.')));
  const lastEval = first.moves[first.ply - 1].eval;
  // Between two others no side is mine: the colours by name, the number without a sign.
  const size = Math.round(Math.abs(Number(lastEval)) * 10) / 10;
  const band = size < 0.5 ? 'pari' : `${size < 1.5 ? 'leggero vantaggio' : size < 3 ? 'vantaggio' : size <= 6 ? 'netto vantaggio' : 'vantaggio decisivo'} del ${Number(lastEval) > 0 ? 'Bianco' : 'Nero'}`;
  const shown = lastEval === undefined ? '' : `${band} (${size.toFixed(1).replace('.', ',')})`;
  check(`Lichess’s evaluation is shown as it came with the PGN, with the names of the colours: ${shown}`, lastEval !== undefined && (await page.locator('.wall .foot').innerText()).includes(`Valutazione di Lichess: ${shown}`), `${lastEval} // ${await page.locator('.wall .foot').innerText()}`);
  move();
  check('the last move arrives: the result, in words', await settles(async () => (await page.locator('.wall .state').innerText()).trim() === 'Patta.', 6000), await page.locator('.wall .state').innerText());
  check('each side has its half point where the clock was', (await page.locator('.wall .player[data-side=white] .clock').innerText()).trim() === '½' && (await page.locator('.wall .player[data-side=black] .clock').innerText()).trim() === '½');
  const link = page.getByRole('link', { name: 'Le tre vie su questa apertura' });
  check('a finished game opens the three ways on its opening', (await link.getAttribute('href')) === '#/aperture/bianco/e2e4-e7e5-g1f3-b8c6-f1b5-a7a6-b5a4-g8f6-e1h1-f8e7-d2d3-b7b5', await link.getAttribute('href'));
  await link.click();
  check('…and they open there', await settles(async () => (await page.locator('.zone.right.ways').getAttribute('data-key')) === 'white e2e4,e7e5,g1f3,b8c6,f1b5,a7a6,b5a4,g8f6,e1h1,f8e7,d2d3,b7b5', 8000), await hash(page));
  check('leaving for the openings closed the stream', await settles(() => streams() === 0, 5000));

  // Every game over: the round is read once, and no stream is kept open.
  for (const board of boards()) board.ply = board.moves.length;
  const mark = fake.log.length;
  await page.goBack();
  check('a finished round opens with every result', await settles(async () => (await at(page, 'status')) === 'ready' && (await page.locator('.wall .tile[data-result="*"]').count()) === 0 && (await page.locator('.wall .moves button').count()) > 0, 10000), `${await at(page, 'status')} ${await page.locator('.wall .tile[data-result="*"]').count()}`);
  const since = fake.log.slice(mark).map((entry) => `${entry.method} ${entry.path}`);
  check('its moves are read once through the queue, and no stream is opened', since.filter((line) => line.includes(`/api/broadcast/round/${round()}.pgn`)).length === 1 && !since.some((line) => line.includes('/stream/broadcast')) && streams() === 0, since.join(' | '));
  check('a small board of a finished game shows the points instead of the clocks', /\b(1|0|½)\b/.test(await tiles(page).first().innerText()));
  await page.screenshot({ path: `${SHOTS}/osserva-turno-finito.png` });
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A game begins while I watch', async () => {
  const { page, seen } = await start();
  await open(page);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('a game begins: the stream of the broadcast is closed', await settles(() => streams() === 0, 5000), String(streams()));
  check('a game begins: the wall is gone', await settles(async () => (await page.locator('.zone.wall, .zone.rounds').count()) === 0));
  const mark = fake.log.length;
  await page.keyboard.press('5');
  check('during a game: Osserva is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.wall, .zone.rounds').count()) === 0);
  for (const where of [`#/osserva/${round()}`, `#/osserva/${round()}/${boards()[3].id}`, '#/osserva']) {
    await to(page, where);
    await sleep(500);
    check(`during a game: ${where} does not open`, (await page.locator('.zone.wall, .zone.rounds').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
  }
  for (let i = 0; i < 5; i++) move();
  await sleep(400);
  check('during a game: no broadcast is asked and no stream is opened', fake.log.slice(mark).every((entry) => !entry.path.includes('broadcast')) && streams() === 0, fake.log.slice(mark).map((entry) => entry.path).join(' '));
  await page.getByRole('link', { name: 'Torna alla partita' }).click();
  await settles(async () => (await page.locator(`[data-game="${g.id}"]`).count()) === 1);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await to(page, `#/osserva/${round()}`);
  check('after the game: the wall is back, live', await settles(async () => (await at(page, 'status')) === 'ready' && (await at(page, 'stream')) === 'live' && streams() === 1, 10000), `${await at(page, 'status')} ${await at(page, 'stream')}`);

  // A game by correspondence, started on the site: watching is allowed, evaluations are not.
  check('before: Lichess’s evaluation is shown', await says(page, 'Valutazione di Lichess'));
  fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  check('correspondence only: the wall stays open, without evaluations', await settles(async () => !(await page.locator('.wall .foot').innerText()).includes('Valutazione di Lichess') && (await at(page, 'stream')) === 'live', 6000), await page.locator('.wall .foot').innerText());
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A token of before: the rounds open all the same, asked without it', async () => {
  // Lichess gives the rounds of a public broadcast to anyone; to a request that carries a token it gives
  // them only if the token may read Studies. The app does not ask for that permission: it asks without the token.
  const token = fake.issueToken(['board:play', 'challenge:read', 'challenge:write']);
  const { context, page, seen } = await openPage(browser);
  await context.addInitScript(([k, value]) => localStorage.setItem(k, value), ['scacchi:lichess', JSON.stringify({ token, me: { id: fake.account.id, username: fake.account.username, ratings: { rapid: { rating: 1512, provisional: false } } } })]);
  await page.goto(`${BASE}#/osserva`);
  check('old token: the list is there', await settles(async () => (await list(page).getAttribute('data-status')) === 'ready' && (await says(page, 'In diretta adesso')), 8000));
  check('old token: no permission is asked for, and the rounds can be opened', !(await page.getByText('permesso').count()) && (await list(page).getByRole('button', { name: 'Accedi di nuovo' }).count()) === 0 && (await list(page).locator('.list a').count()) > 0);
  await to(page, `#/osserva/${round()}`);
  check('old token: a round opens, with its games', await settles(async () => (await tiles(page).count()) > 3 && (await at(page, 'stream')) === 'live', 12000), `${await tiles(page).count()} ${await at(page, 'stream')}`);
  const rounds = asked(/broadcast\/(-|round)|stream\/broadcast/);
  check('old token: the round and its moves were asked without the token', rounds.length >= 2 && rounds.every((entry) => !entry.auth && entry.status !== 403), rounds.map((entry) => `${entry.path} ${entry.auth} ${entry.status}`).join(' | '));
  const refused = await page.evaluate(async ([bearer, id]) => fetch(`https://lichess.org/api/broadcast/round/${id}.pgn`, { headers: { Authorization: `Bearer ${bearer}` } }).then((r) => r.status), [token, round()]);
  check('…while the same request with that token is refused, as on Lichess', refused === 403, String(refused));
  await page.keyboard.press('1');
  check('old token: Gioca works as before', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator('.go .b.main').innerText()).includes('Cerca avversario')));
  check('no errors in the console', problems(seen).filter((line) => !line.includes('403')).length === 0, problems(seen).join(' | '));
});

await group('429 and no network in Osserva', async () => {
  fake.keepAlive = 100;
  const { page, seen } = await openPage(browser);
  await page.clock.install();
  await login(page, fake, BASE);
  fake.once(/GET \/api\/broadcast\/top/, { status: 429 });
  await page.keyboard.press('5');
  await settles(async () => (await hash(page)) === '#/osserva');
  check('429: the list says Lichess asks for a minute', await settles(async () => (await list(page).getAttribute('data-trouble')) === 'rate' && (await says(page, 'Troppe richieste: Lichess chiede una pausa di un minuto.')), 8000), await list(page).innerText());
  await page.screenshot({ path: `${SHOTS}/osserva-429.png` });
  const during = () => fake.log.filter((entry) => !/stream/.test(entry.path)).length;
  const before = during();
  await to(page, `#/osserva/${round()}`);
  check('429: a round opened meanwhile waits too, and says so', await settles(async () => (await at(page, 'trouble')) === 'rate' && (await says(page, 'Poi apro il turno, da solo.')), 6000), await wall(page).innerText());
  await pass(page, 40_000);
  check('429: no request at all for the minute, and no stream', during() === before && streams() === 0, tail(4));
  await pass(page, 30_000);
  check('429: after the minute the round opens by itself', await settles(async () => (await at(page, 'status')) === 'ready' && (await at(page, 'stream')) === 'live', 12000), `${await at(page, 'status')} ${await at(page, 'trouble')} // ${tail()}`);

  // The stream falls: the wall stays, and the moves come back by themselves.
  const sent = Number(await at(page, 'moved'));
  for (const watcher of fake.open('broadcast')) watcher.end();
  await pass(page, 3000, 500);
  check('the stream falls: it is opened again by itself', await settles(async () => streams() === 1 && (await at(page, 'stream')) === 'live', 8000), `${streams()} ${await at(page, 'stream')}`);
  check('…and the wall never went away', (await tiles(page).count()) === 29 && (await at(page, 'status')) === 'ready');
  const moved = move();
  check('…and the moves arrive again', await settles(async () => Number(await at(page, 'moved')) > sent, 6000), `${moved} ${await at(page, 'moved')}`);

  // The network is gone for the round itself.
  await to(page, '#/osserva');
  await settles(async () => (await list(page).count()) === 1);
  fake.once(/GET \/api\/broadcast\/-\/-\//, 'drop');
  await to(page, `#/osserva/${round()}`);
  check('no network: the wall says Lichess does not answer, and offers to try again', await settles(async () => (await at(page, 'trouble')) === 'offline' && (await says(page, 'Lichess non risponde.')) && (await wall(page).getByRole('button', { name: 'Riprova' }).count()) === 1, 12000), await wall(page).innerText());
  await page.screenshot({ path: `${SHOTS}/osserva-senza-rete.png` });
  await pass(page, 7000);
  check('…and it tries again by itself: a few seconds later the wall is there', await settles(async () => (await at(page, 'status')) === 'ready' && (await at(page, 'stream')) === 'live', 12000), `${await at(page, 'status')} ${await at(page, 'trouble')} // ${tail()}`);

  // A round Lichess does not have.
  await to(page, '#/osserva/nothere0');
  check('a round that is not there: said plainly, with the way back', await settles(async () => (await at(page, 'trouble')) === 'missing' && (await says(page, 'Questo turno non c’è.')), 8000) && (await wall(page).getByRole('link', { name: 'Trasmissioni' }).count()) === 1);
  await sleep(600);
  check('…and it is not asked again and again', asked(/broadcast\/-\/-\/nothere0/).length === 1, String(asked(/broadcast\/-\/-\/nothere0/).length));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Osserva while my games are still downloading', async () => {
  // Games arrive slowly: the download from Rivedi lasts a long while.
  fake.useSample({ games: 420 });
  fake.gamesPerSecond = 25;
  const slow = fake.sample.games.all().filter((game) => ['rapid', 'classical'].includes(game.perf));
  const exports_ = () => fake.calls(/GET \/api\/games\/user\//);
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  await page.keyboard.press('2');
  await settles(async () => (await page.locator('.games .row').count()) > 3, 8000);
  const arriving = async () => /ne arrivano altre/.test(await page.locator('.games .status').innerText());
  check('the games are being downloaded', await settles(arriving, 4000), await page.locator('.games .status').innerText());
  const before = Date.now();
  await page.keyboard.press('5');
  const there = await settles(async () => (await list(page).count()) === 1 && (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).locator('.list.big a').count()) > 0, 8000);
  const took = Date.now() - before;
  check('the list is there within 2 seconds, while the games are still to come', there && took < 2000 && exports_().length >= 1, `${took} ms // ${tail(5)}`);
  console.log(`     the list of broadcasts, opened during the download: ${took} ms`);
  // The moves of the round take a while: the positions do not wait for them.
  fake.once(/GET \/api\/stream\/broadcast\//, { wait: 2500 });
  const opening = Date.now();
  await list(page).locator('.list.big a').first().click();
  const walled = await settles(async () => (await at(page, 'status')) === 'ready' && (await tiles(page).count()) === 29, 8000);
  check('…and so is a round, with its positions', walled && Date.now() - opening < 2000, `${Date.now() - opening} ms`);
  const large = await page.evaluate(() => [...document.querySelectorAll('.stage .cb .cb-piece, .stage .cb piece, .stage .cb [data-piece]')].length);
  const placed = await tiles(page).evaluateAll((list) => list.filter((tile) => Number(tile.getAttribute('data-ply')) > 0).length);
  check('…shown before the moves are there: every board has its position, the list of moves is still empty', (await page.locator('.wall .moves button').count()) === 0 && placed >= 20 && Number(await at(page, 'ply')) > 0, `${placed} placed, large at ${await at(page, 'ply')}, ${large} pieces, ${await page.locator('.wall .moves button').count()} moves`);
  await page.screenshot({ path: `${SHOTS}/osserva-posizioni-prima-delle-mosse.png` });
  check('…whose moves arrive after', await settles(async () => (await page.locator('.wall .moves button').count()) > 0, 8000));
  // The download gave way, and goes on by itself from where it was.
  await page.keyboard.press('2');
  const status = () => page.locator('.games .status').innerText();
  check('the games go on arriving by themselves, up to 300', await settles(async () => (await status()).startsWith('300 partite, la più recente'), 90_000), await status().catch(() => ''));
  const keys = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('scacchi-tester');
        open.onsuccess = () => {
          const all = open.result.transaction('games').objectStore('games').getAllKeys();
          all.onsuccess = () => resolve(all.result);
        };
      }),
  );
  check('300 games in the archive, none twice', keys.length === 300 && new Set(keys).size === 300, String(keys.length));
  check('…and none missing: they are the 300 most recent', slow.slice(0, 300).every((game) => keys.includes(game.id)), slow.slice(0, 300).filter((game) => !keys.includes(game.id)).length + ' missing');
  const calls = exports_();
  check('the download was cut and went on from where it was', calls.length >= 3 && calls.slice(1).every((call) => /(until|since)=\d+/.test(call.query)), calls.map((call) => call.query.replace(/&?(clocks|evals|accuracy|opening|division|perfType|literate|pgnInJson|tags|moves)=[^&]*/g, '')).join(' | '));
  check('one request at a time, and Lichess never had to say «too many»', fake.overlaps === 0 && fake.together <= 1 && fake.log.every((entry) => entry.status !== 429), `${fake.overlaps} ${fake.together}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Lichess answers with an error (502): asked again by itself', async () => {
  const tops = () => asked(/GET \/api\/broadcast\/top/);
  {
    // Once.
    const { page, seen, context } = await openPage(browser);
    await login(page, fake, BASE);
    await sleep(1500);
    fake.once(/GET \/api\/broadcast\/top/, { status: 502, body: 'Bad Gateway' });
    const before = Date.now();
    await page.keyboard.press('5');
    check('502 once: it is said at once, with when it is asked again', await settles(() => says(page, 'Lichess ha risposto con un errore (502): riprovo da solo tra 2 secondi.'), 1500), await list(page).innerText());
    await page.screenshot({ path: `${SHOTS}/osserva-502.png` });
    const there = await settles(async () => (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).locator('.list.big a').count()) > 0, 8000);
    const took = Date.now() - before;
    check('502 once: the list is there about 2 seconds later, without a gesture', there && took > 1800 && took < 4000 && tops().length === 2, `${took} ms, asked ${tops().length} times`);
    console.log(`     the list of broadcasts after one 502: ${took} ms`);
    // The round too.
    fake.once(/GET \/api\/broadcast\/-\/-\//, { status: 502, body: 'Bad Gateway' });
    const opening = Date.now();
    await to(page, `#/osserva/${round()}`);
    check('502 on a round: said too', await settles(() => says(page, 'Lichess ha risposto con un errore (502): riprovo da solo tra 2 secondi.'), 1500), await wall(page).innerText());
    const walled = await settles(async () => (await at(page, 'status')) === 'ready' && (await at(page, 'stream')) === 'live', 8000);
    check('502 on a round: it opens about 2 seconds later', walled && Date.now() - opening < 4500 && asked(/GET \/api\/broadcast\/-\/-\//).length === 2, `${Date.now() - opening} ms`);
    check('no errors in the console but the 502 itself', problems(seen).filter((line) => !line.includes('502')).length === 0, problems(seen).join(' | '));
    await context.close();
  }
  fake.reset();
  {
    // Three times: 2, 5 and 15 seconds. The fourth answer is the list.
    // (The streams live in real time: with a short sign of life they do not look silent to a clock that runs.)
    fake.keepAlive = 100;
    const { page, context } = await openPage(browser);
    await page.clock.install();
    await login(page, fake, BASE);
    await pass(page, 1500, 500);
    fake.once(/GET \/api\/broadcast\/top/, { status: 502, body: 'Bad Gateway' }, 3);
    await page.keyboard.press('5');
    const clock = () => page.evaluate(() => Date.now());
    await settles(() => tops().length === 1, 3000);
    const first = await clock();
    check('502 three times: said, and asked again after 2 seconds', (await reads(page, /riprovo da solo tra [12] second/)) && (await until(page, () => tops().length === 2, 6000)), `${tops().length}`);
    const second = await clock();
    check('…then it waits 5', (await until(page, () => reads(page, /riprovo da solo tra [45] secondi/), 2000)) && (await until(page, () => tops().length === 3, 9000)), `${tops().length} // ${(await list(page).innerText()).slice(0, 200)}`);
    const third = await clock();
    check('…then 15', (await until(page, () => reads(page, /riprovo da solo tra 1[2-5] secondi/), 2000)) && (await until(page, () => tops().length === 4, 20_000)), `${tops().length} // ${(await list(page).innerText()).slice(0, 200)}`);
    const fourth = await clock();
    const gaps = [second - first, third - second, fourth - third];
    check('…at those distances: 2, 5 and 15 seconds', // (Read from outside, half a second at a time: each distance is known to about that.)
      [2000, 5000, 15_000].every((wait, at) => gaps[at] > wait - 700 && gaps[at] < wait + 1700), gaps.join(' '));
    check('…and the fourth time the list arrives', await settles(async () => (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).locator('.list.big a').count()) > 0, 5000), `${tops().length} ${await list(page).getAttribute('data-status')}`);
    await context.close();
  }
  fake.reset();
  {
    // Four times: then it is for me to ask.
    fake.keepAlive = 100;
    const { page, context } = await openPage(browser);
    await page.clock.install();
    await login(page, fake, BASE);
    await pass(page, 1500, 500);
    fake.once(/GET \/api\/broadcast\/top/, { status: 503, body: 'Service Unavailable' }, 4);
    await page.keyboard.press('5');
    check('503 four times: it says Lichess does not send them, and why', (await until(page, async () => tops().length === 4 && (await list(page).getAttribute('data-trouble')) === 'failed', 30_000)) && (await says(page, 'Lichess non le manda.')) && (await says(page, 'Ha risposto con un errore anche dopo tre tentativi')), `${tops().length} // ${(await list(page).innerText()).slice(0, 200)}`);
    await page.screenshot({ path: `${SHOTS}/osserva-503.png` });
    await pass(page, 10_000, 2500);
    check('…and no burst: four requests in all', tops().length === 4, String(tops().length));
    await list(page).getByRole('button', { name: /Riprov/ }).evaluate((el) => el.click());
    check('…«Riprova» asks again, and the list arrives', await settles(async () => tops().length === 5 && (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).locator('.list.big a').count()) > 0, 5000), `${tops().length}`);
    await context.close();
  }
});

await group('A wait in Osserva is never mute', async () => {
  const tops = () => asked(/GET \/api\/broadcast\/top/);
  const { page, seen, context } = await openPage(browser);
  await login(page, fake, BASE);
  await sleep(1500);
  // Lichess does not answer at all.
  fake.once(/GET \/api\/broadcast\/top/, 'hang');
  await page.keyboard.press('5');
  const asked0 = Date.now();
  check('at first only «Chiedo a Lichess…»', (await says(page, 'Chiedo a Lichess le trasmissioni…')) && (await page.getByText('Lichess non ha ancora risposto').count()) === 0, (await list(page).innerText()).replace(/\n/g, ' ¶ '));
  check('after 3 seconds it says what it is waiting for', await settles(() => says(page, 'Lichess non ha ancora risposto: aspetto le trasmissioni.'), 5000), await list(page).innerText());
  const told = Date.now() - asked0;
  check('…at 3 seconds, not before and not much later', told > 2500 && told < 4500, `${told} ms`);
  check('…and there is no «Riprova» yet', (await list(page).getByRole('button', { name: 'Riprova' }).count()) === 0);
  await page.screenshot({ path: `${SHOTS}/osserva-attesa.png` });
  check('after 10 seconds there is «Riprova»', await settles(async () => (await list(page).getByRole('button', { name: 'Riprova' }).count()) === 1, 9000), await list(page).innerText());
  const offered = Date.now() - asked0;
  check('…at 10 seconds', offered > 9000 && offered < 11_500, `${offered} ms`);
  await list(page).getByRole('button', { name: 'Riprova' }).click();
  check('«Riprova» asks again: the list arrives', await settles(async () => tops().length === 2 && (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).locator('.list.big a').count()) > 0, 5000), `${tops().length} ${await list(page).getAttribute('data-status')}`);
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1, `${fake.overlaps} ${fake.together}`);

  // The last list seen is kept: on the next visit it is there at once, with its hour.
  const hour = await page.evaluate(() => new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' }).format(new Date()));
  await sleep(600);
  fake.once(/GET \/api\/broadcast\/top/, 'hang');
  await page.reload();
  await settles(() => fake.open('event').length === 1, 8000);
  await sleep(1200);
  const again = Date.now();
  await page.keyboard.press('5');
  const shown = await settles(async () => (await list(page).getAttribute('data-kept')) === 'true' && (await list(page).locator('.list.big a').count()) > 0, 4000);
  check('the last list is shown at once, while the new one is asked', shown && Date.now() - again < 1000 && tops().length === 3, `${Date.now() - again} ms, ${tops().length}`);
  check('…with its hour', await reads(page, new RegExp(`Elenco delle ${hour.slice(0, 3)}\\d\\d: chiedo a Lichess quello di adesso…`)), (await list(page).locator('.note').innerText().catch(() => '')));
  await page.screenshot({ path: `${SHOTS}/osserva-elenco-di-prima.png` });
  check('…and that wait explains itself too', await settles(() => says(page, 'Lichess non ha ancora risposto: aspetto le trasmissioni.'), 5000), await list(page).innerText());
  check('…then Lichess is asked again by itself, and the new list takes its place', await settles(async () => tops().length === 4 && (await list(page).getAttribute('data-kept')) === 'false' && (await page.getByText('chiedo a Lichess quello di adesso').count()) === 0 && (await list(page).getAttribute('data-trouble')) === '', 25_000), `${tops().length} ${await list(page).getAttribute('data-kept')} ${await list(page).getAttribute('data-trouble')}`);
  check('no errors in the console', problems(seen).filter((line) => !/ERR_|Failed to fetch|net::/.test(line)).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('The network falls and comes back, the stream of events breaks', async () => {
  const tops = () => asked(/GET \/api\/broadcast\/top/);
  fake.keepAlive = 100;
  const { page, seen, context } = await openPage(browser);
  await page.clock.install();
  await login(page, fake, BASE);
  await pass(page, 1500, 500);
  // The request is lost on the way.
  fake.once(/GET \/api\/broadcast\/top/, 'drop');
  await page.keyboard.press('5');
  check('the network falls: the list says Lichess does not answer, and that it tries again', await settles(async () => (await list(page).getAttribute('data-trouble')) === 'offline' && (await says(page, 'Lichess non risponde.')) && (await says(page, 'Riprovo da solo.')), 8000), await list(page).innerText());
  await sleep(500);
  await pass(page, 6000, 1000);
  check('…and it comes back by itself', await settles(async () => (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).locator('.list.big a').count()) > 0, 8000), `${tops().length} ${await list(page).getAttribute('data-trouble')}`);

  // The stream of events breaks while the list is waiting: what was asked is withdrawn (the state is unknown), and asked again after.
  await to(page, '#/gioca');
  await settles(async () => (await list(page).count()) === 0);
  await pass(page, 61_000, 2500);
  const mark = tops().length;
  fake.once(/GET \/api\/broadcast\/top/, 'hang');
  await page.keyboard.press('5');
  await settles(() => tops().length === mark + 1, 4000);
  for (const stream of fake.open('event')) stream.end();
  await pass(page, 4000, 500);
  const back = async () => tops().length >= mark + 2 && (await list(page).count()) === 1 && (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).getAttribute('data-kept')) !== 'true';
  let arrived = false;
  for (let i = 0; i < 20 && !arrived; i++) {
    await pass(page, 1000, 500);
    arrived = await settles(back, 300);
  }
  check('the stream of events breaks while the list waits: it is asked again, and arrives', arrived, `${tops().length - mark} asked // ${await page.locator('main').innerText()}`);
  // Out and in again at once: the screen that leaves withdraws what was asked, under the one that has just arrived.
  await to(page, '#/gioca');
  await settles(async () => (await list(page).count()) === 0);
  await pass(page, 61_000, 2500);
  const before = tops().length;
  fake.once(/GET \/api\/broadcast\/top/, { wait: 1500 });
  await page.keyboard.press('5');
  await settles(() => tops().length === before + 1, 4000);
  await page.keyboard.press('1');
  await page.keyboard.press('5');
  let again = false;
  for (let i = 0; i < 12 && !again; i++) {
    await pass(page, 1000, 500);
    again = await settles(async () => (await list(page).count()) === 1 && (await list(page).getAttribute('data-status')) === 'ready' && (await list(page).getAttribute('data-kept')) !== 'true' && (await list(page).getAttribute('data-trouble')) === '', 300);
  }
  check('out and in again at once: the list is never left unasked', again, `${tops().length - before} asked // ${(await page.locator('main').innerText()).replace(/\n/g, ' ¶ ').slice(0, 300)}`);
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1, `${fake.overlaps} ${fake.together}`);
  check('no errors in the console', problems(seen).filter((line) => !/ERR_|Failed to fetch|net::/.test(line)).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Osserva in the demo, without an account', async () => {
  const { page, seen } = await openPage(browser);
  await page.goto(`${BASE}?demo#/osserva`);
  check('demo: the list is there, with a round being played', await settles(async () => (await list(page).getAttribute('data-status')) === 'ready' && (await says(page, 'In diretta adesso')), 8000));
  await list(page).locator('.list.big a').first().click();
  check('demo: the round opens on the wall', await settles(async () => (await at(page, 'status')) === 'ready' && (await at(page, 'stream')) === 'live' && (await tiles(page).count()) === 29, 10000), `${await at(page, 'status')} ${await at(page, 'stream')}`);
  check('demo: the games move by themselves', await settles(async () => Number(await at(page, 'moved')) >= 2, 12000), await at(page, 'moved'));
  await tiles(page).nth(4).click();
  check('demo: a small board becomes the large one', await settles(async () => (await hash(page)).split('/').length === 4));
  await to(page, '#/osserva/G1U6CbQm');
  check('demo: a round that was not recorded says so', await settles(async () => (await at(page, 'trouble')) === 'missing' && (await says(page, 'Nella demo c’è un solo turno registrato')), 8000), await wall(page).innerText());
  check('demo: no request leaves the browser', fake.log.length === 0, fake.log.map((entry) => entry.path).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Sizes', async () => {
  for (const [w, h] of SIZES) {
    const { page, seen } = await openPage(browser, { viewport: { width: w, height: h } });
    await page.goto(`${BASE}?demo#/osserva`);
    await settles(async () => (await list(page).getAttribute('data-status')) === 'ready', 8000);
    await sleep(900);
    reportLayout('osserva, list', w, h, await measureLayout(page));
    const wide = w / h > 1.5;
    const shot = [2560, 1720, 1366, 390].includes(w) && [1080, 768, 844].includes(h);
    if (shot) await page.screenshot({ path: `${SHOTS}/osserva-elenco-${w}x${h}.png`, fullPage: w < 500 });

    await list(page).locator('.list.big a').first().click();
    await settles(async () => (await at(page, 'status')) === 'ready' && (await page.locator('.wall .moves button').count()) > 0, 10000);
    await sleep(900);
    reportLayout('osserva, wall', w, h, await measureLayout(page));
    if (wide) check(`wall ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    if (w / h > 2.3) check(`wall ${w}×${h}: every game in sight at once`, (await page.locator('.wall .grid').getAttribute('data-fits')) === 'true' && (await page.locator('.wall .tile[data-drawn=true]').count()) === 29);
    if (shot) await page.screenshot({ path: `${SHOTS}/osserva-${w}x${h}.png`, fullPage: w < 500 });

    // The swap: one movement, nothing but transform and opacity.
    await tiles(page).first().click();
    await sleep(120);
    const props = await animatedProps(page);
    check(`wall ${w}×${h}: a swap animates transform and opacity only`, props.every((prop) => prop === 'transform' || prop === 'opacity'), props.join(' '));
    await sleep(900);
    reportLayout('osserva, after a swap', w, h, await measureLayout(page));
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await page.context().close();
  }
});

await browser.close();
await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
