/**
 * The real client against a fake Lichess: the production build, with its
 * Content-Security-Policy, in a Chromium that resolves lichess.org to
 * e2e/fake-lichess.mjs. No account, no token of a real person, no network.
 *
 *   npm run build && npm run e2e
 */
import { BASE_SCOPES, startFakeLichess } from './fake-lichess.mjs';
import { check, failed, launch, openPage, problems, says, settles, sleep, startApp, leaveButton, leaveLichess } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4175);
const BASE = app.base;
const browser = await launch(fake);

/** Runs a group of checks; a crash in one group does not hide the others. */
async function group(name, run) {
  console.log(`\n# ${name}`);
  fake.reset();
  try {
    await run();
  } catch (error) {
    check(`${name}: ran to the end`, false, String(error?.stack ?? error).split('\n').slice(0, 4).join(' | '));
  }
}

const mainButton = (page) => page.locator('.go .b.main');
/** Waits until nothing new has reached Lichess for a while. */
async function quiet(ms = 700) {
  for (let seen = -1; seen !== fake.log.length; ) {
    seen = fake.log.length;
    await sleep(ms);
  }
}
const stored = (page) => page.evaluate(() => localStorage.getItem('scacchi:lichess'));
/** Everything a secret could hide in: what was printed, and every address asked or shown. */
const leaks = (seen, secrets) => {
  const haystack = [...seen.console, ...seen.errors, ...seen.requests.filter((u) => !u.includes('/api/token') && !u.includes('?code=')), ...seen.urls.filter((u) => !u.includes('?code='))].join('\n');
  return secrets.filter((s) => s && haystack.includes(s));
};

async function login(page) {
  await mainButton(page).click();
  return settles(() => page.locator('nav .account').isVisible(), 8000);
}

/* ------------------------------------------------------------------ */

