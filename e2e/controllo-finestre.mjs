/**
 * Le finestre vere: ogni schermata e ogni stato, alle misure che una finestra ha davvero
 * (schermo intero, e la stessa misura con le barre del browser), fotografati e misurati.
 * Segnala i testi coperti, tagliati, accorciati con i puntini o attaccati al bordo.
 * **Fallisce se c'è anche una sola segnalazione.**
 *
 *   npm run build && node e2e/controllo-finestre.mjs [larghezza x altezza …] [2/4] [parte del nome di una schermata]
 *
 * Non sostituisce l'occhio: le fotografie in e2e/shots/finestre vanno guardate.
 *
 * Due giri. Nel primo ogni schermata della demo si apre da capo a ogni misura. Nel secondo uno
 * stato che costa prepararlo (una ricerca, una proposta di patta, una promozione, una pausa dopo
 * un 429…) si prepara una volta e la finestra cambia misura sotto di lui: è anche la prova che
 * ridimensionare una finestra non rompe niente.
 */
import { mkdirSync } from 'node:fs';
import { clickMove, launch, login, openPage, pickClock, settles, sleep, startApp } from './harness.mjs';
import { startFakeLichess } from './fake-lichess.mjs';

const OUT = 'e2e/shots/finestre';
mkdirSync(OUT, { recursive: true });
const ARGS = process.argv.slice(2);
const ASKED = ARGS.filter((arg) => /^\d+x\d+$/.test(arg));
/** «2/4»: la seconda di quattro parti delle misure. Così la CI le fotografa in quattro lavori insieme. */
const PART = ARGS.find((arg) => /^\d+\/\d+$/.test(arg))?.split('/').map(Number);
/** Solo le schermate il cui nome contiene questo testo. */
const ONLY = ARGS.find((arg) => !/^\d+x\d+$/.test(arg) && !/^\d+\/\d+$/.test(arg)) ?? '';
/**
 * Il monitor per cui l'app è fatta; poi ogni portatile 16:9, intero e con le barre del browser;
 * poi lo zoom del browser, che per una pagina è una finestra più piccola o più grande:
 * 1920×945 al 125% (1536×756), al 110% (1745×859) e al 90% (2133×1050), 1366×650 al 110% (1242×591).
 */
const EVERY = ASKED.length
  ? ASKED.map((arg) => arg.split('x').map(Number))
  : [
      [2560, 1080], [3440, 1440],
      [1920, 1080], [1920, 945], [1680, 915], [1536, 864], [1536, 730], [1440, 780], [1366, 768], [1366, 650], [1280, 720], [1280, 585],
      [2133, 1050], [1745, 859], [1536, 756], [1242, 591],
    ];
/** Una parte prende una misura ogni tante: le grandi e le piccole finiscono in parti diverse. */
const SIZES = PART ? EVERY.filter((_, i) => i % PART[1] === PART[0] - 1) : EVERY;

const ITALIAN = '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4';
const DEMO = [
  ['gioca', '#/gioca'],
  ['rivedi', '#/rivedi'],
  ['riepilogo', '#/rivedi/demo0002'],
  ['mossa', '#/rivedi/demo0002/53'],
  ['allenati', '#/allenati'],
  ['sessione', '#/allenati/sessione'],
  ['errori', '#/allenati/errori'],
  ['puzzle', '#/allenati/puzzle'],
  ['finale', '#/allenati/finali/lucena'],
  ['tempo', '#/allenati/tempo'],
  ['aperture', '#/aperture'],
  ['esplora', '#/aperture/esplora'],
  ['esplora-mie', '#/aperture/esplora/mie'],
  ['impara', ITALIAN],
  ['impara-idea', `${ITALIAN}/idea`],
  ['impara-mosse', `${ITALIAN}/mosse`],
  ['impara-risposte', `${ITALIAN}/risposte`],
  ['impara-errore', `${ITALIAN}/errore`],
  ['impara-prova', `${ITALIAN}/prova`],
  ['scheda', '#/aperture/scheda/e2e4-c7c5'],
  ['posizione', '#/aperture/bianco/e2e4-e7e5-g1f3'],
  ['studia', '#/aperture/studia/bianco/e2e4-e7e5-g1f3-b8c6-f1c4'],
  ['ripasso', '#/aperture/ripasso'],
  ['osserva', '#/osserva'],
  ['aspetto', '#/aspetto'],
  ['crediti', '#/crediti'],
];
const wanted = (name) => name.includes(ONLY);

