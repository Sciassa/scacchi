/**
 * Fotografa ogni schermata alle misure vere di una finestra 16:9 e segnala i
 * testi coperti, tagliati o attaccati al bordo. Da adattare e mettere in e2e/.
 *
 *   npm run build && node e2e/controllo-finestre.mjs [larghezza x altezza]
 *
 * Non sostituisce l'occhio: le fotografie in e2e/shots/finestre vanno guardate.
 */
import { mkdirSync } from 'node:fs';
import { clickMove, launch, login, openPage, pickClock, sleep, startApp } from './harness.mjs';
import { startFakeLichess } from './fake-lichess.mjs';

const OUT = 'e2e/shots/finestre';
mkdirSync(OUT, { recursive: true });
/** Schermo intero, e la stessa misura con le barre del browser. */
const SIZES = process.argv[2]
  ? [process.argv[2].split('x').map(Number)]
  : [[1920, 1080], [1920, 945], [1680, 915], [1536, 864], [1536, 730], [1440, 780], [1366, 768], [1366, 650], [1280, 720], [1280, 585]];

const DEMO = [
  ['gioca', '#/gioca'],
  ['rivedi', '#/rivedi'],
  ['riepilogo', '#/rivedi/demo0002'],
  ['mossa', '#/rivedi/demo0002/53'],
  ['allenati', '#/allenati'],
  ['tempo', '#/allenati/tempo'],
  ['aperture', '#/aperture'],
  ['esplora', '#/aperture/esplora'],
  ['esplora-mie', '#/aperture/esplora/mie'],
  ['impara', '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4'],
  ['impara-idea', '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/idea'],
  ['impara-mosse', '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/mosse'],
  ['impara-risposte', '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/risposte'],
  ['impara-errore', '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/errore'],
  ['impara-prova', '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/prova'],
  ['scheda', '#/aperture/scheda/e2e4-c7c5'],
  ['posizione', '#/aperture/bianco/e2e4-e7e5-g1f3'],
  ['studia', '#/aperture/studia/bianco/e2e4-e7e5-g1f3-b8c6-f1c4'],
  ['osserva', '#/osserva'],
  ['aspetto', '#/aspetto'],
  ['crediti', '#/crediti'],
];

const look = (page) =>
  page.evaluate(() => {
    const W = innerWidth;
    const H = innerHeight;
    const found = new Set();
    const items = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      const text = node.textContent.trim().replace(/\s+/g, ' ');
      if (!text || !el?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      if (el.closest('.cb, .sr-only, .skip, .light, .clock, [aria-hidden="true"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // Quanto si vede: tagliato da ogni antenato che taglia.
      const seen = { l: 0, t: 0, r: W, b: H };
      let scroller = null;
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(p);
        if (!/auto|scroll|hidden|clip/.test(overflowX + overflowY)) continue;
        const q = p.getBoundingClientRect();
        Object.assign(seen, { l: Math.max(seen.l, q.left), t: Math.max(seen.t, q.top), r: Math.min(seen.r, q.right), b: Math.min(seen.b, q.bottom) });
        if (/auto|scroll/.test(overflowY)) scroller ??= p;
      }
      for (const r of range.getClientRects()) {
        if (r.width < 2) continue;
        // Una riga è più alta delle sue lettere: si guarda solo la parte con le lettere.
        const pad = r.height * 0.24;
        const box = { l: r.left, r: r.right, t: r.top + pad, b: r.bottom - pad };
        const say = (what) => found.add(`${what}: «${text.slice(0, 36)}»`);
        const reachable = scroller && (r.top - scroller.getBoundingClientRect().top + scroller.scrollTop >= -1);
        if (box.t < seen.t - 1 && !(reachable && scroller.scrollTop > 0)) say('tagliato sopra');
        if (box.b > seen.b + 1 && !scroller) say('tagliato sotto');
        if (box.r > seen.r + 1 && getComputedStyle(el).textOverflow !== 'ellipsis') say('tagliato a destra');
        if (getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) say('accorciato con i puntini');
        if (r.right <= W && W - r.right < 10) say('attaccato al bordo destro');
        const v = { l: Math.max(box.l, seen.l), r: Math.min(box.r, seen.r), t: Math.max(box.t, seen.t), b: Math.min(box.b, seen.b) };
        if (v.r - v.l > 2 && v.b - v.t > 2) items.push({ el, text, ...v });
      }
    }
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const [a, b] = [items[i], items[j]];
        if (a.el === b.el || a.text === b.text) continue;
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) found.add(`si coprono: «${a.text.slice(0, 26)}» e «${b.text.slice(0, 26)}»`);
      }
    return [...found];
  });

