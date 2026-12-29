/**
 * What I draw on the board with the right button: arrows, circles, the
 * second colour, and how they go away. On every large board of the app, in
 * the demo: nothing of this ever leaves the browser.
 * The production build, with its Content-Security-Policy.
 *
 *   npm run build && node e2e/frecce.mjs [filter]
 */
import { startFakeLichess } from './fake-lichess.mjs';
import { check, clickMove, dragMove, failed, grouping, launch, openPage, pieces, point, problems, settles, SHOTS, sleep, startApp } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4188);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const draw = (page) => page.locator('.stage .cb-draw');
/** What is drawn: "e2e4" an arrow, "e5" a circle, with "*" for the second colour and "~" while it is being dragged. */
const shapes = (page) =>
  draw(page).evaluate((el) =>
    [...el.children].map((g) => `${g.dataset.shape}${g.classList.contains('alt') ? '*' : ''}${g.classList.contains('cb-drawing') ? '~' : ''}`).sort().join(' '),
  );
const drawn = (page, wanted, ms = 3000) => settles(async () => (await shapes(page)) === wanted, ms);

/** Right button down on a square, across the board, up on another. */
async function arrow(page, from, dest, { shift = false, hold = false } = {}) {
  const a = await point(page, from);
  const b = await point(page, dest);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  if (!hold) await page.mouse.up({ button: 'right' });
  if (shift) await page.keyboard.up('Shift');
}
async function circle(page, square, { shift = false } = {}) {
  const at = await point(page, square);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.click(at.x, at.y, { button: 'right' });
  if (shift) await page.keyboard.up('Shift');
}
async function tap(page, square) {
  const at = await point(page, square);
  await page.mouse.click(at.x, at.y);
}
/** The box of a shape, in squares, as the board is seen. */
const boxOf = (page, shape) =>
  draw(page).evaluate((el, shape) => {
    const g = [...el.children].find((g) => g.dataset.shape === shape);
    const box = g?.querySelector('path, .ring')?.getBBox();
    return box ? { x: box.x, y: box.y, w: box.width, h: box.height } : null;
  }, shape);
/** The animations on what is drawn: which properties, how long. */
const fades = (page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.target?.closest?.('.cb-draw'))
      .map((a) => ({ props: [...new Set(a.effect.getKeyframes().flatMap((f) => Object.keys(f)))].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)).join(','), ms: a.effect.getTiming().duration })),
  );