/** Il segno che lo sguardo lascia quando ha trovato due schermate insieme. */
const BETWEEN = '(tra due schermate)';
const look = (page) =>
  page.evaluate((BETWEEN) => {
    const W = innerWidth;
    const H = innerHeight;
    const found = new Set();
    const items = [];
    // Una finestra aperta sopra tutto: si guarda solo lei, ciò che le sta sotto non si legge e non si tocca.
    const modal = document.querySelector('dialog:modal');
    // La scacchiera grande, se non c'è una finestra aperta sopra; sul telefono le zone stanno una sotto l'altra.
    const board = modal ? null : document.querySelector('.stage .cb')?.getBoundingClientRect();
    const stacked = document.documentElement.classList.contains('narrow-layout');
    const walker = document.createTreeWalker(modal ?? document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      const text = node.textContent.trim().replace(/\s+/g, ' ');
      if (!text || !el?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      if (el.closest('.cb, .sr-only, .skip, .light, .clock, [aria-hidden="true"]')) continue;
      // La notazione è italiana ovunque (C A T D R): N, B, Q e K davanti a una casa sono una mossa scritta in inglese.
      // La R non si può guardare: è il Re in italiano e la torre in inglese.
      const english = /(?<![A-Za-zÀ-ÿ0-9])(?:[NBQK][a-h]?[1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[18]=[NBRQ])(?![A-Za-z])/.exec(text);
      if (english && !el.closest('[data-name]')) found.add(`notazione inglese: «${english[0]}» in «${text.slice(0, 36)}»`);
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
      const zone = el.closest('.zone')?.getBoundingClientRect();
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
        // Un nome scelto da un altro (un giocatore, chi ha fatto l'accesso) può essere più lungo di ogni posto:
        // quello, e solo quello, si accorcia, e si legge intero nel suo `title` (`data-name`).
        const theirs = el.closest('[data-name]')?.title;
        if (getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && !theirs) say('accorciato con i puntini');
        if (r.right <= W && W - r.right < 10) say('attaccato al bordo destro');
        // Fuori dalla sua zona senza che niente lo tagli: finisce sotto la scacchiera, o sopra la zona accanto.
        if (zone && !stacked && (box.r > zone.right + 1 || box.l < zone.left - 1)) say('fuori dalla sua zona');
        if (board && !stacked && Math.min(box.r, seen.r, board.right) - Math.max(box.l, seen.l, board.left) > 1 && Math.min(box.b, seen.b, board.bottom) - Math.max(box.t, seen.t, board.top) > 1) say('sotto la scacchiera');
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
    // Un riquadro che scorre in altezza non deve scorrere anche di lato: basta un margine negativo che sporge, e sotto
    // compare una barra. Le prove partono con le barre nascoste, quindi si guardano le misure. Chi deve scorrere di lato lo dice (`data-sideways`).
    for (const el of (modal ?? document.body).querySelectorAll('*')) {
      if (el.scrollWidth <= el.clientWidth + 1 || el.closest('.cb, [data-sideways]')) continue;
      const { overflowX } = getComputedStyle(el);
      if (!/auto|scroll/.test(overflowX) || !el.checkVisibility()) continue;
      found.add(`scorre di lato (${el.scrollWidth - el.clientWidth} px): ${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).filter((c) => !c.startsWith('svelte-')).join('.') : ''}`);
    }
    // Due schermate insieme nel momento stesso dello sguardo: ciò che si è visto non vale (vedi `shoot`).
    if (['left', 'right'].some((side) => document.querySelectorAll(`.zone.${side}`).length > 1)) found.add(BETWEEN);
    return [...found];
  }, BETWEEN);


/**
 * La schermata è ferma: nessuna animazione che finisce e lo stesso testo per due sguardi di fila.
 * Un'attesa fissa sarebbe o troppo breve su una macchina occupata o troppo lunga per centinaia di schermate.
 */
async function calm(page, most = 4000) {
  const state = () =>
    page.evaluate(() => {
      const moving = document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)).length;
      // Una zona che esce resta nel documento finché quella che entra non l'ha sostituita: due insieme non è una schermata ferma.
      const leaving = ['left', 'right'].filter((side) => document.querySelectorAll(`.zone.${side}`).length > 1).length;
      // In Rivedi la partita che torna indietro da sola e la scena al centro hanno pause tra una mossa e l'altra: finché durano, la schermata non è ferma.
      const acting = document.querySelectorAll('[data-rewind]:not([data-rewind="no"]), [data-centre]:not([data-centre="quiet"])').length;
      return `${moving + leaving + acting}:${document.body.innerText.length}:${document.querySelectorAll('*').length}:${acting}`;
    });
  const until = Date.now() + most;
  let last = '';
  await sleep(350);
  // Una scena di Rivedi dura fino a otto secondi: la si lascia finire.
  while (Date.now() < until || (last.endsWith(':1') && Date.now() < until + 9000)) {
    const now = await state();
    if (now === last && now.startsWith('0:')) return;
    last = now;
    await sleep(220);
  }
}

const fake = await startFakeLichess();
const app = await startApp(4990);
const browser = await launch(fake);
let count = 0;
let shots = 0;
/** Due schermate insieme: quella che esce c'è ancora mentre quella che entra compare. */
const between = (page) => page.evaluate(() => ['left', 'right'].some((side) => document.querySelectorAll(`.zone.${side}`).length > 1));
const shoot = async (page, name) => {
  const size = `${page.viewportSize().width}x${page.viewportSize().height}`;
  /*
   * Una schermata può cambiare sotto la fotografia: il catalogo arriva, e la zona che c'era lascia
   * il posto alla successiva proprio tra l'ultima occhiata di `calm` e lo scatto. La fotografia e lo
   * sguardo valgono solo se in quel momento non c'erano due schermate insieme; altrimenti si rifanno.
   */
  let seen = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.screenshot({ path: `${OUT}/${name}-${size}.png` });
    seen = await look(page);
    // Lo sguardo stesso dice se in quell'istante c'erano due schermate: chiederlo dopo arriva tardi,
    // quando quella che usciva è già stata tolta e ciò che si è visto (due titoli uno sull'altro) resterebbe.
    const moving = seen.includes(BETWEEN) || (await between(page));
    seen = seen.filter((one) => one !== BETWEEN);
    if (!moving) break;
    await calm(page, 3000);
  }
  shots++;
  count += seen.length;
  if (seen.length) console.log(`${size}  ${name}\n   ${seen.slice(0, 12).join('\n   ')}`);
};

