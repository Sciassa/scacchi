/**
 * No button is mute. Every button that asks something to Lichess or to the
 * engine is pressed four times, each on a new page: with the answer 403,
 * 404, 429, and with no answer at all. Each time the screen must change:
 * while it waits it says what it is doing, and after a refusal it says why.
 * A press that leaves the screen as it was is the defect looked for here.
 *
 * The production build against the fake Lichess; no account, no real network.
 *
 *   npm run build && node e2e/pulsanti.mjs [filter]
 *   SAY=1 node e2e/pulsanti.mjs          prints what each screen said
 */
import { startFakeLichess } from './fake-lichess.mjs';
import { check, failed, launch, login, openPage, problems, settles, SHOTS, sleep, startApp, leaveButton } from './harness.mjs';

const only = process.argv[2];
const fake = await startFakeLichess();
const app = await startApp(4185);
const BASE = app.base;
const browser = await launch(fake);

const MODES = {
  403: { status: 403, body: { error: 'Forbidden' } },
  404: { status: 404, body: { error: 'Not found.' } },
  429: { status: 429, body: { error: 'Too many requests. Wait and retry.' } },
  none: 'hang',
};
const NAMES = { 403: '403', 404: '404', 429: '429', none: 'no answer' };

/** For a «Riprova», whose screen already said what was wrong: after the new refusal it must say this. */
const WHY = {
  403: /permesso|errore|non dipende|non permette|non lo permette|non ha accettato|non è partito|non manda|non lo manda|non le manda/i,
  404: /non trova|non c’è|errore|non dipende|non ha |non è partito|non manda|non lo manda|non le manda/i,
  429: /pausa|Troppe richieste|minuto|Riprova tra/i,
};

/**
 * What a person sees: the address, the text, and every button with its
 * label and whether it can be pressed. Digits are levelled out, so that a
 * clock or a countdown going on by itself is not taken for an answer.
 */
const look = (page) =>
  page.evaluate(() => {
    const level = (text) => text.replace(/\d/g, '#');
    const buttons = [...document.querySelectorAll('button, a.b')].map((b) => `${b.textContent.trim()}${b.disabled ? ' (off)' : ''}`);
    return level(`${location.hash}\n${document.body.innerText}\n--\n${buttons.join(' | ')}`);
  });

/** Waits until the screen has stopped changing for a while. */
async function still(page, quietFor = 500, ms = 12_000) {
  const deadline = Date.now() + ms;
  let last = await look(page);
  let since = Date.now();
  while (Date.now() < deadline) {
    await sleep(100);
    const now = await look(page);
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= quietFor) return true;
  }
  return false;
}

/** The lines of the second screen that the first did not have. */
const fresh = (before, after) => {
  const had = new Set(before.split('\n').map((line) => line.trim()));
  return [...new Set(after.split('\n').map((line) => line.trim()))].filter((line) => line !== '' && line !== '--' && !had.has(line));
};

const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const main = (page) => page.locator('.go .b.main');
const retry = (scope) => scope.getByRole('button', { name: /^Riprov/ });
const waitFor = async (locator, ms = 15_000) => {
  if (!(await settles(() => locator.first().isVisible(), ms))) throw new Error('the button to press never appeared');
  return locator.first();
};
/** A game of mine that has just started, on the screen. */
async function inGame(page, moves = []) {
  const game = fake.startGame({ color: 'white', source: 'friend', moves });
  if (!(await settles(() => page.locator(`.zone.mine[data-game="${game.id}"]`).isVisible(), 8000))) throw new Error('the game did not open');
  return game;
}
const drop = (match) => fake.once(match, 'drop', 50);

/**
 * The buttons. `ready` takes a new page, logged in unless `anonymous`, to the
 * moment before the press and returns the press. `match` is the request the
 * press sends. `again` marks a «Riprova»: something has already failed once
 * (the connection, cut by `first`), and the same reason may be on the screen
 * after the second failure.
 */