const fake = await startFakeLichess();
const app = await startApp(4990);
const browser = await launch(fake);
let count = 0;
for (const [width, height] of SIZES) {
  const size = `${width}x${height}`;
  const shoot = async (page, name) => {
    await page.screenshot({ path: `${OUT}/${name}-${size}.png` });
    const seen = await look(page);
    count += seen.length;
    if (seen.length) console.log(`${size}  ${name}\n   ${seen.slice(0, 12).join('\n   ')}`);
  };
  const { page } = await openPage(browser, { viewport: { width, height } });
  for (const [name, hash] of DEMO) {
    await page.goto(`${app.base}?demo&f=${size}${name}${hash}`);
    await sleep(name === 'studia' ? 5000 : 2500);
    await shoot(page, name);
  }
  // Gioca in ogni stato della scelta dei tempi: un Blitz (l'avversario casuale è spento e dice perché),
  // un tempo mio con i campi aperti, un Bullet (l'azione è spenta) e quattro preferiti.
  await page.goto(`${app.base}?demo&f=${size}tempi#/gioca`);
  await sleep(1500);
  await pickClock(page, '3+2');
  await sleep(400);
  await shoot(page, 'gioca-blitz');
  await pickClock(page, '20+10');
  await sleep(400);
  await shoot(page, 'gioca-mio');
  await pickClock(page, '1+0');
  await sleep(400);
  await shoot(page, 'gioca-bullet');
  await page.evaluate(() => localStorage.setItem('scacchi:preferiti', JSON.stringify({ '(demo)': ['10+0', '15+10', '3+2', '30+20'] })));
  await page.goto(`${app.base}?demo&f=${size}preferiti#/gioca`);
  await sleep(1500);
  await shoot(page, 'gioca-preferiti');
  await page.context().close();
  // Una partita vera con un pedone di vantaggio, poi un'altra e la sua fine con il matto.
  fake.reset();
  const ahead = await openPage(browser, { viewport: { width, height } });
  await login(ahead.page, fake, app.base);
  fake.startGame({ color: 'white', source: 'lobby', moves: ['e2e4', 'd7d5', 'e4d5', 'g8f6', 'd2d4', 'f6d5', 'c2c4', 'd5b6', 'c4c5', 'b6d5', 'f1c4', 'e7e6', 'c4d5', 'e6d5', 'd1e2', 'd8e7', 'e2e7', 'f8e7', 'c1g5', 'e7g5'] });
  await sleep(2500);
  await shoot(ahead.page, 'partita-materiale');
  await ahead.page.context().close();
  fake.reset();
  const live = await openPage(browser, { viewport: { width, height } });
  await login(live.page, fake, app.base);
  fake.startGame({ color: 'white', source: 'lobby', moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'] });
  await sleep(2500);
  await shoot(live.page, 'partita');
  await clickMove(live.page, 'h5', 'f7');
  await sleep(8000);
  await shoot(live.page, 'fine');
  await live.page.context().close();
}
console.log(`\n${count} segnalazioni in ${SIZES.length} misure.`);
await browser.close();
process.exit(0);