/* ---------- Primo giro: la demo, da capo a ogni misura ---------- */

for (const [width, height] of SIZES) {
  const size = `${width}x${height}`;
  const { page } = await openPage(browser, { viewport: { width, height } });
  for (const [name, hash] of DEMO) {
    if (!wanted(name)) continue;
    await page.goto(`${app.base}?demo&f=${size}${name}${hash}`);
    await calm(page, name === 'studia' || name === 'mossa' || name === 'riepilogo' ? 6000 : 4000);
    await shoot(page, name);
  }
  // Gioca in ogni stato della scelta dei tempi: un Blitz (l'avversario casuale è spento e dice perché),
  // un tempo mio con i campi aperti, un Bullet (l'azione è spenta) e quattro preferiti.
  if (wanted('gioca-')) {
    await page.goto(`${app.base}?demo&f=${size}tempi#/gioca`);
    await calm(page);
    for (const [name, clock] of [['gioca-blitz', '3+2'], ['gioca-mio', '20+10'], ['gioca-bullet', '1+0']]) {
      await pickClock(page, clock);
      await calm(page, 1500);
      await shoot(page, name);
    }
    await page.evaluate(() => localStorage.setItem('scacchi:preferiti', JSON.stringify({ '(demo)': ['10+0', '15+10', '3+2', '30+20'] })));
    await page.goto(`${app.base}?demo&f=${size}preferiti#/gioca`);
    await calm(page);
    await shoot(page, 'gioca-preferiti');
  }
  await page.context().close();
}