await group('Login, refusal, logout, expired token', async () => {
  const { context, page, seen } = await openPage(browser);
  await page.goto(`${BASE}#/gioca`);
  check('logged out: the main action is the login', await settles(async () => (await mainButton(page).innerText()) === 'Accedi con Lichess'));
  check('logged out: trying it at once is one step away, and the screen says what the access is for', (await page.getByRole('button', { name: 'Prova subito, senza account' }).isVisible()) && (await says(page, 'La password la scrivi solo su lichess.org')) && (await says(page, 'Gioca su Lichess, da qui.')));
  check('logged out: nothing was asked to Lichess', fake.log.length === 0, JSON.stringify(fake.log));

  // Refused on Lichess.
  fake.oauth = 'deny';
  await mainButton(page).click();
  check('refusal: a clear message', await says(page, 'Non hai dato il permesso'));
  check('refusal: the address is clean', await settles(() => page.url() === `${BASE}#/gioca`), page.url());
  check('refusal: still a normal screen', (await mainButton(page).innerText()) === 'Accedi con Lichess');
  check('refusal: no token was asked', fake.calls(/POST \/api\/token/).length === 0);

  // Granted.
  fake.oauth = 'grant';
  check('login: the name appears in the bar', await login(page));
  const asked = fake.authorizeRequests.at(-1);
  check('login: Lichess was asked with PKCE S256 and every permission the app uses, at once',
    asked.response_type === 'code' && asked.client_id === 'sciassa-scacchi' && asked.code_challenge_method === 'S256' &&
    asked.scope === 'board:play challenge:read challenge:write puzzle:read puzzle:write' && asked.redirect_uri === BASE && asked.state.length >= 16,
    JSON.stringify(asked));
  check('login: back where the user was, with nothing of the login in the address', page.url() === `${BASE}#/gioca`, page.url());
  check('login: the name is the one of the account', (await page.locator('nav .account').innerText()).trim() === 'Tester');
  check('login: the Rapid rating stands beside the mode of the chosen time', await settles(async () => /^Rapid\s*, il tuo punteggio\s*1512$/.test((await page.locator('.clocks .mode.here[data-speed="Rapid"] h3').innerText()).trim())), await page.locator('.clocks .mode.here h3').innerText().catch(() => ''));
  const saved = JSON.parse(await stored(page));
  check('login: a long token is kept, in this browser only', saved.token.length > 512 && fake.tokens.has(saved.token));
  check('login: the problem of the refusal is gone', !(await page.locator('.problem').count()));
  check('login: the permissions that were given are kept beside the token', saved.scopes.length === 5 && saved.scopes.includes('puzzle:write') && !saved.scopes.some((scope) => scope.startsWith('study')), JSON.stringify(saved.scopes));
  check('login: one request at a time', fake.overlaps === 0);

  // A reload keeps the session and asks the account again.
  const before = fake.calls(/GET \/api\/account$/).length;
  await page.reload();
  check('reload: still logged in', await settles(() => page.locator('nav .account').isVisible()));
  check('reload: the account is read again', await settles(() => fake.calls(/GET \/api\/account$/).length === before + 1));

  // Logout revokes the token on Lichess.
  const exit = await leaveButton(page);
  check('my name in the bar opens my page, with the way out', (await page.locator('dialog.profile [data-profile]').getAttribute('data-profile')) === 'Tester' && (await exit.innerText()).trim() === 'Esci da Lichess');
  await exit.click();
  check('logout: the first press only asks', (await settles(async () => (await exit.innerText()).trim() === 'Esci davvero?')) && (await stored(page)) !== null);
  await exit.click();
  check('logout: back to the login', await settles(async () => (await mainButton(page).innerText()) === 'Accedi con Lichess'));
  check('logout: the token was revoked on Lichess', fake.calls(/DELETE \/api\/token/).length === 1 && !fake.tokens.has(saved.token));
  check('logout: nothing is left in the browser', (await stored(page)) === null);

  // Logout when Lichess cannot be reached: the local copy goes all the same.
  await login(page);
  const second = JSON.parse(await stored(page)).token;
  fake.once(/DELETE \/api\/token/, 'drop');
  await leaveLichess(page);
  check('logout offline: logged out here all the same', await settles(async () => (await stored(page)) === null && (await mainButton(page).innerText()) === 'Accedi con Lichess'));

  // The token stops working: no refresh exists, so everything is forgotten.
  await login(page);
  const third = JSON.parse(await stored(page)).token;
  // The games that arrive by themselves after a login must have finished: a token that dies
  // while they are arriving is another story (the message would come before the reload).
  await quiet();
  fake.tokens.clear();
  await page.reload();
  check('expired token: asked to log in again', await says(page, 'Accedi di nuovo'), `${(await page.locator('.go').innerText().catch(() => 'no .go')).replace(/\s+/g, ' ')} | ${fake.log.slice(-5).map((e) => `${e.method} ${e.path} ${e.status ?? ''}`).join(', ')}`);
  check('expired token: forgotten', await settles(async () => (await stored(page)) === null && !(await page.locator('nav .account').count())));

  // The code is no longer good when it comes back.
  fake.codeLifetime = 0;
  await mainButton(page).click();
  check('expired code: a clear message', await says(page, 'Il codice di accesso è scaduto'));
  check('expired code: clean address, normal screen', page.url() === `${BASE}#/gioca` && (await mainButton(page).innerText()) === 'Accedi con Lichess');
  fake.codeLifetime = undefined;

  // The page comes back with a code it never asked for (a reload half way, an old link).
  const tokenCalls = fake.calls(/POST \/api\/token/).length;
  await page.goto(`${BASE}?code=liu_stale&state=whatever#/aspetto`);
  check('stale return: the address is cleaned at once', await settles(() => page.url() === `${BASE}#/aspetto`), page.url());
  await page.goto(`${BASE}#/gioca`);
  check('stale return: a clear message', await says(page, 'interrotto a metà'));
  check('stale return: the code is not sent anywhere', fake.calls(/POST \/api\/token/).length === tokenCalls);

  // An answer to somebody else's question: the state does not match.
  await page.evaluate(() => sessionStorage.setItem('scacchi:oauth', JSON.stringify({ verifier: 'v'.repeat(43), state: 'mine', back: '#/gioca' })));
  await page.goto(`${BASE}?code=liu_forged&state=theirs`);
  check('wrong state: refused without asking a token', (await says(page, 'interrotto a metà')) && fake.calls(/POST \/api\/token/).length === tokenCalls);

  // The demo still runs, without an account and without Lichess.
  const calls = fake.log.length;
  await page.goto(`${BASE}?demo#/gioca`);
  await mainButton(page).click();
  check('demo with ?demo: a game starts', await settles(async () => (await page.locator('[role=timer]').count()) === 2));
  await page.goto(`${BASE}#/gioca`);
  await page.getByRole('button', { name: 'Prova subito, senza account' }).click();
  check('demo without account: a game starts', await settles(async () => (await page.locator('[role=timer]').count()) === 2));
  check('demo: Lichess is not contacted', fake.log.length === calls);

  const secrets = [saved.token, second, third, ...fake.authorizeRequests.map((r) => r.code_challenge)];
  check('no token in the console or in any address', leaks(seen, [saved.token, second, third]).length === 0);
  check('no code left in the address bar', !seen.urls.at(-1).includes('code=') && secrets.length > 3);
  const foreign = seen.requests.filter((u) => !u.startsWith('http://localhost:4175/') && !u.startsWith('https://lichess.org/') && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('requests go only to the app and to lichess.org', foreign.length === 0, foreign.join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('The stream of events: one tab, reconnection, silence', async () => {
  const first = await openPage(browser);
  await first.page.goto(`${BASE}#/gioca`);
  await login(first.page);
  check('logged in: the stream of events opens', await settles(() => fake.open('event').length === 1));
  check('the stream carries the token and is outside the queue', fake.calls(/GET \/api\/stream\/event/).every((e) => e.auth) && fake.overlaps === 0);

  // A second tab of the same browser must not open a second stream.
  const second = await openPage(browser, { context: first.context });
  await second.page.goto(`${BASE}#/gioca`);
  check('second tab: says the game is in the other tab', await says(second.page, 'La partita è nell’altra scheda'));
  check('second tab: still one stream only', fake.open('event').length === 1 && fake.calls(/GET \/api\/stream\/event/).length === 1);
  await second.page.getByRole('button', { name: 'Gioca qui' }).click();
  check('"Gioca qui": the first tab gives way', await says(first.page, 'La partita è nell’altra scheda'));
  check('"Gioca qui": one stream, now of the second tab', await settles(() => fake.open('event').length === 1 && fake.calls(/GET \/api\/stream\/event/).length === 2));
  check('"Gioca qui": the second tab is a normal screen again', await settles(async () => !(await second.page.getByText('La partita è nell’altra scheda').count())));
  await second.page.close();
  check('the tab that plays is closed: the other one takes the stream back', await settles(() => fake.open('event').length === 1 && fake.calls(/GET \/api\/stream\/event/).length === 3, 8000));
  check('back to a normal screen', await settles(async () => !(await first.page.getByText('La partita è nell’altra scheda').count())));

  // The connection breaks: it comes back by itself, after about a second.
  let opened = fake.calls(/GET \/api\/stream\/event/).length;
  let at = Date.now();
  fake.cut('event');
  check('cut: the stream is opened again', await settles(() => fake.open('event').length === 1 && fake.calls(/GET \/api\/stream\/event/).length === opened + 1, 5000));
  check('cut: not at once, and within a few seconds', Date.now() - at >= 900 && Date.now() - at < 4000, `${Date.now() - at} ms`);

  // The connection stays open but nothing arrives any more, not even the empty lines.
  fake.keepAlive = 1000;
  fake.cut('event');
  await settles(() => fake.open('event').length === 1, 5000);
  opened = fake.calls(/GET \/api\/stream\/event/).length;
  at = Date.now();
  fake.stall('event');
  const reopened = await settles(() => fake.calls(/GET \/api\/stream\/event/).length === opened + 1, 20_000);
  check('silent stream: closed and opened again within 20 seconds', reopened, `${Date.now() - at} ms`);
  check('silent stream: not before 15 seconds of silence', Date.now() - at >= 15_000, `${Date.now() - at} ms`);

  // Logging out closes the stream.
  await leaveLichess(first.page);
  check('logout: the stream is closed', await settles(() => fake.open('event').length === 0));
  check('no errors in the console', problems(first.seen).length === 0, problems(first.seen).join(' | '));
  await first.context.close();
});

await group('A token from before the other sections existed', async () => {
  // What a browser that logged in last month holds: a token for playing only, and no list of permissions.
  const token = fake.issueToken(BASE_SCOPES);
  const asked = fake.authorizeRequests.length;
  const { context, page, seen } = await openPage(browser);
  await context.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    ['scacchi:lichess', JSON.stringify({ token, me: { id: 'tester', username: 'Tester', ratings: { rapid: { rating: 1512, provisional: false } } } })],
  );
  await page.goto(`${BASE}#/gioca`);
  check('old token: still logged in, with the name of the account', await settles(() => page.locator('nav .account').isVisible()) && (await page.locator('nav .account').innerText()).trim() === 'Tester');
  check('old token: the main action looks for an opponent', await settles(async () => (await mainButton(page).innerText()) === 'Cerca avversario'));
  check('old token: nobody was sent to Lichess to log in again', fake.authorizeRequests.length === asked);
  await mainButton(page).click();
  check('old token: the seek is on Lichess', await settles(() => fake.seeks.size === 1));
  const game = fake.pair({ color: 'white' });
  check('old token: the game opens', await settles(() => page.locator(`[data-game="${game.id}"]`).count().then((n) => n > 0), 8000));
  // The fake keeps to the permissions, as Lichess does.
  const statuses = await page.evaluate(
    async ([bearer, round]) => {
      const ask = (path) => fetch(`https://lichess.org${path}`, { headers: { Authorization: `Bearer ${bearer}` } }).then((r) => r.status);
      return [await ask('/api/games/user/tester?max=1'), await ask('/api/puzzle/batch/mix?nb=1'), await ask(`/api/broadcast/round/${round}.pgn`)];
    },
    [token, fake.sample.broadcast.roundId],
  );
  check('old token: games are readable; puzzles, and a round asked with the token, want a permission it does not have', statuses.join() === '200,403,403', statuses.join());
  check('old token: no errors in the console', problems(seen).filter((p) => !p.includes('403')).length === 0, problems(seen).join(' | '));
  await context.close();
});

await browser.close();
await app.close();
await fake.close();

console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