async function demo(where, options = {}) {
  const opened = await openPage(browser, options);
  await opened.page.goto(`${BASE}?demo${where}`);
  await opened.page.locator('.stage .cb').waitFor();
  return opened;
}
const local = (seen) => seen.requests.filter((url) => !url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:'));

await group('Arrows and circles: the gestures', async () => {
  // Esplora: there the board takes a move of mine (at the entrance of Aperture it only shows).
  const { page, seen } = await demo('#/aperture/esplora');
  await page.locator('[data-catalogue="ready"]').first().waitFor({ timeout: 15000 }).catch(() => {});
  await sleep(600);
  check('nothing is drawn before I draw', (await shapes(page)) === '');
  check('what I draw lies above the pieces and never takes a click', await page.evaluate(() => {
    const layer = document.querySelector('.stage .cb-draw');
    const piecesLayer = document.querySelector('.stage .cb-pieces');
    return getComputedStyle(layer).pointerEvents === 'none' && Boolean(piecesLayer.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING) && layer.getAttribute('aria-hidden') === 'true';
  }));

  await arrow(page, 'e2', 'e4', { hold: true });
  check('while I drag with the right button the arrow is there already', await drawn(page, 'e2e4~'), await shapes(page));
  await page.mouse.up({ button: 'right' });
  check('letting go leaves it there', await drawn(page, 'e2e4'), await shapes(page));
  check('an arrow is one outline, filled once', await draw(page).evaluate((el) => {
    const g = el.querySelector('[data-shape=e2e4]');
    const paths = g.querySelectorAll('path');
    const d = paths[0]?.getAttribute('d') ?? '';
    return paths.length === 1 && g.querySelectorAll('line, polygon, marker').length === 0 && (d.match(/M/g) ?? []).length === 1 && d.endsWith('Z');
  }));
  const straight = await boxOf(page, 'e2e4');
  // e2 to e4, seen from White: born 0.40 above the centre of e2 (6.5), its tip on the centre of e4 (4.5).
  check('it is born outside its piece and ends on the centre of the square', Math.abs(straight.y - 4.5) < 0.005 && Math.abs(straight.y + straight.h - 6.1) < 0.005 && Math.abs(straight.w - 0.4) < 0.03 && Math.abs(straight.x + straight.w / 2 - 4.5) < 0.01, JSON.stringify(straight));

  await circle(page, 'e5');
  check('a right click draws a circle on the square', await drawn(page, 'e2e4 e5'), await shapes(page));
  const ring = await boxOf(page, 'e5');
  check('the circle has a radius of 0.44 of a square', Math.abs(ring.w - 0.88) < 0.01 && Math.abs(ring.x + ring.w / 2 - 4.5) < 0.01 && Math.abs(ring.y + ring.h / 2 - 3.5) < 0.01, JSON.stringify(ring));

  await arrow(page, 'g1', 'f3');
  check('a knight\'s arrow', await drawn(page, 'e2e4 e5 g1f3'), await shapes(page));
  const bent = await boxOf(page, 'g1f3');
  // Up two squares from g1, then one to the left: an L, not a slanted line.
  const corner = await draw(page).evaluate((el) => {
    const path = el.querySelector('[data-shape=g1f3] path');
    const svg = el;
    const inside = (x, y) => {
      const p = svg.createSVGPoint();
      p.x = x;
      p.y = y;
      return path.isPointInFill(p);
    };
    // The elbow is at the centre of g3; the middle of the straight line from g1 to f3 must be empty.
    return { elbow: inside(6.5, 5.5), leg: inside(6.5, 6.4), across: inside(6.0, 5.5), straight: inside(6.0, 6.5) };
  });
  check('…bends as an L, long leg first, in one outline', corner.elbow && corner.leg && corner.across && !corner.straight && Math.abs(bent.h - (2 - 0.4 + 0.2)) < 0.03, JSON.stringify({ corner, bent }));

  await arrow(page, 'd8', 'h4', { shift: true });
  check('with Maiusc, the second colour', await drawn(page, 'd8h4* e2e4 e5 g1f3'), await shapes(page));
  const inks = await draw(page).evaluate((el) => {
    const fill = (shape) => getComputedStyle(el.querySelector(`[data-shape=${shape}] .fill stop`)).stopColor;
    const path = (shape) => getComputedStyle(el.querySelector(`[data-shape=${shape}] path`));
    return { ink: fill('e2e4'), cream: fill('d8h4'), inkAlpha: path('e2e4').fillOpacity, creamAlpha: path('d8h4').fillOpacity, lineAlpha: path('e2e4').strokeOpacity, ring: getComputedStyle(el.querySelector('[data-shape=e5] .ring')).stroke };
  });
  check('the inks are the two that were asked for, never a colour of a judgement', inks.ink === 'rgb(21, 23, 26)' && inks.cream === 'rgb(251, 251, 242)' && inks.inkAlpha === '0.58' && inks.creamAlpha === '0.72' && inks.lineAlpha === '0.55' && inks.ring === 'rgb(21, 23, 26)', JSON.stringify(inks));
  await page.screenshot({ path: `${SHOTS}/frecce.png` });

  await arrow(page, 'e2', 'e4');
  check('the same arrow again takes it away', await drawn(page, 'd8h4* e5 g1f3'), await shapes(page));
  await circle(page, 'e5');
  check('the same circle again takes it away', await drawn(page, 'd8h4* g1f3'), await shapes(page));
  await arrow(page, 'g1', 'f3', { shift: true });
  check('the same arrow in the other colour changes its colour', await drawn(page, 'd8h4* g1f3*'), await shapes(page));
  await circle(page, 'a4', { shift: true });
  check('a circle in the second colour', await drawn(page, 'a4* d8h4* g1f3*'), await shapes(page));

  // Off the board: nothing.
  const a = await point(page, 'a1');
  const box = await page.locator('.stage .cb').boundingBox();
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(box.x - 60, a.y, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  check('an arrow let go outside the board is not drawn', await drawn(page, 'a4* d8h4* g1f3*'), await shapes(page));

  await tap(page, 'd5');
  check('a left click on the board wipes everything', await drawn(page, ''), await shapes(page));

  await arrow(page, 'd2', 'd4');
  await circle(page, 'd4');
  await drawn(page, 'd2d4 d4');
  const before = await pieces(page);
  await dragMove(page, 'e2', 'e4');
  check('a move played wipes everything too', (await drawn(page, '')) && (await settles(async () => JSON.stringify(await pieces(page)) !== JSON.stringify(before))), await shapes(page));

  // The right button while a piece is in the hand: it lets it go, and draws nothing.
  const now = await pieces(page);
  const from = await point(page, 'g8');
  const over = await point(page, 'f6');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(over.x, over.y, { steps: 5 });
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await page.mouse.up();
  await sleep(500);
  check('the right button while I drag a piece lets it go: no move, nothing drawn', JSON.stringify(await pieces(page)) === JSON.stringify(now) && (await shapes(page)) === '', await shapes(page));
  check('…and no menu of the browser, no piece left in the hand', (await page.locator('.stage .cb-drag').count()) === 0);

  check('nothing left the browser', local(seen).length === 0, local(seen).slice(0, 3).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Arrows: how they appear, and what they cost', async () => {
  const { page, seen } = await demo('#/aperture');
  await sleep(800);
  // From here on every reading of the layout is counted.
  await page.evaluate(() => {
    window.__reads = 0;
    const count = (proto, name) => {
      const own = Object.getOwnPropertyDescriptor(proto, name);
      if (own?.value) proto[name] = function (...args) { window.__reads++; return own.value.apply(this, args); };
      else if (own?.get) Object.defineProperty(proto, name, { ...own, get() { window.__reads++; return own.get.call(this); } });
    };
    count(Element.prototype, 'getBoundingClientRect');
    count(Element.prototype, 'getClientRects');
    for (const name of ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop']) count(HTMLElement.prototype, name);
    for (const name of ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight']) count(Element.prototype, name);
    const style = window.getComputedStyle;
    window.getComputedStyle = (...args) => (window.__reads++, style(...args));
  });
  const a = await point(page, 'b1');
  const b = await point(page, 'c3');
  const c = await point(page, 'h6');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button: 'right' });
  const atPress = await page.evaluate(() => window.__reads);
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.move(c.x, c.y, { steps: 25 });
  await sleep(120);
  const whileDragging = await page.evaluate(() => window.__reads);
  check('the layout is read once, when the button goes down', atPress === 1, String(atPress));
  check('and never again while I drag', whileDragging === atPress, `${atPress} → ${whileDragging}`);
  check('the arrow follows the hand', await drawn(page, 'b1h6~'), await shapes(page));
  const appear = await fades(page);
  check('it appears with opacity alone, in about 120 ms', appear.every((f) => f.props === 'opacity' && f.ms === 120), JSON.stringify(appear));
  await page.mouse.up({ button: 'right' });
  await sleep(200);
  check('let go, it stays without appearing a second time', (await shapes(page)) === 'b1h6' && (await fades(page)).length === 0, JSON.stringify(await fades(page)));
  check('letting go reads no layout either', (await page.evaluate(() => window.__reads)) === atPress, String(await page.evaluate(() => window.__reads)));

  // A circle fades in; taking a shape away fades it out in 80 ms.
  const e5 = await point(page, 'e5');
  await page.mouse.click(e5.x, e5.y, { button: 'right' });
  const circleIn = await fades(page);
  check('a circle appears the same way', circleIn.length === 1 && circleIn[0].props === 'opacity' && circleIn[0].ms === 120, JSON.stringify(circleIn));
  await sleep(250);
  await page.mouse.click(e5.x, e5.y, { button: 'right' });
  const out = await fades(page);
  check('and goes away with opacity alone, in 80 ms', out.length === 1 && out[0].props === 'opacity' && out[0].ms === 80, JSON.stringify(out));
  check('…leaving nothing behind', await drawn(page, 'b1h6'));

  // Turning the board draws them again where their squares are now.
  await to(page, '#/aspetto');
  await page.getByRole('button', { name: 'Gira la scacchiera' }).waitFor();
  await sleep(900);
  await arrow(page, 'b1', 'h6');
  await drawn(page, 'b1h6');
  const side = await page.locator('.stage .cb').getAttribute('data-side');
  const seenBefore = await boxOf(page, 'b1h6');
  await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
  await settles(async () => (await page.locator('.stage .cb').getAttribute('data-side')) !== side);
  const seenAfter = await boxOf(page, 'b1h6');
  check('turning the board turns what I drew', (await shapes(page)) === 'b1h6' && Math.abs(8 - seenBefore.x - seenBefore.w - seenAfter.x) < 0.02 && Math.abs(8 - seenBefore.y - seenBefore.h - seenAfter.y) < 0.02, JSON.stringify({ seenBefore, seenAfter }));
  check('…at once, without fading in again', (await fades(page)).length === 0);
  await arrow(page, 'h6', 'f5');
  check('and a new arrow is drawn on the squares as they are now', await drawn(page, 'b1h6 h6f5'), await shapes(page));
  await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));

  // With the animations off nothing fades: it is there, or it is not.
  const calm = await demo('#/aperture', { reducedMotion: 'reduce' });
  await sleep(600);
  await arrow(calm.page, 'e2', 'e4', { hold: true });
  const none = await fades(calm.page);
  check('animations off: the arrow is there at once, nothing fades', (await shapes(calm.page)) === 'e2e4~' && none.length === 0, JSON.stringify(none));
  await calm.page.mouse.up({ button: 'right' });
  await circle(calm.page, 'e5');
  await circle(calm.page, 'e5');
  check('animations off: gone at once too', (await shapes(calm.page)) === 'e2e4' && (await fades(calm.page)).length === 0, await shapes(calm.page));
});

await group('Arrows on every board: they read on each of them', async () => {
  // The inks on a board that is nearly black and on one that is nearly white: more opaque, never thicker.
  for (const [name, colours] of Object.entries({ dark: { light: '#3a3d42', dark: '#15171a' }, pale: { light: '#ffffff', dark: '#f4f4ee' }, green: null })) {
    const { context, page } = await openPage(browser);
    await page.goto(`${BASE}?demo#/aspetto`);
    if (colours) {
      await page.evaluate((c) => localStorage.setItem('scacchi:aspetto', JSON.stringify({ ...JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}'), ...c })), colours);
      await page.reload();
    }
    await to(page, '#/aperture');
    await sleep(900);
    await arrow(page, 'c1', 'h6');
    await arrow(page, 'd8', 'h4', { shift: true });
    await circle(page, 'e5');
    await drawn(page, 'c1h6 d8h4* e5');
    const seenAs = await draw(page).evaluate((el) => {
      const of = (shape, what) => getComputedStyle(el.querySelector(`[data-shape=${shape}] ${what}`));
      return {
        fill: Number(of('c1h6', 'path').fillOpacity),
        line: Number(of('c1h6', 'path').strokeOpacity),
        width: of('c1h6', 'path').strokeWidth,
        ring: Number(of('e5', '.ring').strokeOpacity),
        ringWidth: of('e5', '.ring').strokeWidth,
        ringLine: Number(of('e5', '.hair').strokeOpacity),
      };
    });
    const asAsked = seenAs.fill === 0.58 && seenAs.line === 0.55 && seenAs.ring === 0.55 && seenAs.ringLine === 0;
    if (name === 'green') check('on the boards of the app the inks are as asked', asAsked, JSON.stringify(seenAs));
    if (name === 'dark') check('on a board nearly black the dark ring gets more opaque and a thin line', seenAs.ring > 0.55 && seenAs.ringLine > 0, JSON.stringify(seenAs));
    check(`${name} board: never thicker, never opaque`, parseFloat(seenAs.width) === 0.022 && parseFloat(seenAs.ringWidth) === 0.055 && seenAs.fill <= 0.86 && seenAs.ring <= 0.86, JSON.stringify(seenAs));
    await page.screenshot({ path: `${SHOTS}/frecce-${name}.png` });
    await context.close();
  }
});

await group('Arrows in Rivedi and in the study of a line: they stay with their position', async () => {
  const { page, seen } = await demo('#/rivedi/demo0002/9');
  await page.locator('[data-review="demo0002"][data-ready="true"]').waitFor({ timeout: 20000 });
  await sleep(700);
  await arrow(page, 'd2', 'd4');
  await circle(page, 'f7');
  check('Rivedi: I draw on a move of the game', await drawn(page, 'd2d4 f7'), await shapes(page));
  await page.keyboard.press('ArrowRight');
  check('Rivedi: on the next move the board is clean', (await settles(async () => (await page.evaluate(() => location.hash)).endsWith('/10'))) && (await drawn(page, '')), await shapes(page));
  await arrow(page, 'a2', 'a4', { shift: true });
  await drawn(page, 'a2a4*');
  await page.keyboard.press('ArrowLeft');
  check('Rivedi: going back, what I drew there is there again', (await settles(async () => (await page.evaluate(() => location.hash)).endsWith('/9'))) && (await drawn(page, 'd2d4 f7')), await shapes(page));
  check('…without fading in again', (await fades(page)).length === 0);
  await page.keyboard.press('ArrowRight');
  check('Rivedi: and each position keeps its own', await drawn(page, 'a2a4*'), await shapes(page));
  await tap(page, 'h5');
  check('Rivedi: a left click wipes those of this position', await drawn(page, ''));
  await page.keyboard.press('ArrowLeft');
  check('…and only those', await drawn(page, 'd2d4 f7'), await shapes(page));
  await page.keyboard.press('ArrowRight');
  check('…for good', await drawn(page, ''), await shapes(page));
  await page.screenshot({ path: `${SHOTS}/frecce-rivedi.png` });
  // Leaving the game forgets everything.
  await to(page, '#/rivedi');
  await page.locator('[data-review]').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await sleep(900);
  await to(page, '#/rivedi/demo0002/9');
  await page.locator('[data-review="demo0002"][data-ready="true"]').waitFor({ timeout: 20000 });
  await sleep(900);
  check('Rivedi: leaving the game forgets what I drew', (await shapes(page)) === '', await shapes(page));

  // The study of a line.
  await to(page, '#/aperture/studia/bianco/e2e4-e7e5-g1f3-b8c6-f1c4');
  const study = page.locator('[data-phase]').first();
  await settles(async () => (await study.getAttribute('data-phase')) === 'watch', 15000);
  await sleep(900);
  await arrow(page, 'f1', 'c4');
  check('study: I draw on the first move', await drawn(page, 'f1c4'), await shapes(page));
  await page.keyboard.press('ArrowRight');
  check('study: the next position is clean', await drawn(page, ''), await shapes(page));
  await page.keyboard.press('ArrowLeft');
  check('study: back, it is there again', await drawn(page, 'f1c4'), await shapes(page));
  await page.screenshot({ path: `${SHOTS}/frecce-studio.png` });
  await to(page, '#/aperture');
  await sleep(1200);
  check('study: leaving it forgets what I drew', (await shapes(page)) === '', await shapes(page));
  check('nothing left the browser', local(seen).length === 0, local(seen).slice(0, 3).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Arrows in Gioca, Allenati and Osserva', async () => {
  const { page, seen } = await demo('#/gioca');
  await page.locator('.zone .b.main').first().click();
  await settles(() => page.locator('.zone.mine[data-game="demo"]').isVisible(), 8000);
  await sleep(700);
  await arrow(page, 'g1', 'f3');
  await circle(page, 'e4');
  check('in a game I can draw', await drawn(page, 'e4 g1f3'), await shapes(page));
  await page.screenshot({ path: `${SHOTS}/frecce-partita.png` });
  const before = await pieces(page);
  // The demo game is Morphy's, a few moves in: the bishop can go to g5.
  await clickMove(page, 'c1', 'g5');
  check('a move played wipes them', (await drawn(page, '')) && (await settles(async () => JSON.stringify(await pieces(page)) !== JSON.stringify(before))), await shapes(page));
  check('the demo game sends nothing anywhere', local(seen).length === 0, local(seen).slice(0, 3).join(' '));

  // Allenati: one of my mistakes.
  await to(page, '#/gioca');
  await page.getByRole('button', { name: /Abbandona/ }).first().click().catch(() => {});
  await page.getByRole('button', { name: /Abbandona|Sì/ }).first().click().catch(() => {});
  await to(page, '#/allenati/errori');
  const run = page.locator('.zone.right.run');
  await settles(async () => ['think', 'wrong'].includes(await run.getAttribute('data-phase')), 15000);
  await sleep(700);
  const item = await run.getAttribute('data-item');
  await arrow(page, 'a1', 'a3');
  await circle(page, 'h8');
  check('Allenati: I can draw on an exercise', await drawn(page, 'a1a3 h8'), await shapes(page));
  check('…and drawing answers nothing', (await run.getAttribute('data-phase')) === 'think' && (await run.getAttribute('data-item')) === item);
  await page.screenshot({ path: `${SHOTS}/frecce-allenati.png` });
  await tap(page, 'a5');
  await drawn(page, '');

  // Osserva: the large board of a broadcast.
  await to(page, '#/osserva');
  const first = page.locator('a[href^="#/osserva/"]').first();
  await first.waitFor({ timeout: 15000 });
  await first.click();
  await settles(async () => (await page.locator('[data-status="ready"]').count()) > 0, 15000);
  await sleep(1200);
  await arrow(page, 'e7', 'e5', { shift: true });
  check('Osserva: I can draw on the large board', (await shapes(page)).includes('e7e5*'), await shapes(page));
  check('Osserva: the small boards have no drawing layer', (await page.locator('.cb-mini .cb-draw').count()) === 0 && (await page.locator('.cb-draw').count()) === 1);
  // Nor shadows: one picture for each of their pieces, two for those of the large board.
  const pictures = await page.evaluate(() => {
    const drawn = (el) => getComputedStyle(el).backgroundSize.split(', ').slice(0, document.documentElement.dataset.shades ? 2 : 1).filter((size) => size !== '0px 0px').length;
    const count = (selector) => [...new Set([...document.querySelectorAll(selector)].map(drawn))].join();
    return { small: count('.cb-mini .cb-pc'), large: count('.stage .cb-pieces .cb-pc') };
  });
  check('Osserva: the small boards carry no shadows, the large one does', pictures.small === '1' && pictures.large === '2', JSON.stringify(pictures));
  await page.screenshot({ path: `${SHOTS}/frecce-osserva.png` });
  check('nothing left the browser', local(seen).length === 0, local(seen).slice(0, 3).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Arrows at other sizes', async () => {
  for (const [w, h] of [[1920, 1080], [390, 844]]) {
    const { context, page, seen } = await demo('#/aperture', { viewport: { width: w, height: h } });
    await sleep(900);
    await arrow(page, 'e2', 'e4');
    await arrow(page, 'g1', 'f3');
    await arrow(page, 'f8', 'b4', { shift: true });
    await circle(page, 'd5');
    check(`${w}×${h}: arrows and circles are drawn`, await drawn(page, 'd5 e2e4 f8b4* g1f3'), await shapes(page));
    const fits = await page.evaluate(() => {
      const layer = document.querySelector('.stage .cb-draw').getBoundingClientRect();
      const board = document.querySelector('.stage .cb').getBoundingClientRect();
      return Math.abs(layer.width - board.width) < 1 && Math.abs(layer.left - board.left) < 1 && Math.abs(layer.top - board.top) < 1;
    });
    check(`${w}×${h}: the drawing is as large as the board`, fits);
    await page.screenshot({ path: `${SHOTS}/frecce-${w}x${h}.png` });
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await context.close();
  }
});

await browser.close();
await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