/* ---------- Secondo giro: uno stato preparato una volta, a ogni misura ---------- */

const FIRST = { width: 1920, height: 1080 };
/** Ogni misura sotto la stessa schermata. `again` rimette lo stato, se cambiare misura lo toglie. */
async function sweep(page, name, again) {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await again?.();
    await calm(page, 2500);
    await shoot(page, name);
  }
}
/** Un nome lungo quanto Lichess permette, e largo. */
const LONG = 'MWMWMWMWMWMWMWMWMWMW';
const scenes = [];
const scene = (name, run) => wanted(name) && scenes.push([name, run]);

/** Chi apre il sito per la prima volta: nessun accesso, nessun `?demo`. */
scene('prima-visita', async () => {
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await page.goto(`${app.base}#/gioca`);
  await sweep(page, 'prima-visita');
  await context.close();
});

/** Le finestre sopra tutto: Cerca con qualcosa di scritto, Scorciatoie, «Come si decide?». */
scene('finestre', async () => {
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await page.goto(`${app.base}?demo#/gioca`);
  await calm(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('sic');
  await sweep(page, 'finestre-cerca');
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await sweep(page, 'finestre-scorciatoie');
  await page.keyboard.press('Escape');
  await page.goto(`${app.base}?demo#/rivedi/demo0002/53`);
  await calm(page, 6000);
  await page.getByRole('button', { name: 'Come si decide?' }).first().click();
  await sweep(page, 'finestre-come-si-decide');
  await context.close();
});

/** Rivedi oltre la mossa: l'errore dopo la risposta di Stockfish, «Trova la mossa», «Rivedi il perché» e «Prova qui». */
scene('rivedi-', async () => {
  for (const [name, button] of [['rivedi-punito', null], ['rivedi-trova', 'Trova la mossa'], ['rivedi-perche', 'Rivedi il perché'], ['rivedi-prova', 'Prova qui']]) {
    const { page, context } = await openPage(browser, { viewport: FIRST });
    await page.goto(`${app.base}?demo#/rivedi/demo0002/53`);
    await calm(page, 6000);
    // Dopo la risposta di Stockfish: sotto la frase ci sono le mosse che puniscono.
    if (!button && !(await settles(async () => (await page.locator('.zone.left.review .punish button').count()) > 0, 60_000))) {
      count++;
      console.log(`${name}\n   non si apre: le mosse che puniscono non sono arrivate`);
    }
    if (button) await page.getByRole('button', { name: button }).first().click();
    await sweep(page, name);
    await context.close();
  }
});

/** Rivedi accanto a una mossa che non è un errore: le linee di una Geniale (con il conto dei pezzi) e il seguito di una mossa buona. */
scene('accanto', async () => {
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await page.goto(`${app.base}?demo#/rivedi/demo0002`);
  await settles(async () => (await page.locator('.phases[data-settled="true"]').count()) === 1, 240_000);
  await page.evaluate(() => (location.hash = '#/rivedi/demo0002/49'));
  const there = await settles(async () => (await page.locator('.zone.right.review [data-note]').count()) === 1, 40_000);
  if (!there) {
    count++;
    console.log('accanto-geniale\n   non si apre: le linee accanto alla mossa Geniale non sono arrivate');
  }
  await sweep(page, 'accanto-geniale');
  await page.evaluate(() => (location.hash = '#/rivedi/demo0002/12'));
  await settles(async () => (await page.locator('.zone.right.review [data-line]').count()) === 1, 40_000);
  await sweep(page, 'accanto-buona');
  await context.close();
});

/** La scacchiera libera: una partita incollata, con le tre righe di Stockfish. */
scene('analisi', async () => {
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await page.goto(`${app.base}?demo#/analisi`);
  await page.locator('#free-paste').fill('1. e4 e5 2. Cf3 Cc6 3. Ac4 Ac5 4. c3 Cf6 5. d4 exd4 6. cxd4 Ab4+ 7. Cc3 Cxe4 8. O-O Axc3 9. d5 Af6 10. Te1 Ce7 11. Txe4 d6 12. Ag5 Axg5 13. Cxg5 h6 14. De2 hxg5 15. Te1 Ae6 16. dxe6 f6 17. Te3 c6 18. Th3 Txh3 19. gxh3 g6');
  await page.getByRole('button', { name: 'Apri' }).click();
  const there = await settles(async () => (await page.locator('[data-engine]').getAttribute('data-engine').catch(() => '')) === 'done', 60_000);
  if (!there) {
    count++;
    console.log('analisi\n   non si apre: Stockfish non ha finito di guardare la posizione');
  }
  await sweep(page, 'analisi');
  await context.close();
});

/** Il profilo di un giocatore, sopra tutto: un avversario nella demo, e il mio con l'uscita da Lichess. */
scene('profilo', async () => {
  const demo = await openPage(browser, { viewport: FIRST });
  await demo.page.goto(`${app.base}?demo#/rivedi/demo0002`);
  await calm(demo.page, 6000);
  await demo.page.locator('.zone.left.review button.who').first().click();
  await settles(async () => (await demo.page.locator('dialog.profile [data-state="ready"]').count()) === 1 && !/Arriva il resto/.test(await demo.page.locator('dialog.profile').innerText()), 10_000);
  await sweep(demo.page, 'profilo');
  await demo.context.close();
  fake.reset();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  await page.locator('nav .account').click();
  await settles(async () => (await page.locator('dialog.profile [data-state="ready"]').count()) === 1 && !/Arriva il resto/.test(await page.locator('dialog.profile').innerText()), 10_000);
  await sweep(page, 'profilo-mio');
  await context.close();
});

/** Un esercizio a cui ho risposto con la mossa della partita, e un puzzle mostrato. */
scene('allenati-', async () => {
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await page.goto(`${app.base}?demo#/allenati/errori`);
  await calm(page);
  const show = page.getByRole('button', { name: 'Mostrami la mossa' });
  if (await show.count()) await show.first().click();
  await sweep(page, 'allenati-mostrata');
  await context.close();
});

/** Il turno di una trasmissione, con la parete delle partite. */
scene('osserva-turno', async () => {
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await page.goto(`${app.base}?demo#/osserva`);
  await calm(page);
  await page.locator('.zone a[href*="#/osserva/"]').first().click();
  await sweep(page, 'osserva-turno');
  await context.close();
});

/** Un account vero che cerca un avversario. */
scene('ricerca', async () => {
  fake.reset();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  await page.locator('.go .b.main').click();
  await settles(() => fake.seeks.size === 1, 5000);
  await sweep(page, 'ricerca');
  await context.close();
});

/** Una partita vera: com'è, con un pedone di vantaggio, con la proposta di patta, con la chat aperta, e la sua fine. */
scene('partita', async () => {
  fake.reset();
  const ahead = await openPage(browser, { viewport: FIRST });
  await login(ahead.page, fake, app.base);
  fake.startGame({ color: 'white', source: 'lobby', moves: ['e2e4', 'd7d5', 'e4d5', 'g8f6', 'd2d4', 'f6d5', 'c2c4', 'd5b6', 'c4c5', 'b6d5', 'f1c4', 'e7e6', 'c4d5', 'e6d5', 'd1e2', 'd8e7', 'e2e7', 'f8e7', 'c1g5', 'e7g5'] });
  await calm(ahead.page);
  await sweep(ahead.page, 'partita-materiale');
  await ahead.context.close();
  fake.reset();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  const game = fake.startGame({ color: 'white', source: 'lobby', moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'] });
  await calm(page);
  await sweep(page, 'partita');
  fake.opponent(game.id).offerDraw();
  await sweep(page, 'partita-patta');
  await page.getByRole('button', { name: /Chat/ }).click();
  await sweep(page, 'partita-chat');
  await page.getByRole('button', { name: 'Rifiuta' }).click();
  // Tutto insieme: l'avversario se n'è andato e chiede anche di riprendere la mossa, con la chat aperta.
  fake.opponent(game.id).proposeTakeback();
  fake.opponent(game.id).gone(1);
  await settles(async () => (await page.getByRole('button', { name: 'Reclama la vittoria' }).count()) === 1, 6000);
  await sweep(page, 'partita-piena');
  // Ogni pulsante della partita si raggiunge, a ogni misura: in una finestra bassa quel blocco scorre.
  for (const [w, h] of [[1280, 585], [1366, 650], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h });
    await calm(page, 2500);
    for (const name of [/Abbandona/, /Chat/, /Patta/]) {
      const button = page.getByRole('button', { name }).last();
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      if (!box || box.y < 0 || box.y + box.height > h + 0.5) {
        count++;
        console.log(`${w}x${h}  partita-piena\n   non si raggiunge: ${name}`);
      }
    }
  }
  await page.setViewportSize(FIRST);
  await page.getByRole('group', { name: 'Richiesta di riprendere la mossa' }).getByRole('button', { name: 'Rifiuta' }).click();
  await clickMove(page, 'h5', 'f7');
  await settles(() => fake.games.get(game.id)?.status !== 'started', 5000);
  await sleep(6000);
  await sweep(page, 'partita-fine');
  await context.close();
});

/** Una promozione da scegliere e una mossa prenotata: stanno sulla scacchiera, si guardano nelle fotografie. */
scene('scacchiera-', async () => {
  fake.reset();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  fake.startGame({ color: 'white', source: 'lobby', moves: ['e2e4', 'd7d5', 'e4d5', 'c7c6', 'd5c6', 'g8f6', 'c6b7', 'b8d7'] });
  await calm(page);
  await sweep(page, 'scacchiera-promozione', async () => {
    if (await page.locator('.cb-promo').count()) return;
    await clickMove(page, 'b7', 'a8');
    await settles(async () => (await page.locator('.cb-promo').count()) > 0, 3000);
  });
  await context.close();
  fake.reset();
  const next = await openPage(browser, { viewport: FIRST });
  await login(next.page, fake, app.base);
  fake.startGame({ color: 'white', source: 'lobby', moves: ['e2e4'] });
  await calm(next.page);
  await clickMove(next.page, 'g1', 'f3');
  await sweep(next.page, 'scacchiera-prenotata');
  await next.context.close();
});

/** Due nomi di venti caratteri larghi, in partita e alla fine. */
scene('nomi', async () => {
  fake.reset();
  const before = fake.account.username;
  fake.account.username = LONG;
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  const game = fake.startGame({ color: 'white', source: 'lobby', opponent: { id: 'lungo', name: LONG.split('').reverse().join(''), rating: 2540 }, moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'] });
  await sweep(page, 'nomi-partita');
  await clickMove(page, 'h5', 'f7');
  await settles(() => fake.games.get(game.id)?.status !== 'started', 5000);
  await sleep(6000);
  await sweep(page, 'nomi-fine');
  await page.goto(`${app.base}#/rivedi`);
  await sweep(page, 'nomi-rivedi');
  await page.goto(`${app.base}#/rivedi/${game.id}`);
  await calm(page, 6000);
  await sweep(page, 'nomi-riepilogo');
  await context.close();
  fake.account.username = before;
});

/** Un account appena creato: nessuna partita, nessun esercizio, nessuna apertura. */
scene('vuoto', async () => {
  fake.reset();
  fake.useSample({ games: 0 });
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  for (const [name, hash] of [['vuoto-gioca', '#/gioca'], ['vuoto-rivedi', '#/rivedi'], ['vuoto-allenati', '#/allenati'], ['vuoto-errori', '#/allenati/errori'], ['vuoto-tempo', '#/allenati/tempo'], ['vuoto-aperture', '#/aperture'], ['vuoto-esplora-mie', '#/aperture/esplora/mie'], ['vuoto-ripasso', '#/aperture/ripasso']]) {
    await page.goto(`${app.base}${hash}`);
    await calm(page, 5000);
    await sweep(page, name);
  }
  await context.close();
});

/** Un accesso di prima, che vale solo per giocare: le altre sezioni chiedono il permesso. */
scene('permesso', async () => {
  fake.reset();
  const token = fake.issueToken();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await context.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    ['scacchi:lichess', JSON.stringify({ token, me: { id: 'tester', username: 'Tester', ratings: { rapid: { rating: 1512, provisional: false } } } })],
  );
  for (const [name, hash] of [['permesso-rivedi', '#/rivedi'], ['permesso-allenati', '#/allenati'], ['permesso-aperture', '#/aperture']]) {
    await page.goto(`${app.base}${hash}`);
    await calm(page, 5000);
    await sweep(page, name);
  }
  await context.close();
});

/** Lichess dice 429: per un minuto ogni sezione dice che aspetta, e quanto. */
scene('pausa', async () => {
  fake.reset();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  await calm(page, 6000);
  fake.once(/GET \/api\/broadcast/, { status: 429, body: '{"error":"Too many requests"}' });
  await page.goto(`${app.base}#/osserva`);
  await calm(page, 5000);
  await sweep(page, 'pausa-osserva');
  for (const [name, hash] of [['pausa-posizione', '#/aperture/bianco/e2e4-e7e5-g1f3'], ['pausa-puzzle', '#/allenati/puzzle'], ['pausa-finale', '#/allenati/finali/lucena']]) {
    await page.goto(`${app.base}${hash}`);
    await calm(page, 4000);
    await sweep(page, name);
  }
  await context.close();
});

/** La rete cade: con un account lo stato della partita è sconosciuto e le sezioni lo dicono. */
scene('senza-rete', async () => {
  fake.reset();
  const { page, context } = await openPage(browser, { viewport: FIRST });
  await login(page, fake, app.base);
  await calm(page, 6000);
  await context.setOffline(true);
  for (const s of fake.open('event')) s.end();
  await sleep(1500);
  for (const [name, hash] of [['senza-rete-gioca', '#/gioca'], ['senza-rete-rivedi', '#/rivedi'], ['senza-rete-osserva', '#/osserva']]) {
    await page.evaluate((to) => (location.hash = to), hash);
    await calm(page, 4000);
    await sweep(page, name);
  }
  await context.close();
});

for (const [name, run] of scenes) {
  try {
    await run();
  } catch (error) {
    // Una schermata che non si è potuta aprire è una segnalazione: non la si salta in silenzio.
    count++;
    console.log(`${name}\n   non si è aperta: ${String(error).split('\n')[0]}`);
  }
}

console.log(`\n${count} segnalazioni in ${shots} fotografie, ${SIZES.length} misure.`);
await browser.close();
await app.close?.();
await fake.close();
process.exit(count === 0 ? 0 : 1);