const BUTTONS = [
  /* ---------- Gioca ---------- */
  {
    name: 'Accedi con Lichess',
    anonymous: true,
    match: /POST \/api\/token/,
    ready: async (page) => {
      await page.goto(`${BASE}#/gioca`);
      const button = await waitFor(main(page));
      return () => button.click();
    },
  },
  {
    name: 'Esci',
    match: /DELETE \/api\/token/,
    ready: async (page) => {
      const exit = await leaveButton(page);
      await exit.click();
      return () => exit.click();
    },
  },
  {
    name: 'Il mio profilo',
    match: /GET \/api\/user\/[\w-]+$/,
    ready: async (page) => {
      const button = await waitFor(page.locator('nav .account'));
      return () => button.click();
    },
  },
  {
    name: 'Il profilo dell’avversario',
    match: /GET \/api\/user\/[\w-]+$/,
    ready: async (page) => {
      await inGame(page, ['e2e4', 'e7e5']);
      const button = await waitFor(page.locator('.zone.them .who'));
      return () => button.click();
    },
  },
  {
    name: 'Cerca avversario',
    match: /POST \/api\/board\/seek/,
    ready: async (page) => {
      const button = await waitFor(page.getByRole('button', { name: 'Cerca avversario' }));
      return () => button.click();
    },
  },
  {
    name: 'Gioca contro il computer',
    match: /POST \/api\/challenge\/ai$/,
    ready: async (page) => {
      await page.getByRole('radio', { name: /Computer/ }).click();
      return () => main(page).click();
    },
  },
  {
    name: 'Sfida un amico',
    match: /POST \/api\/challenge\/(?!ai$)\w+$/,
    ready: async (page) => {
      await page.getByRole('radio', { name: /Un amico/ }).click();
      await page.getByLabel('Nome utente del tuo amico su Lichess').fill('Amica');
      return () => main(page).click();
    },
  },
  {
    name: 'Accetta una sfida',
    match: /POST \/api\/challenge\/\w+\/accept/,
    ready: async (page) => {
      fake.challengeMe({ from: fake.users.rivale });
      const button = await waitFor(page.getByRole('group', { name: 'Sfida di Rivale' }).getByRole('button', { name: 'Accetta' }));
      return () => button.click();
    },
  },
  {
    name: 'Rifiuta una sfida',
    match: /POST \/api\/challenge\/\w+\/decline/,
    ready: async (page) => {
      fake.challengeMe({ from: fake.users.rivale });
      const button = await waitFor(page.getByRole('group', { name: 'Sfida di Rivale' }).getByRole('button', { name: 'Rifiuta' }));
      return () => button.click();
    },
  },
  {
    name: 'Annulla partita',
    match: /POST \/api\/board\/game\/\w+\/abort/,
    ready: async (page) => {
      await inGame(page);
      const button = await waitFor(page.getByRole('button', { name: 'Annulla partita' }));
      return () => button.click();
    },
  },
  {
    name: 'Patta',
    match: /POST \/api\/board\/game\/\w+\/draw\/yes/,
    ready: async (page) => {
      await inGame(page, ['e2e4', 'e7e5']);
      const button = await waitFor(page.getByRole('button', { name: 'Patta', exact: true }));
      return () => button.click();
    },
  },
  {
    name: 'Riprendi',
    match: /POST \/api\/board\/game\/\w+\/takeback\/yes/,
    ready: async (page) => {
      await inGame(page, ['e2e4', 'e7e5']);
      const button = await waitFor(page.getByRole('button', { name: 'Riprendi', exact: true }));
      return () => button.click();
    },
  },
  {
    name: 'Invia',
    match: /POST \/api\/board\/game\/\w+\/chat/,
    ready: async (page) => {
      await inGame(page, ['e2e4', 'e7e5']);
      await (await waitFor(page.getByRole('button', { name: /^Chat/ }))).click();
      await (await waitFor(page.getByRole('textbox', { name: 'Messaggio per l’avversario' }))).fill('Buona partita!');
      const button = await waitFor(page.getByRole('button', { name: 'Invia', exact: true }));
      return () => button.click();
    },
  },
  {
    name: 'Abbandona',
    match: /POST \/api\/board\/game\/\w+\/resign/,
    ready: async (page) => {
      await inGame(page, ['e2e4', 'e7e5']);
      await (await waitFor(page.getByRole('button', { name: 'Abbandona' }))).click();
      const button = await waitFor(page.getByRole('button', { name: 'Confermi? Abbandona' }));
      return () => button.click();
    },
  },
  {
    name: 'Accetta la patta offerta',
    match: /POST \/api\/board\/game\/\w+\/draw\/yes/,
    ready: async (page) => {
      const game = await inGame(page, ['e2e4', 'e7e5']);
      fake.opponent(game.id).offerDraw();
      const button = await waitFor(page.locator('.zone.mine').getByRole('button', { name: 'Accetta' }));
      return () => button.click();
    },
  },

  /* ---------- Rivedi ---------- */
  {
    name: 'Riprova, elenco delle partite',
    again: true,
    match: /GET \/api\/games\/user\//,
    first: () => drop(/GET \/api\/games\/user\//),
    ready: async (page) => {
      await page.keyboard.press('2');
      const button = await waitFor(retry(page.locator('.zone')));
      return () => button.click();
    },
  },
  {
    name: 'Riprova, partita non ancora scaricata',
    again: true,
    match: /POST \/api\/games\/export\/_ids/,
    ready: async (page) => {
      drop(/POST \/api\/games\/export\/_ids/);
      await to(page, '#/rivedi/zzzzzzzz');
      const button = await waitFor(retry(page.locator('.zone')));
      return () => button.click();
    },
  },
  {
    name: 'Riprova, il motore non parte',
    again: true,
    engine: true,
    // Whatever the answer, the file of the engine did not come: the sentence is the same.
    why: /motore non è partito/,
    ready: async (page, { context }) => {
      await context.route('**/engine/**', (route) => route.abort());
      await settles(() => fake.calls(/GET \/api\/games\/user\//).some((entry) => entry.status === 200), 15_000);
      await to(page, `#/rivedi/${[...fake.sample.state.unanalysed][0]}`);
      const button = await waitFor(retry(page.locator('.zone')), 30_000);
      return () => button.click();
    },
  },

  /* ---------- Allenati ---------- */
  {
    name: 'Riprova, puzzle',
    again: true,
    match: /GET \/api\/puzzle\//,
    first: () => drop(/GET \/api\/puzzle\//),
    ready: async (page) => {
      await to(page, '#/allenati/puzzle');
      const button = await waitFor(retry(page.locator('.zone.right')));
      return () => button.click();
    },
  },
  {
    name: 'Riprova, tablebase',
    again: true,
    match: /GET \/standard/,
    first: () => drop(/GET \/standard/),
    ready: async (page) => {
      await to(page, '#/allenati/finali/opposizione');
      const button = await waitFor(retry(page.locator('.zone.right')));
      return () => button.click();
    },
  },

  /* ---------- Aperture ---------- */
  {
    name: 'Riprova, le colonne delle aperture',
    again: true,
    match: /GET \/masters/,
    // A connection that falls is tried again without asking: «Riprova» is for an error of Lichess,
    // and only after the queue has asked again by itself three times (2, 5 and 15 seconds).
    first: () => fake.once(/GET \/masters/, { status: 500, body: { error: 'Internal error' } }, 50),
    ready: async (page) => {
      await to(page, '#/aperture/bianco');
      if (!(await settles(() => page.getByText(/Lichess ha risposto con un errore \(500\): riprovo da solo tra \d+ second/).first().isVisible(), 6000))) throw new Error('the error being tried again was never said');
      const button = await waitFor(retry(page.locator('.ways .legend')), 40_000);
      return () => button.click();
    },
  },
  {
    name: 'Riprova, la partita di prova',
    again: true,
    engine: true,
    // Whatever the answer, the file of the engine did not come: the sentence is the same.
    why: /Stockfish non è partito/,
    ready: async (page, { context }) => {
      await context.route('**/engine/**', (route) => route.abort());
      // With White at the end of the Italian it is Black's move: the engine is asked at once, and does not come.
      await to(page, '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/prova');
      const button = await waitFor(retry(page.locator('.zone.right.trial')), 30_000);
      return () => button.click();
    },
  },
  {
    name: 'Studia questa linea',
    // The line is made longer with what the masters play: when they do not answer it is studied as it is, and it says so.
    match: /GET \/masters/,
    ready: async (page) => {
      await to(page, '#/aperture/scheda/e2e4-c7c6-d2d4-d7d5');
      const button = await waitFor(page.getByRole('link', { name: 'Studia questa linea' }));
      return () => button.click();
    },
  },

  /* ---------- Osserva ---------- */
  {
    name: 'Riprova, le trasmissioni',
    again: true,
    match: /GET \/api\/broadcast\/top/,
    first: () => drop(/GET \/api\/broadcast\/top/),
    ready: async (page) => {
      await page.keyboard.press('5');
      const button = await waitFor(retry(page.locator('.zone')));
      return () => button.click();
    },
  },
  {
    name: 'Riprova, il turno',
    again: true,
    match: /GET \/api\/broadcast\/-\/-\//,
    ready: async (page) => {
      drop(/GET \/api\/broadcast\/-\/-\//);
      await to(page, `#/osserva/${fake.sample.broadcast.roundId}`);
      const button = await waitFor(retry(page.locator('.zone')));
      return () => button.click();
    },
  },
];

async function trial(button, mode) {
  const name = `${button.name}, ${NAMES[mode]}`;
  fake.reset();
  button.first?.();
  const opened = await openPage(browser, button.engine ? { serviceWorkers: 'block' } : {});
  const { page, context, seen } = opened;
  try {
    if (!button.anonymous) await login(page, fake, BASE);
    const press = await button.ready(page, opened);
    await still(page);
    const before = await look(page);

    // From here on the request of this button gets the answer of this trial, and nothing else.
    fake.rules.length = 0;
    if (button.engine) {
      await context.unroute('**/engine/**');
      await context.route('**/engine/**', (route) => (mode === 'none' ? undefined : route.fulfill({ status: Number(mode), body: '' })));
    } else fake.once(button.match, MODES[mode], 50);
    const asked = button.engine ? 0 : fake.calls(button.match).length;

    await press();
    const moved = await settles(async () => (await look(page)) !== before, 3000);
    if (mode === 'none') {
      // Nothing comes: the screen must have settled on something that says it is waiting.
      await still(page, 600, 5000);
      const waiting = fresh(before, await look(page));
      check(`${name}: while it waits, the screen says so`, moved && waiting.length > 0, moved ? 'it changed, and then went back to how it was' : 'the screen stayed as it was');
      if (process.env.SAY) console.log(`      ${waiting.join(' / ').slice(0, 260)}`);
    } else {
      const answered = button.engine || (await settles(() => fake.calls(button.match).slice(asked).some((entry) => entry.status === Number(mode)), 12_000));
      await still(page, 1200);
      const after = await look(page);
      const said = fresh(before, after);
      check(`${name}: Lichess was asked and answered ${mode}`, answered, fake.log.slice(-4).map((entry) => `${entry.method} ${entry.path} ${entry.status}`).join(' | '));
      check(`${name}: the screen changes`, moved, 'the screen stayed as it was');
      const why = button.again ? (button.why ?? WHY[mode]).test(after) : said.some((line) => line.length >= 20);
      check(`${name}: it says why`, why, said.join(' / ').slice(0, 300) || 'the screen is the one of before the press');
      if (process.env.SAY) console.log(`      ${said.join(' / ').slice(0, 260)}`);
    }
    // A refused request is written in the console by the browser itself: that is not a fault of the page.
    // Nor is the service worker that keeps the engine, which the trial of the engine blocks on purpose.
    const trouble = problems(seen).filter((line) => !/Failed to load resource|net::ERR_|Service Worker registration blocked/.test(line));
    check(`${name}: nothing breaks in the page`, trouble.length === 0, trouble.join(' | ').slice(0, 300));
  } catch (error) {
    check(`${name}: ran to the end`, false, String(error?.stack ?? error).split('\n').slice(0, 3).join(' | '));
    await page.screenshot({ path: `${SHOTS}/failed-pulsanti-${button.name.replace(/\W+/g, '-')}-${mode}.png` }).catch(() => {});
  }
  await context.close().catch(() => {});
}

for (const button of BUTTONS) {
  if (only && !button.name.toLowerCase().includes(only.toLowerCase())) continue;
  console.log(`\n# ${button.name}`);
  for (const mode of Object.keys(MODES)) await trial(button, mode);
}

await browser.close();
await app.close();
await fake.close();
if (failed()) {
  console.log(`\n${failed()} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll checks passed.');
