/**
 * The pictures of the README and the preview shown when the link is shared, taken from the
 * built app in demo: nothing in them belongs to an account.
 *
 *   npm run build && node e2e/immagini.mjs
 *
 * It writes `docs/immagini/{partita,riepilogo,aperture}.png` (1920×810: the 21:9 screen at
 * three quarters) and `public/anteprima.png` (1200×630, the size a shared link asks for).
 * To run again, by hand, when the look of those screens changes; the build then has to be made
 * once more, because the preview is one of its files.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { startFakeLichess } from './fake-lichess.mjs';
import { clickMove, launch, openPage, ROOT, settles, sleep, startApp } from './harness.mjs';

const DOCS = join(ROOT, 'docs', 'immagini');
mkdirSync(DOCS, { recursive: true });

const fake = await startFakeLichess();
const app = await startApp(4992);
const browser = await launch(fake);

/** Nothing moves any more: no animation that ends is running, and the text has stopped changing. */
async function still(page, most = 6000) {
  const state = () =>
    page.evaluate(() => {
      const moving = document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)).length;
      return `${moving}:${document.body.innerText.length}`;
    });
  const until = Date.now() + most;
  let last = '';
  await sleep(400);
  while (Date.now() < until) {
    const now = await state();
    if (now === last && now.startsWith('0:')) return;
    last = now;
    await sleep(250);
  }
}

/** A demo game, a few moves in: the Italian, as far as the opponent of the demo allows. */
async function game(page) {
  await page.goto(`${app.base}?demo#/gioca`);
  await page.locator('.stage .cb-pc').first().waitFor();
  await page.locator('.go .b.main').click();
  await page.getByRole('timer').first().waitFor();
  for (const [from, to] of [['e2', 'e4'], ['g1', 'f3'], ['f1', 'c4'], ['d2', 'd3']]) {
    const before = await page.locator('.moves b').count();
    await clickMove(page, from, to);
    // My move and the answer: two more in the list. A move the position no longer allows is left out.
    await settles(async () => (await page.locator('.moves b').count()) >= before + 2, 6000);
  }
  await page.mouse.move(8, 8);
  await still(page);
}

const wide = { viewport: { width: 2560, height: 1080 }, deviceScaleFactor: 0.75 };

{
  const { context, page } = await openPage(browser, wide);
  await game(page);
  await page.screenshot({ path: join(DOCS, 'partita.png') });
  await context.close();
}
{
  const { context, page } = await openPage(browser, wide);
  await page.goto(`${app.base}?demo#/rivedi/demo0002`);
  await page.getByText('Com’è andata, fase per fase').waitFor();
  // The columns are whole only when the engine has nothing more to add.
  await settles(async () => (await page.locator('.phases[data-settled="true"]').count()) > 0, 180_000);
  await still(page);
  await page.screenshot({ path: join(DOCS, 'riepilogo.png') });
  await context.close();
}
{
  const { context, page } = await openPage(browser, wide);
  await page.goto(`${app.base}?demo#/aperture`);
  await page.getByText('Le tue aperture').first().waitFor();
  await still(page);
  await page.screenshot({ path: join(DOCS, 'aperture.png') });
  await context.close();
}
{
  const { context, page } = await openPage(browser, { viewport: { width: 1600, height: 840 }, deviceScaleFactor: 0.75 });
  await game(page);
  await page.screenshot({ path: join(ROOT, 'public', 'anteprima.png') });
  await context.close();
}

await browser.close();
await app.close();
await fake.close();
console.log('docs/immagini/partita.png, riepilogo.png, aperture.png e public/anteprima.png');
