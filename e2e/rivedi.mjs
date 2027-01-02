/**
 * Rivedi against the fake Lichess: the list of games and its import, a game
 * with the analysis of Lichess, without it, and with one that arrives later.
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/rivedi.mjs [filter]
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { makeSquare, parseUci } from 'chessops/util';

import { startFakeLichess } from './fake-lichess.mjs';
import { loadItalian } from './sample.mjs';
import { animatedProps, check, clickMove, failed, gradeAt, grouping, launch, leadOn, login, measureCovered, measureLayout, openPage, pointsLostAt, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp } from './harness.mjs';

const { italianOf } = await loadItalian();

const fake = await startFakeLichess();
const app = await startApp(4181);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const ITALIAN = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };
const italian = (san) => san.replace(/[NBRQK]/g, (letter) => ITALIAN[letter]);
const exports_ = () => fake.calls(/GET \/api\/games\/user\//);
/** The times one game was asked for by itself: `POST /api/games/export/_ids`, with its id in the body. */
const single = (id) => fake.log.filter((entry) => entry.method === 'POST' && entry.path === '/api/games/export/_ids' && entry.body === id);
const rows = (page) => page.locator('.games .row');
const status = (page) => page.locator('.games .status').innerText();
const review = (page, id) => page.locator(`[data-review="${id}"][data-ready="true"]`);
const plyOf = (page) => page.locator('.zone.left.review').getAttribute('data-ply').then(Number);
const words = (page) => page.locator('.zone.left.review .words').innerText();
/** The other side of the board: the phases of the summary, or the second board. */
const beside = (page) => page.locator('.zone.right.review').innerText();
/** The columns of the summary say their points only when the engine has nothing more to add. */
const settled = (page, ms = 90_000) => settles(async () => (await page.locator('.phases[data-settled="true"]').count()) === 1, ms);
const main = (page) => page.locator('.zone.left.review .actions .main');
const raw = (id) => fake.sample.games.raw(id);
const sideOfMe = (game) => (game.players.white.user.id === '@me' ? 'white' : 'black');
const hash = (page) => page.evaluate(() => location.hash);

async function openRivedi(page) {
  await page.keyboard.press('2');
  await settles(async () => (await hash(page)) === '#/rivedi');
}

/** A logged-in page, on the list of Rivedi. */
async function start(options = {}) {
  const opened = await openPage(browser, options);
  if (options.clock) await opened.page.clock.install();
  await login(opened.page, fake, BASE);
  await openRivedi(opened.page);
  return opened;
}

/** Where the rewind of a game is (`wait`, `back`, `fly`, `here`, and `no` when nothing goes back by itself), and the move its board shows. */
const rewindOf = (page) => page.locator('.zone.left.review').getAttribute('data-rewind');
const shownOf = (page) => page.locator('.zone.left.review').getAttribute('data-shown').then(Number);
const rewound = (page, ms = 14_000) => settles(async () => (await rewindOf(page)) === 'no', ms);
/** The n-th move of a game as it is written: «27. Af5», «27… Af5». */
const numbered = (ply, san) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '. ' : '… '}${san}`;

/**
 * Opens a game from its address and waits for it. A game that opens on its
 * summary goes back by itself to where it turned: a key ends that at once,
 * as it does for a person (`{ rewind: true }` lets it go).
 */
async function openGame(page, id, ply, { rewind = false } = {}) {
  await page.evaluate((to) => (location.hash = to), `#/rivedi/${id}${ply === undefined ? '' : `/${ply}`}`);
  const open = await settles(() => review(page, id).isVisible(), 8000);
  if (open && !rewind && (await rewindOf(page)) !== 'no') {
    await page.keyboard.press('F9');
    await rewound(page, 3000);
  }
  return open;
}

const analysedIds = () => fake.sample.games.ids.filter((id) => !fake.sample.state.unanalysed.includes(id) && raw(id).analysis);

await group('The list of games', async () => {
  const { page, seen, context } = await start();
  check('list: the games arrive', await settles(async () => (await rows(page).count()) > 5, 8000));
  check('list: all the games of the account, newest first', await settles(async () => (await status(page)).startsWith(`${fake.sample.games.ids.filter((id) => ['rapid', 'classical'].includes(raw(id).perf)).length} partite`), 8000), await status(page));
  const first = exports_()[0];
  check('list: Rapid and Classical only, with clocks, evals, accuracy, opening and division', /perfType=rapid%2Cclassical/.test(first.query) && ['clocks', 'evals', 'accuracy', 'opening', 'division'].every((field) => first.query.includes(`${field}=true`)), first.query);
  check('list: the first request asks for 50 games', /max=50/.test(first.query), first.query);
  const top = fake.sample.games.all().find((game) => ['rapid', 'classical'].includes(game.perf));
  const row = rows(page).first();
  const opponent = top.players[sideOfMe(top) === 'white' ? 'black' : 'white'].user.name;
  const text = await row.innerText();
  check('list: a row says opponent, result, opening (in Italian) and time', text.includes(opponent) && /Vinta|Persa|Patta/.test(text) && text.includes(italianOf(top.opening.name)) && /\d+\+\d+/.test(text), `${text.replace(/\n/g, ' | ')} // ${italianOf(top.opening.name)}`);
  const waitingOne = fake.sample.state.unanalysed[0];
  check('list: a game without analysis says so', await settles(async () => (await page.locator(`.row[data-id="${waitingOne}"]`).count()) === 0 || (await page.locator(`.row[data-id="${waitingOne}"]`).innerText()).includes('da analizzare')));
  await row.hover();
  check('list: pointing at a game shows it large, far from the board', await settles(async () => /Hai (vinto|perso)|Patta/.test(await page.locator('.games .detail').innerText())), await page.locator('.games .detail').innerText());
  await page.screenshot({ path: `${SHOTS}/rivedi-elenco.png` });

  // The faster games: off at the start, remembered.
  const fastOnes = fake.sample.games.ids.filter((id) => !['rapid', 'classical', 'correspondence'].includes(raw(id).perf)).length;
  const before = await rows(page).count();
  await page.getByRole('switch', { name: 'Anche le più veloci' }).click();
  if (fastOnes > 0) {
    check('list: the switch brings the faster games', await settles(async () => /perfType=[^&]*blitz/.test(exports_().at(-1).query) && Number((await status(page)).split(' ')[0]) > before, 8000), await status(page));
  } else {
    check('list: the switch asks for the faster games', await settles(() => exports_().some((call) => /perfType=[^&]*blitz/.test(call.query)), 8000));
  }
  await page.reload();
  check('list: the choice is remembered', await settles(() => page.getByRole('switch', { name: 'Anche le più veloci' }).isChecked(), 8000));

  // From the keyboard.
  await page.getByRole('switch', { name: 'Anche le più veloci' }).click();
  await settles(async () => (await rows(page).count()) > 5, 8000);
  await rows(page).first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const third = await page.evaluate(() => document.activeElement?.getAttribute('data-id'));
  await page.keyboard.press('Enter');
  check('list: arrows and Enter open a game', await settles(() => review(page, third).isVisible(), 8000), String(third));
  check('list: one request at a time', fake.overlaps === 0 && fake.together <= 1, `${fake.overlaps} ${fake.together}`);
  check('list: no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A game with the analysis of Lichess', async () => {
  const { page, seen, context } = await start();
  await settles(async () => (await rows(page).count()) > 5, 8000);
  const id = analysedIds().find((game) => raw(game).analysis.filter((entry) => entry.judgment).length > 6);
  const game = raw(id);
  const me = sideOfMe(game);
  await page.locator(`.row[data-id="${id}"]`).click();
  check('game: it opens on a summary, not on move 1', (await settles(() => review(page, id).isVisible(), 8000)) && (await plyOf(page)) === -1);
  const summary = await words(page);
  const accuracy = game.players[me].analysis.accuracy;
  const theirs = game.players[me === 'white' ? 'black' : 'white'].analysis.accuracy;
  check('summary: result, my accuracy and theirs are those of Lichess', /Hai (vinto|perso)|Patta/.test(summary) && summary.includes(`${accuracy}%`) && summary.includes(`${theirs}%`), summary.replace(/\n/g, ' | '));
  // How it went, phase by phase: beside the board, and whole only when Stockfish has looked for the moves to praise.
  check('summary: one sentence for the whole game', (await page.locator('.zone.left.review .recap').innerText()).trim().length > 20, summary.replace(/\n/g, ' | '));
  check('summary: the phases fill when the engine has finished', await settled(page));
  const columns = await beside(page);
  const phases = game.players[me].analysis.phases ?? {};
  check('summary: accuracy by phase, the one of Lichess', /Com’è andata, fase per fase/.test(columns) && Object.values(phases).every((value) => columns.includes(`${value}%`)), `${JSON.stringify(phases)} ${columns.replace(/\n/g, ' | ')}`);
  const points = await page.locator('section.phase[data-phase]').evaluateAll((list) => list.map((el) => ({ good: el.querySelectorAll('.good li').length, bad: el.querySelectorAll('.bad li').length, exercises: el.querySelectorAll('[data-exercise]').length })));
  check('summary: three phases; two good points at most, three errors at most, one exercise at most', points.length === 3 && points.every((phase) => phase.good <= 2 && phase.bad <= 3 && phase.exercises <= 1), JSON.stringify(points));
  check('summary: who judges is said once, and small', (columns.match(/Secondo l’analisi di Lichess\./g) ?? []).length === 1 && !/Lichess|Stockfish/.test(summary.replace(game.opening.name, '')), columns.replace(/\n/g, ' | '));
  // Opened from the list, with its judgments already there: it went back by itself to where it turned, and the words are back.
  check('summary: the game went back by itself, and stopped', await rewound(page), await rewindOf(page));
  const turnedOn = await shownOf(page);
  check('summary: after it the words are there again, and the address is the one of the summary', (await settles(async () => Number(await page.locator('.zone.left.review .words').evaluate((el) => getComputedStyle(el).opacity)) > 0.99)) && (await plyOf(page)) === -1 && (await hash(page)) === `#/rivedi/${id}`, await hash(page));
  await page.screenshot({ path: `${SHOTS}/rivedi-riassunto.png` });

  // The moments: my judged moves, three at most, walked with one button.
  const sans = game.moves.split(' ');
  const mine = (ply) => (ply % 2 === 0) === (me === 'white');
  // My errors by the scale of the app, for which Lichess named a better move. (Where it named none Stockfish may have.)
  const RANK = { 'Errore grave': 3, Errore: 2, Imprecisione: 1 };
  const grade = (ply) => gradeAt(game.analysis, ply);
  const myErrors = game.analysis.map((entry, ply) => ({ entry, ply })).filter(({ entry, ply }) => entry.best && grade(ply) && mine(ply));
  const momentsShown = await page.locator('.phase [data-moment]').evaluateAll((list) => list.map((el) => Number(el.getAttribute('data-moment'))));
  const visited = [];
  for (let i = 0; i < 4; i++) {
    const label = (await main(page).innerText()).trim();
    if (!/momento|mossa decisiva/i.test(label)) break;
    const before = await plyOf(page);
    await main(page).click();
    await settles(async () => (await plyOf(page)) !== before);
    visited.push(await plyOf(page));
  }
  check('moments: the game had gone back to the decisive one, where the main action leads first', turnedOn === visited[0], `${turnedOn} / ${visited[0]}`);
  check('moments: three at most, each one an error of mine by the scale of the app; after the decisive one the others in the order of the game, none twice', visited.length > 0 && visited.length <= 3 && visited.every((ply) => mine(ply) && grade(ply)) && new Set(visited).size === visited.length && visited.slice(1).every((ply, i, rest) => i === 0 || ply > rest[i - 1]), visited.join(' '));
  const top = Math.max(...myErrors.map((error) => RANK[grade(error.ply)]));
  check('moments: the heaviest errors are among them', visited.some((ply) => RANK[grade(ply)] === top), `${visited.map(grade).join(' ')} / ${top}`);
  check('moments: they are errors the columns show, each a way to its move', visited.every((ply) => momentsShown.includes(ply)), `${visited.join(' ')} / ${momentsShown.join(' ')}`);

  // Whatever moves here (the board, the light, the line under it, the second board) changes only transform and opacity.
  const props = new Set();
  const note = async () => {
    for (const prop of await animatedProps(page)) props.add(prop);
  };
  await note();

  // Every move, one by one: the label is the judgment of Lichess, or there is none.
  await page.keyboard.press('Home');
  await settles(async () => (await plyOf(page)) === -1);
  const wrong = [];
  let judged = 0;
  let hinted = 0;
  let praised = 0;
  const pos = Chess.default();
  for (let ply = 0; ply < sans.length; ply++) {
    await page.keyboard.press('ArrowRight');
    if (!(await settles(async () => (await plyOf(page)) === ply, 3000))) wrong.push(`${ply}: not reached`);
    if (grade(ply)) {
      await sleep(90);
      await note();
      await sleep(420);
      await note();
    }
    const shown = await page.locator('.zone.left.review .judged h2').allInnerTexts();
    const entry = game.analysis[ply];
    const forced = [...pos.allDests()].reduce((n, [, to]) => n + to.size, 0) === 1;
    const move = parseSan(pos, sans[ply]);
    pos.play(move);
    const label = shown[0]?.trim() ?? undefined;
    const text = (await words(page)).replace(/\n/g, ' ');
    // Beside a move stand its lines, or why there are none: never the summary of the whole game.
    if (/Com’è andata/.test(await beside(page))) wrong.push(`${ply}: the summary of the game beside a move`);
    const lost = pointsLostAt(game.analysis, ply);
    const wanted = grade(ply);
    const negative = label in RANK;
    if (pos.isCheckmate()) {
      if (label !== 'Scacco matto') wrong.push(`${ply}: ${label} / Scacco matto`);
    } else if (label === 'Geniale' || label === 'Grande mossa') {
      // The praise is Stockfish's own, said in its name; it never stands on a move that gave up 5 points.
      praised++;
      if (!/Stockfish/.test(text) || wanted) wrong.push(`${ply}: ${label} ${wanted ?? ''} «${text}»`);
    } else if (entry?.best && wanted) {
      // Lichess named a better move: the label is the one of the scale, and the sentence names that move.
      judged++;
      const best = italian(entry.variation.split(' ')[0]);
      if (label !== wanted) wrong.push(`${ply}: ${label} / ${wanted} (${lost.toFixed(1)})`);
      // The better move is the title of the right side, and only there: the sentence says what happened.
      const title = `${mine(ply) ? 'Meglio' : 'Per lui era meglio'} ${numbered(ply, best)}`;
      const shownTitle = await page.locator('.zone.right.review [data-better]').innerText().catch(() => '');
      if (shownTitle.trim() !== title) wrong.push(`${ply}: «${title}» is not the title of the right side «${shownTitle}»`);
      if (/Meglio|La migliore era/.test(text)) wrong.push(`${ply}: the better move is said twice «${text}»`);
      if (!/Analisi di Lichess\./.test(text)) wrong.push(`${ply}: not said whose «${text}»`);
    } else if (negative) {
      // No better move from Lichess: only Stockfish can have named one, and then it is said.
      hinted++;
      if (label !== wanted || !/La mossa migliore è di Stockfish\./.test(text)) wrong.push(`${ply}: ${label} / ${wanted} without a better move «${text}»`);
    } else if (label !== undefined) wrong.push(`${ply}: ${label} on a move that lost ${lost?.toFixed(1)}`);
    // No move is left without words; none speaks of pawns, of «who stands better», or in the old way.
    const said = (await page.locator('.zone.left.review .say').allInnerTexts()).join(' ').trim();
    if (said.length < 8) wrong.push(`${ply}: nothing said «${text}»`);
    if (/giocava|sta meglio|Vantaggio del|\d pedon/i.test(text)) wrong.push(`${ply}: old words «${text}»`);
    if (forced && !/Era l’unica mossa possibile/.test(said)) wrong.push(`${ply}: an only move not said «${said}»`);
    if (!negative && !wanted && !forced && ply < game.opening.ply && !/Da manuale: è l/.test(said) && label === undefined) wrong.push(`${ply}: in the opening, not «Da manuale» «${said}»`);
  }
  check(`judgments: the scale of the app on the values of Lichess, move by move (${sans.length} moves, ${judged} judged, ${hinted} more with a move of Stockfish)`, wrong.length === 0 && judged > 6, wrong.slice(0, 4).join(' ; '));
  check('animations: they ran, and touched only transform and opacity', props.size > 0 && [...props].every((prop) => prop === 'transform' || prop === 'opacity'), [...props].join(', '));
  check(`judgments: the praise of Stockfish is rare, and never on an error (${praised} seen while walking)`, praised <= 6);

  // The line of Lichess stands beside its board, at the right; its moves can be clicked.
  const error = myErrors[0];
  await openGame(page, id, error.ply + 1);
  check('address: the number of a move opens that move', await settles(async () => (await plyOf(page)) === error.ply), String(await plyOf(page)));
  const line = error.entry.variation.split(' ').map(italian);
  const lineText = await settles(async () => (await page.locator('.zone.right.review .sheet').innerText()).includes(line[0]));
  // A line that begins with Black has its first row half empty: the dots are not a move.
  const allMoves = (await page.locator('.zone.right.review .sheet').innerText()).replace(/\d+[.…]+\s*/g, '').split(/\s+/).filter((move) => move && move !== '…');
  check('line: the moves written are the variation of Lichess, from its first move', lineText && allMoves.every((move, i) => move === line[i]), `${allMoves.join(' ')} / ${line.join(' ')}`);
  check('line: a second board shows it', (await page.locator('.zone.right.review .cb').count()) === 1);
  await page.locator('.zone.right.review .sheet button').nth(Math.min(2, allMoves.length - 1)).click();
  check('line: a move of the line can be chosen', await settles(async () => (await page.locator('.zone.right.review .sheet [aria-current="step"]').innerText()).includes(allMoves[Math.min(2, allMoves.length - 1)])));
  const facts = await words(page);
  check('move: what changed, from my side, and the time spent are there', /^(Eri|La partita era|Resti|Avevi)/m.test(facts) && /[+−]\d+,\d|pari|matto in/.test(facts) && !/Vantaggio del/.test(facts) && (!game.clocks || /Pensata/.test(facts)), facts.replace(/\n/g, ' | '));
  check('move: who judges is said once, and small', (facts.match(/Analisi di Lichess\./g) ?? []).length === 1, facts.replace(/\n/g, ' | '));
  // How the labels are decided: a short sheet, opened from beside the label.
  await page.getByRole('button', { name: 'Come si decide?' }).click();
  const sheet = page.locator('dialog[open]');
  const rules = (await settles(() => sheet.isVisible())) ? (await sheet.innerText()).replace(/\n+/g, ' | ') : '';
  check('how it is decided: the table, in plain words', /Ottima \| fino a 2 punti persi \| Buona \| da 2 a 5 \| Imprecisione \| da 5 a 10 \| Errore \| da 10 a 20 \| Errore grave \| 20 o più/.test(rules), rules);
  check('how it is decided: why the site of Lichess may say otherwise, and no other site is named', /Lo stesso conto sul sito di Lichess può dare etichette diverse, perché usa soglie più severe\./.test(rules) && !/chess\.com/i.test(rules), rules);
  await page.keyboard.press('Escape');
  check('how it is decided: Esc closes it and the move is still there', (await settles(async () => (await page.locator('dialog[open]').count()) === 0)) && (await plyOf(page)) === error.ply);
  await page.screenshot({ path: `${SHOTS}/rivedi-mossa.png` });

  // The three quiet buttons say what they do: with the pointer on them, and with the keyboard.
  const helpSeen = () => page.evaluate(() => [...document.querySelectorAll('.help span')].filter((el) => getComputedStyle(el).visibility === 'visible' && Number(getComputedStyle(el).opacity) > 0.9).map((el) => el.textContent.trim()));
  const HELP = [
    ['Trova la mossa', "Torna a prima dell'errore e cerca tu la mossa giusta."],
    ['Rivedi il perché', 'Rifà sulla scacchiera come vieni punito, mossa per mossa.'],
    ['Prova qui', 'Muovi liberamente: Stockfish valuta ogni posizione.'],
  ];
  check('help: at rest the line is empty', (await helpSeen()).length === 0, JSON.stringify(await helpSeen()));
  const lineBox = await page.locator('.help').boundingBox();
  for (const [name, text] of HELP) {
    await page.getByRole('button', { name }).hover();
    check(`help: with the pointer on «${name}» its line is read`, await settles(async () => (await helpSeen()).join('|') === text), JSON.stringify(await helpSeen()));
  }
  const lineAfter = await page.locator('.help').boundingBox();
  check('help: nothing moves to make room for it', lineBox.y === lineAfter.y && lineBox.height === lineAfter.height && lineBox.height > 12, JSON.stringify([lineBox, lineAfter]));
  await page.mouse.move(4, 4);
  check('help: the pointer away, the line is empty again', await settles(async () => (await helpSeen()).length === 0));
  // The last stop before the three buttons: the last of the game's controls.
  await page.getByRole('group', { name: 'Le mosse della partita' }).getByRole('button').last().focus();
  for (const [name, text] of HELP) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.textContent.trim());
    check(`help: with the keyboard on «${name}» its line is read`, focused === name && (await settles(async () => (await helpSeen()).join('|') === text)), `${focused} ${JSON.stringify(await helpSeen())}`);
  }
  const described = await page.evaluate(() => [...document.querySelectorAll('[data-help]')].map((b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent.trim()));
  check('help: each button is described by its line for a screen reader', described.join('|') === HELP.map((h) => h[1]).join('|'), described.join('|'));
  await page.evaluate(() => document.activeElement?.blur());

  // Find the move.
  const before = Chess.default();
  for (const san of sans.slice(0, error.ply)) before.play(parseSan(before, san));
  const best = parseUci(error.entry.best);
  const played = parseSan(before, sans[error.ply]);
  await page.getByRole('button', { name: 'Trova la mossa' }).click();
  check('find: the line and the advantage are hidden', await settles(async () => (await page.locator('.zone.right.review .moves').count()) === 0 && !(await page.locator('.strip .chart').isVisible()) && !(await words(page)).includes(italian(error.entry.variation.split(' ')[0]))), await words(page));
  const squares = (move) => [makeSquare(move.from), makeSquare(move.to)];
  // chessops writes castling as the king taking its rook: the click goes where a hand would put the king.
  const hand = (position, move) => {
    const [from, to] = squares(move);
    const san = makeSan(position, move);
    return san.startsWith('O-O-O') ? [from, `c${from[1]}`] : san.startsWith('O-O') ? [from, `g${from[1]}`] : [from, to];
  };
  await clickMove(page, ...hand(before, played));
  check('find: the move of the game is recognised, and never called wrong', await says(page, 'È la mossa che hai giocato in partita') && !/sbagliat/i.test(await words(page)));
  const other = [...before.allDests()].flatMap(([from, dests]) => [...dests].map((to) => ({ from, to }))).find((move) => {
    const san = makeSan(before, move);
    const after = before.clone();
    after.play(move);
    return !san.includes('=') && !after.isCheckmate() && san.replace(/[+#]/, '') !== sans[error.ply].replace(/[+#]/, '') && san.replace(/[+#]/, '') !== error.entry.variation.split(' ')[0].replace(/[+#]/, '');
  });
  await clickMove(page, ...hand(before, other));
  // Another move is looked at by the engine, here: it has better, or it finds it as good. Never "wrong".
  check('find: another move: Stockfish looks at it', await settles(async () => /Stockfish guarda la tua mossa\.|C’è di meglio|Va bene anche questa/.test(await words(page))), await words(page));
  check('find: another move: it says which of the two, in the name of Stockfish', (await settles(async () => /C’è di meglio|Va bene anche questa/.test(await words(page)), 40_000)) && /Per Stockfish/.test(await words(page)) && !/sbagliat/i.test(await words(page)), await words(page));
  if (/Va bene anche questa/.test(await words(page))) {
    // As good as the best: the search is over. It starts again, for the move of Lichess.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Trova la mossa' }).click();
    await settles(async () => /Trova la mossa/.test(await words(page)));
  }
  await clickMove(page, ...hand(before, best));
  check('find: the move of Lichess is «La migliore»', await settles(async () => (await page.locator('.zone.left.review .judged h2').innerText()).trim() === 'La migliore'), await words(page));
  await page.screenshot({ path: `${SHOTS}/rivedi-trovata.png` });
  await page.keyboard.press('Escape');
  check('find: Esc goes back to the game, with the better move at the right', await settles(async () => (await page.locator('.zone.right.review .sheet').count()) === 1 && (await page.locator('.zone.right.review [data-better]').count()) === 1));

  // The line of the whole game: every move can be reached from it.
  const track = page.locator('.strip .track');
  const box = await track.boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  check('strip: a click goes to that move', await settles(async () => Math.abs((await plyOf(page)) - sans.length / 2) <= 2), String(await plyOf(page)));
  // One mark for each error: those Lichess named a better move for, and those Stockfish did, never more than the moves that lost 5 points.
  const errorMarks = await page.locator('.strip .mark:is([data-kind="inacc"], [data-kind="mistake"], [data-kind="blunder"])').count();
  const withBest = game.analysis.filter((entry, ply) => entry.best && grade(ply)).length;
  const mayBe = game.analysis.filter((entry, ply) => grade(ply)).length;
  check('strip: marks for the judged moves, bars for the time of each move', errorMarks >= withBest && errorMarks <= mayBe && (await page.locator('.strip .times rect').count()) > sans.length * 0.8);
  await page.keyboard.press('End');
  check('keyboard: End, Home and the arrows', (await settles(async () => (await plyOf(page)) === sans.length - 1)) && (await page.keyboard.press('ArrowLeft'), await settles(async () => (await plyOf(page)) === sans.length - 2)));
  check('address: it follows the move, so a reload comes back to it', (await hash(page)) === `#/rivedi/${id}/${sans.length - 1}`, await hash(page));
  await page.reload();
  check('reload: the same game at the same move', (await settles(() => review(page, id).isVisible(), 8000)) && (await settles(async () => (await plyOf(page)) === sans.length - 2)), String(await plyOf(page)));
  check('game: nothing but the list and the single games was asked', fake.log.every((entry) => entry.host === 'lichess'), fake.log.filter((entry) => entry.host !== 'lichess').map((entry) => entry.path).join(' '));
  check('game: one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('game: no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

/** Lets fake time pass a little at a time, so that the streams (which live in real time) keep hearing from Lichess. */
async function pass(page, ms) {
  for (let left = ms; left > 0; left -= 2500) {
    await page.clock.runFor(Math.min(2500, left));
    await sleep(120);
  }
}

/** The workers of the engine alive in a page: the app has one other worker, for reading games. */
const engines = (page) => page.workers().filter((worker) => /stockfish/.test(worker.url())).length;
/** In the page: whether the engine has found everything about a game, labels included. */
const labelled = (id) =>
  new Promise((resolve) => {
    const open = indexedDB.open('scacchi-tester');
    open.onerror = () => resolve(false);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('engine')) return db.close(), resolve(false);
      const get = db.transaction('engine').objectStore('engine').get(id);
      get.onsuccess = () => (db.close(), resolve(get.result?.labelled === true));
      get.onerror = () => (db.close(), resolve(false));
    };
  });
/** Where the line of the advantage ends, from 0 to 1000; 0 when there is none yet. */
const lineEnd = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('.strip .chart .edge')?.getAttribute('d') ?? '';
    const last = /[ML]([\d.]+) [\d.]+$/.exec(d);
    return last ? Number(last[1]) : 0;
  });

await group('A game without analysis: the engine analyses it here; the analysis of Lichess prevails when it comes', async () => {
  const { page, seen, context } = await start();
  await settles(async () => (await rows(page).count()) > 5, 8000);
  const [id] = fake.sample.state.unanalysed;
  const game = raw(id);
  const plies = game.moves.split(' ').length;
  const made = [];
  page.on('worker', (worker) => /stockfish/.test(worker.url()) && made.push(worker.url()));
  await openGame(page, id);

  // It starts by itself: nothing to press, nowhere to go.
  check('no analysis: Stockfish starts by itself, and says so', await says(page, 'Stockfish analizza la partita, qui.'), await words(page));
  check('no analysis: nothing sends me to Lichess', (await page.getByText('Analizza su Lichess').count()) === 0 && context.pages().length === 1 && (await main(page).innerText()).trim() === 'Scorri la partita', await main(page).innerText());
  check('no analysis: the engine runs in workers of its own', await settles(() => engines(page) >= 1, 15_000), String(engines(page)));

  // The line of the advantage is drawn from left to right while the engine goes on.
  const ends = [];
  await settles(async () => {
    const end = await lineEnd(page);
    if (end > 0 && ends.at(-1) !== end) ends.push(end);
    return /precisione/i.test(await words(page));
  }, 120_000);
  check('the line grows from the left, never back', ends.length >= 4 && ends.every((end, at) => at === 0 || end > ends[at - 1]) && ends[0] < 500, ends.slice(0, 12).join(' '));
  await page.screenshot({ path: `${SHOTS}/rivedi-motore.png` });

  // The first pass is over: the summary and the moments, in the words of who judged.
  const summary = await words(page);
  const columns = await beside(page);
  check('first pass over: accuracy and one sentence; the phases by Stockfish', /La tua precisione/.test(summary) && /Stockfish/.test(columns) && !/Lichess/.test((summary + columns).replace(game.opening.name, '')), `${summary} ${columns}`.replace(/\n/g, ' | '));
  check('first pass over: the main action leads to the first moment, or through the game', /momento|mossa decisiva|Scorri la partita/.test(await main(page).innerText()), await main(page).innerText());
  // The judgments came while the game was open: nothing moves by itself, the board stays on the last position.
  check('the judgments came while I was looking: nothing went back by itself', (await rewindOf(page)) === 'no' && (await shownOf(page)) === plies - 1, `${await rewindOf(page)} ${await shownOf(page)} / ${plies - 1}`);
  check('the line covers the whole game', (await lineEnd(page)) > 1000 * (1 - 1.6 / plies), String(await lineEnd(page)));
  const marks = await page.locator('.strip .mark').count();
  check('the judged moves are on the line', marks > 0, String(marks));

  // A judged move says whose judgment it is.
  if (/momento|mossa decisiva/.test(await main(page).innerText())) {
    await main(page).click();
    check('a moment: whose judgment it is, Stockfish and never Lichess', (await settles(async () => /Analisi di Stockfish, in questo browser\./.test(await words(page)))) && !/Lichess/.test(await words(page)) && !/Meglio/.test(await words(page)), await words(page));
    check('a moment: the better move of Stockfish is the title of the right side, over its board', await settles(async () => /^Meglio \d+(\. |… )\S+$/.test((await page.locator('.zone.right.review [data-better]').innerText().catch(() => '')).trim()) && (await page.locator('.zone.right.review .line .cb').count()) === 1), await page.locator('.zone.right.review').innerText());
  }

  // The second pass and the labels end in silence, and then no engine is left. Between two passes there is
  // a moment with no engine: the work is over when the archive says so.
  check('the passes after the first end in silence', await settles(async () => (await page.evaluate(labelled, id)) === true, 180_000));
  check('when the work is over the engines are closed', await settles(() => engines(page) === 0, 10_000), String(engines(page)));
  check('the game was asked to Lichess once, under /api/', single(id).length === 1 && fake.refusedPreflights.length === 0, `${single(id).length} ${fake.refusedPreflights.join(' ')} ${fake.log.map((entry, i) => [i, entry]).filter(([, entry]) => single(id).includes(entry)).map(([i]) => `#${i}: ${fake.log.slice(Math.max(0, i - 3), i + 1).map((e) => `${e.method} ${e.path} ${e.status} +${e.at - fake.log[i].at}ms`).join(', ')}`).join(' | ')}`);
  await page.keyboard.press('2');
  check('the list knows it is analysed', await settles(async () => (await page.locator(`.row[data-id="${id}"]`).count()) === 1 && !(await page.locator(`.row[data-id="${id}"]`).innerText()).includes('da analizzare'), 8000));

  // Analysed once: after a reload it is read from the archive, and no engine starts.
  const before = made.length;
  await page.reload();
  await openGame(page, id);
  check('once is enough: after a reload the analysis is there at once', await settles(async () => /La tua precisione/.test(await words(page)), 8000), await words(page));
  await sleep(800);
  check('once is enough: no engine was started again', made.length === before && engines(page) === 0, `${made.length - before}`);

  // Lichess analyses the game later (asked on its site): its judgments take the place of ours.
  fake.sample.analyse(id);
  await page.keyboard.press('2');
  await settles(async () => (await rows(page).count()) > 5, 8000);
  await openGame(page, id);
  check('Lichess prevails: its analysis takes the place of the engine\u2019s', (await settled(page, 240_000)) && (await settles(async () => /Secondo l’analisi di Lichess\./.test(await beside(page)), 20_000)), `${await page.locator('.phases').getAttribute('data-whole')} ${await page.locator('.phases').getAttribute('data-settled')} ${JSON.stringify(await page.evaluate(labelled, id))} ${(await beside(page)).replace(/\n+/g, ' | ')}`);
  const theirs = game.players[sideOfMe(game)].analysis.accuracy;
  check('Lichess prevails: the accuracy is the one of Lichess', (await words(page)).includes(`${theirs}%`), `${theirs} | ${(await words(page)).replace(/\n/g, ' | ')}`);

  check('one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Import of 300 games', async () => {
  fake.useSample({ games: 420 });
  fake.gamesPerSecond = 150;
  // The connection falls after twenty games, and once more later: the import goes on by itself.
  fake.cutGamesAfter = 20;
  const slow = fake.sample.games.all().filter((game) => ['rapid', 'classical'].includes(game.perf));
  const { page, seen, context } = await start();
  await settles(() => fake.cutGamesAfter === 0, 8000);
  fake.cutGamesAfter = 60;
  check('import: rows appear while the games are still arriving', await settles(async () => (await rows(page).count()) > 3 && /ne arrivano altre/.test(await status(page)), 8000), await status(page));
  // The interface is ready all along: a game opens and can be walked while the import goes on.
  const target = slow[1].id;
  await settles(async () => (await page.locator(`.row[data-id="${target}"]`).count()) === 1, 8000);
  await page.locator(`.row[data-id="${target}"]`).click();
  const opened = await settles(() => review(page, target).isVisible(), 6000);
  // It may be going back to where it turned: the first key ends that, the next one moves.
  if ((await rewindOf(page)) !== 'no') await page.keyboard.press('F9');
  await page.keyboard.press('ArrowRight');
  check('import: a game opens and moves while the others arrive', opened && (await settles(async () => (await plyOf(page)) === 0)));
  await page.keyboard.press('2');
  check('import: it stops at 300 games', await settles(async () => (await status(page)).startsWith('300 partite, la più recente'), 60_000), await status(page));
  const stored = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('scacchi-tester');
          open.onsuccess = () => {
            const all = open.result.transaction('games').objectStore('games').getAllKeys();
            all.onsuccess = () => resolve(all.result);
          };
        }),
    );
  const keys = await stored();
  check('import: 300 games in the archive, none twice', keys.length === 300 && new Set(keys).size === 300, String(keys.length));
  check('import: they are the 300 most recent', slow.slice(0, 300).every((game) => keys.includes(game.id)));
  const calls = exports_();
  check('import: first 50, then the rest; after each cut it went on from where it was', /max=50/.test(calls[0].query) && calls.filter((call) => /until=\d+/.test(call.query)).length >= 2 && calls.slice(1).every((call) => /(until|since)=\d+/.test(call.query)), calls.map((call) => call.query.replace(/&?(clocks|evals|accuracy|opening|division|perfType)=[^&]*/g, '')).join(' | '));
  // Virtual rows: 300 games, a few dozen elements.
  check('import: only the rows in view are drawn', (await rows(page).count()) < 60, String(await rows(page).count()));
  await page.locator('.games .rows').evaluate((el) => (el.scrollTop = el.scrollHeight));
  check('import: the last game can be reached', await settles(async () => (await page.locator(`.row[data-id="${slow[299].id}"]`).count()) === 1));

  // Later: only the new ones.
  const count = exports_().length;
  await page.reload();
  await settles(async () => (await status(page)).startsWith('300 partite'), 8000);
  await settles(() => exports_().length > count, 6000);
  const later = exports_().slice(count);
  check('import: on the next visit only what is new is asked, with `since`', later.length === 1 && /since=\d+/.test(later[0].query) && !/until=/.test(later[0].query), later.map((call) => call.query).join(' | '));
  check('import: still 300, none twice', (await stored()).length === 300);
  check('import: one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('import: no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A game begins while a game is being reviewed', async () => {
  const { page, seen, context } = await start();
  await settles(async () => (await rows(page).count()) > 5, 8000);
  const id = analysedIds()[0];
  await openGame(page, id, 12);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('a game begins: the review is gone', (await settles(async () => (await page.locator('.zone.left.review').count()) === 0)) && (await page.locator('.strip').count()) === 0);
  const mark = fake.log.length;
  await page.keyboard.press('2');
  check('during a game: Rivedi is a quiet screen', await says(page, 'Torna disponibile a fine partita') && (await page.locator('.games, .review').count()) === 0);
  await page.screenshot({ path: `${SHOTS}/rivedi-chiusa.png` });
  await page.evaluate((to) => (location.hash = to), `#/rivedi/${id}`);
  await sleep(600);
  check('during a game: not even the address of a game opens it', (await page.locator('.zone.left.review').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
  check('during a game: nothing is asked about games or analysis', fake.log.slice(mark).every((entry) => !/games\/user|game\/export|cloud-eval/.test(entry.path)), fake.log.slice(mark).map((entry) => entry.path).join(' '));
  await page.getByRole('link', { name: 'Torna alla partita' }).click();
  await settles(async () => (await page.locator(`[data-game="${g.id}"]`).count()) === 1);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.keyboard.press('2');
  check('after the game: Rivedi opens again', await settles(async () => (await rows(page).count()) > 5, 8000));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('429 and no network in Rivedi', async () => {
  fake.once(/GET \/api\/games\/user\//, { status: 429 });
  fake.keepAlive = 100;
  const opened = await openPage(browser);
  const { page, seen, context } = opened;
  await page.clock.install();
  await login(page, fake, BASE);
  await openRivedi(page);
  check('429: a clear message', await says(page, 'Troppe richieste: Lichess chiede una pausa di un minuto'));
  await page.screenshot({ path: `${SHOTS}/rivedi-429.png` });
  const plain = () => fake.log.filter((entry) => !/stream/.test(entry.path)).length;
  const before = plain();
  await pass(page, 55_000);
  check('429: nothing at all is asked for a minute', plain() === before, `${plain() - before}`);
  await pass(page, 8_000);
  check('429: then it goes on by itself', await settles(async () => (await rows(page).count()) > 5, 10_000), await status(page));

  // Without network: what is already here stays, and one button tries again.
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const id = fake.sample.games.ids.find((game) => raw(game).perf === 'rapid');
  await openGame(page, id);
  check('offline: a game already downloaded opens', await review(page, id).isVisible());
  await page.keyboard.press('2');
  await page.getByRole('switch', { name: 'Anche le più veloci' }).click();
  check('offline: the list says Lichess does not answer, and keeps what it has', await says(page, 'Lichess non risponde') && (await rows(page).count()) > 5);
  await page.screenshot({ path: `${SHOTS}/rivedi-senza-rete.png` });
  const tries = exports_().length;
  await pass(page, 30_000);
  check('offline: no burst of requests', exports_().length - tries <= 1, `${exports_().length - tries}`);
  check('offline: a button tries again', (await page.getByRole('button', { name: 'Riprova' }).count()) === 1);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  check('offline: when the network is back it goes on by itself', await settles(async () => !(await status(page)).includes('non risponde') && /perfType=[^&]*blitz/.test(exports_().at(-1).query), 10_000), await status(page));
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A game opens on its last position and goes back to where it turned', async () => {
  // In the demo, with the board in reach (`?banco`): the position it shows is read from the board itself.
  const { page, seen, context } = await openPage(browser);
  const fenOf = () => page.evaluate(() => window.banco.fen);
  const temporary = () => page.evaluate(() => document.querySelectorAll('.stage .cb-air').length + document.querySelectorAll('.stage .cb.cb-leant').length + document.querySelectorAll('.zone.left.review .here').length);
  const positions = (id) => {
    const pos = Chess.default();
    return raw(id)
      .moves.split(' ')
      .map((san) => (pos.play(parseSan(pos, san)), makeFen(pos.toSetup())));
  };
  const sameBoard = (a, b) => a.split(' ').slice(0, 2).join(' ') === b.split(' ').slice(0, 2).join(' ');
  // A visit from its start: an address that differs only after the # would not load the page again.
  const fresh = async (id, ply) => {
    await page.goto('about:blank');
    await page.goto(`${BASE}?demo&banco#/rivedi`);
    await settles(async () => (await rows(page).count()) > 5, 8000);
    await openGame(page, id, ply, { rewind: true });
  };

  const id = 'demo0002';
  const fens = positions(id);
  const last = fens.length - 1;
  await fresh(id);
  check('it opens on the last position, and for a moment nothing moves', (await rewindOf(page)) === 'wait' && (await plyOf(page)) === -1 && (await shownOf(page)) === last && sameBoard(await fenOf(), fens[last]), `${await rewindOf(page)} ${await shownOf(page)} ${await fenOf()}`);

  // What happens, looked at many times a second until it is over.
  const seenStates = [];
  const props = new Set();
  const began = Date.now();
  for (let i = 0; (await rewindOf(page)) !== 'no' && Date.now() - began < 14_000; i++) {
    const now = await page.evaluate(() => {
      const zone = document.querySelector('.zone.left.review');
      const opacity = (selector) => Number(getComputedStyle(document.querySelector(selector) ?? document.body).opacity);
      return { rewind: zone.dataset.rewind, shown: Number(zone.dataset.shown), words: opacity('.zone.left.review .words'), beside: opacity('.zone.right.review > *'), here: document.querySelector('.zone.left.review .here')?.innerText.trim() ?? '', leant: document.querySelectorAll('.stage .cb.cb-leant').length, air: document.querySelectorAll('.stage .cb-air').length, cursor: document.querySelectorAll('.strip .cursor, .strip [data-cursor]').length, at: performance.now() };
    });
    // It may have ended between the question and this look.
    if (now.rewind === 'no') break;
    seenStates.push(now);
    if (i % 6 === 0) for (const prop of await animatedProps(page)) props.add(prop);
  }
  const took = Date.now() - began;
  const order = seenStates.map((state) => state.rewind).filter((state, i, all) => state !== all[i - 1]);
  check('then: the words go, the moves are taken back, the move it turned on flies and falls, «Qui.»', order.join(' ') === 'wait back fly here' || order.join(' ') === 'back fly here', order.join(' '));
  const back = seenStates.filter((state) => state.rewind === 'back');
  const stop = await shownOf(page);
  check('it turns on the heaviest error the sentence of the summary names: move 32, not the first in time', stop === 62 && /alla mossa 27 e alla 32/.test(await words(page)) && (await main(page).innerText()).trim() === 'Vai alla mossa decisiva', `${stop} ${(await main(page).innerText()).trim()} ${(await words(page)).replace(/\n/g, ' ').slice(0, 160)}`);
  check('the moves are taken back one by one, from the last to the move before the one it turned on', back.length > 8 && back.every((state, i) => i === 0 || state.shown <= back[i - 1].shown) && back[0].shown === last && back.at(-1).shown === stop - 1, `${back[0]?.shown} … ${back.at(-1)?.shown} / ${stop}`);
  const backFor = back.find((state) => state.shown === stop - 1).at - back.find((state) => state.shown < last).at;
  check(`taking them back takes 2,4 seconds at most (${Math.round(backFor)} ms), and all of it about six (${took} ms)`, backFor <= 2400 + 250 && took < 9000, `${Math.round(backFor)} ${took}`);
  check('meanwhile the words at the two sides are gone, and the board leans back', back.some((state) => state.words < 0.05 && state.beside < 0.05) && back.some((state) => state.leant === 1), JSON.stringify(back.at(-3)));
  const fly = seenStates.filter((state) => state.rewind === 'fly');
  check('the move it turned on leaves the board: a flight, on that move', fly.length > 0 && fly.every((state) => state.shown === stop) && fly.some((state) => state.air === 1), JSON.stringify(fly[0]));
  const here = seenStates.filter((state) => state.rewind === 'here');
  check('when it lands, one word at the left: «Qui.»', here.length > 0 && here.some((state) => state.here.startsWith('Qui.')) && here.every((state) => state.words < 0.5), JSON.stringify(here[0]));
  check('only transform and opacity moved', props.size > 0 && [...props].every((prop) => prop === 'transform' || prop === 'opacity'), [...props].join(', '));
  check('after it: the board is on that move, the summary is back, and the address has not changed', sameBoard(await fenOf(), fens[stop]) && (await plyOf(page)) === -1 && (await hash(page)) === `#/rivedi/${id}` && (await settles(async () => Number(await page.locator('.zone.left.review .words').evaluate((el) => getComputedStyle(el).opacity)) > 0.99)), `${await fenOf()} / ${fens[stop]}`);
  check('the line of the game points at that move', (await page.locator('.strip').innerText()).includes(numbered(stop, italian(raw(id).moves.split(' ')[stop]))), (await page.locator('.strip').innerText()).replace(/\n/g, ' ').slice(-80));
  check('nothing temporary is left', await settles(async () => (await temporary()) === 0, 4000), String(await temporary()));
  await main(page).click();
  check('it had stopped where «Vai alla mossa decisiva» leads', await settles(async () => (await plyOf(page)) === stop), `${await plyOf(page)} / ${stop}`);
  // Then the other moments in the order of the game, none twice: 23, 27, and after them no moment is left to go to.
  const walked = [];
  for (let i = 0; i < 4 && (await main(page).innerText()).trim() === 'Prossimo momento'; i++) {
    const from = await plyOf(page);
    await main(page).click();
    await settles(async () => (await plyOf(page)) !== from);
    walked.push(await plyOf(page));
  }
  check('then «Prossimo momento» goes through the other moments in the order of the game, and never back to one already seen', walked.length > 0 && !walked.includes(stop) && new Set(walked).size === walked.length && walked.every((ply, i) => i === 0 || ply > walked[i - 1]) && !/momento/.test(await main(page).innerText()), `${walked.join(' ')} / ${(await main(page).innerText()).trim()}`);

  // Once in a visit: opened again, it is found where it turned.
  await page.evaluate(() => (location.hash = '#/rivedi'));
  await settles(async () => (await rows(page).count()) > 5, 8000);
  await openGame(page, id, undefined, { rewind: true });
  check('opened again in the same visit: nothing goes back, the board is where the game turned', (await rewindOf(page)) === 'no' && (await shownOf(page)) === stop && sameBoard(await fenOf(), fens[stop]) && (await sleep(1500), (await rewindOf(page)) === 'no'), `${await rewindOf(page)} ${await shownOf(page)}`);

  // Before anything has moved a key only calls it off, and does what it does.
  await fresh(id);
  const early = await rewindOf(page);
  await page.keyboard.press('ArrowRight');
  check('a key before anything has moved: nothing goes back, and the key does what it does', early === 'wait' && (await settles(async () => (await plyOf(page)) === 0 && (await rewindOf(page)) === 'no', 1500)) && sameBoard(await fenOf(), fens[0]), `${early} ${await plyOf(page)} ${await fenOf()}`);

  // A key ends it where it is.
  const halfWay = () => settles(async () => (await rewindOf(page)) === 'back' && (await shownOf(page)) < last - 3, 6000);
  await fresh(id);
  check('in a new visit it goes back again', await halfWay(), await rewindOf(page));
  await page.keyboard.press('a');
  check('a key takes it to its end at once', (await settles(async () => (await rewindOf(page)) === 'no', 600)) && (await shownOf(page)) === stop && sameBoard(await fenOf(), fens[stop]) && (await plyOf(page)) === -1, `${await rewindOf(page)} ${await shownOf(page)}`);
  check('and nothing temporary is left', await settles(async () => (await temporary()) === 0, 2000), String(await temporary()));

  // A click does the same, and nothing that could not be seen is pressed by it.
  await fresh(id);
  check('(it goes back)', await halfWay(), await rewindOf(page));
  const quiet = await page.getByRole('button', { name: 'Prova qui' }).boundingBox();
  await page.mouse.click(quiet.x + quiet.width / 2, quiet.y + quiet.height / 2);
  check('a click takes it to its end, and presses nothing it could not see', (await settles(async () => (await rewindOf(page)) === 'no', 600)) && (await plyOf(page)) === -1 && sameBoard(await fenOf(), fens[stop]) && (await page.locator('.words .value').count()) === 0, `${await rewindOf(page)} ${await plyOf(page)}`);

  // «Vai alla mossa decisiva» answers while the game goes back.
  await fresh(id);
  check('(it goes back)', await halfWay(), await rewindOf(page));
  await main(page).click();
  check('«Vai alla mossa decisiva» works while it goes back', (await settles(async () => (await plyOf(page)) === stop && (await rewindOf(page)) === 'no', 1500)) && sameBoard(await fenOf(), fens[stop]), `${await plyOf(page)} ${await rewindOf(page)}`);
  check('and the board is not left leaning', await settles(async () => (await temporary()) === 0, 2000), String(await temporary()));

  // The address of a move: that move, and nothing goes back.
  await fresh(id, 12);
  check('with the address of a move nothing goes back', (await rewindOf(page)) === 'no' && (await plyOf(page)) === 11 && (await sleep(1200), (await rewindOf(page)) === 'no') && sameBoard(await fenOf(), fens[11]), `${await rewindOf(page)} ${await plyOf(page)}`);
  await page.keyboard.press('Home');
  check('back before the first move by hand: the summary over the starting position', (await settles(async () => (await plyOf(page)) === -1)) && (await shownOf(page)) === -1 && (await fenOf()).startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'), await fenOf());
  await page.keyboard.press('ArrowRight');
  check('and from there the first move is played', (await settles(async () => (await plyOf(page)) === 0)) && sameBoard(await fenOf(), fens[0]), await fenOf());

  // Left while it goes back: the screen fades for a moment before it is gone, and in that moment
  // nothing of it moves the board any more. The list finds its own board, upright.
  await page.goto('about:blank');
  await page.goto(`${BASE}?demo&banco#/rivedi`);
  await settles(async () => (await rows(page).count()) > 5, 8000);
  await sleep(600);
  const listed = await fenOf();
  for (const state of ['back', 'fly']) {
    await page.goto('about:blank');
    await page.goto(`${BASE}?demo&banco#/rivedi`);
    await settles(async () => (await rows(page).count()) > 5, 8000);
    await openGame(page, id, undefined, { rewind: true });
    await settles(async () => (await rewindOf(page)) === state, 8000);
    if (state === 'back') await settles(async () => (await shownOf(page)) < last - 3, 3000);
    const during = await rewindOf(page);
    await page.evaluate(() => (location.hash = '#/rivedi'));
    await settles(async () => (await rows(page).count()) > 5 && (await review(page, id).count()) === 0, 4000);
    await sleep(1200);
    check(`left while the game goes back (${state}): the list has its own board, upright, with nothing left on it`, during === state && (await fenOf()) === listed && (await temporary()) === 0, `${during} ${await fenOf()} ${await temporary()}`);
  }
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();

  // With the animations off nothing goes back: the game is found where it turned.
  const calm = await openPage(browser, { reducedMotion: 'reduce' });
  await calm.page.goto(`${BASE}?demo&banco#/rivedi/${id}`);
  await settles(() => review(calm.page, id).isVisible(), 8000);
  check('animations off: nothing goes back, the board is where the game turned', (await rewindOf(calm.page)) === 'no' && (await shownOf(calm.page)) === stop && sameBoard(await calm.page.evaluate(() => window.banco.fen), fens[stop]), `${await rewindOf(calm.page)} ${await shownOf(calm.page)}`);
  await calm.context.close();
});

await group('A flight cut short in Rivedi: keys held down, and another section', async () => {
  const { page, seen, context } = await openPage(browser);
  // A game I won by mate: its last move takes the piece off the board.
  const id = 'demo0012';
  const fenOf = () => page.evaluate(() => window.banco.fen);
  const flying = () => page.locator('.stage .cb-air, .stage .cb.cb-aloft, .stage .cb-haze, .stage .cb-ghost').count();
  const sameBoard = (a, b) => a.split(' ').slice(0, 2).join(' ') === b.split(' ').slice(0, 2).join(' ');
  const pos = Chess.default();
  const fens = raw(id)
    .moves.split(' ')
    .map((san) => (pos.play(parseSan(pos, san)), makeFen(pos.toSetup())));
  const last = fens.length - 1;
  await page.goto(`${BASE}?demo&banco#/aspetto`);
  await page.waitForSelector('.stage .cb-pc');
  await sleep(500);
  const preview = await fenOf();
  await openRivedi(page);
  await settles(async () => (await rows(page).count()) > 5, 8000);
  /** The move before the mate, at rest; then the mate, until its piece is in the air. */
  const takeOff = async () => {
    await openGame(page, id, last);
    await settles(async () => (await plyOf(page)) === last - 1 && (await review(page, id).getAttribute('data-centre')) === 'quiet', 8000);
    await page.keyboard.press('ArrowRight');
    return (await settles(async () => (await flying()) > 0, 2000)) && (await plyOf(page)) === last;
  };

  check('the mating move takes its piece off the board', await takeOff(), `${await plyOf(page)} ${await flying()}`);
  // The key kept down: every repeat puts a position, none waits for the flight.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down('ArrowLeft');
    await sleep(35);
  }
  await page.keyboard.up('ArrowLeft');
  const reached = await plyOf(page);
  check('← held while the piece is in the air: the game goes back at once', reached <= last - 6, String(reached));
  check('…the board shows the move reached, and nothing of the flight is left', await settles(async () => sameBoard(await fenOf(), fens[await plyOf(page)]) && (await flying()) === 0, 3000), `${await fenOf()} / ${fens[await plyOf(page)]} / ${await flying()}`);

  check('in the air again', await takeOff(), `${await plyOf(page)} ${await flying()}`);
  await sleep(250);
  await page.keyboard.press('7');
  check('another section while the piece is in the air: the address changes at once', await settles(async () => (await hash(page)) === '#/aspetto', 2000), await hash(page));
  await sleep(1500);
  check('…Aspetto has its own board, upright, with nothing of the flight on it', (await fenOf()) === preview && (await flying()) === 0 && (await page.locator('.stage .cb.cb-leant').count()) === 0, `${await fenOf()} / ${await flying()}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Rivedi in the demo, without an account', async () => {
  const { page, seen, context } = await openPage(browser);
  await page.goto(`${BASE}?demo#/rivedi`);
  check('demo: the sample games are there, and it says they are a sample', await settles(async () => (await rows(page).count()) > 5 && (await status(page)).startsWith('Demo:'), 8000), await status(page));
  const waitingOne = await page.locator('.row', { hasText: 'da analizzare' }).first().getAttribute('data-id');
  await page.locator(`.row[data-id="${waitingOne}"]`).evaluate((el) => el.click());
  await settles(() => review(page, waitingOne).isVisible(), 8000);
  check('demo: the engine analyses it here, by itself, in the same window', (await says(page, 'Stockfish analizza la partita, qui.')) && context.pages().length === 1, await words(page));
  check('demo: it ends, with the accuracy and the moments', await settles(async () => /La tua precisione/.test(await words(page)), 120_000), await words(page));
  check('demo: when it is over no engine is left', await settles(() => engines(page) === 0, 120_000), String(engines(page)));
  // Who is ahead on material, in words, where the zone has room for one more line.
  await page.goto(`${BASE}?demo#/rivedi/demo0002/65`);
  await settles(() => review(page, 'demo0002').isVisible(), 8000);
  const lead = await leadOn(page);
  const points = Math.abs(lead) === 1 ? '1 punto' : `${Math.abs(lead)} punti`;
  check('material: said in words from my side, counted on the pieces of the board', lead < 0 && (await settles(async () => (await page.locator('.facts [data-lead]').innerText()).trim() === `L’avversario è avanti di ${points} di materiale.`)), `${lead} ${await page.locator('.facts [data-lead]').innerText().catch(() => '')}`);
  await page.setViewportSize({ width: 1366, height: 768 });
  check('material: in a low zone the line gives way to the words of the move', await settles(async () => !(await page.locator('.facts [data-lead]').isVisible())));
  await page.setViewportSize({ width: 2560, height: 1080 });
  check('demo: nothing left the browser', seen.requests.every((url) => url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')), seen.requests.filter((url) => !url.startsWith(BASE)).slice(0, 3).join(' '));
  check('demo: the fake Lichess was never asked', fake.log.length === 0, String(fake.log.length));
  check('demo: no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('The name of an opening in the list is never cut, even beside a date with its year', async () => {
  // The second of January: every game but the two most recent is of another year, and its date says so.
  for (const [width, height] of [[1366, 768], [1745, 859], [2560, 1080], [1280, 720], [390, 844]]) {
    const { page, context } = await openPage(browser, { viewport: { width, height } });
    await page.clock.install({ time: new Date('2031-01-02T10:00:00') });
    await page.goto(`${BASE}?demo#/rivedi`);
    await settles(async () => (await rows(page).count()) > 5, 8000);
    const seen = await page.evaluate(() => {
      const list = [...document.querySelectorAll('.rows .row')];
      const cut = [];
      let twoLines = 0;
      for (const row of list) {
        const open = row.querySelector('.open');
        const box = open.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(open);
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
        if (lines.size > 1) twoLines++;
        const outside = [...range.getClientRects()].some((r) => r.right > box.right + 1 || r.bottom > box.bottom + 1);
        if (outside || open.scrollWidth > open.clientWidth + 1 || open.scrollHeight > open.clientHeight + 1 || box.bottom > row.getBoundingClientRect().bottom + 1) cut.push(open.textContent.trim());
      }
      return { rows: list.length, withYear: list.filter((row) => /\b20\d\d\b/.test(row.querySelector('.meta').textContent)).length, twoLines, cut };
    });
    check(`${width}x${height}: the dates carry the year`, seen.withYear > 5, JSON.stringify(seen));
    check(`${width}x${height}: every opening is read whole`, seen.cut.length === 0, seen.cut.join(' | '));
    if (width === 1366) check('1366x768: a long name goes on a second line', seen.twoLines > 0, JSON.stringify(seen));
    await context.close();
  }
});

await group('No text is covered in Rivedi, at any size', async () => {
  const { page, seen, context } = await openPage(browser, { reducedMotion: 'reduce' });
  await page.goto(`${BASE}?demo#/rivedi`);
  await settles(async () => (await rows(page).count()) > 3, 8000);
  const id = 'demo0002';
  await openGame(page, id);
  // With the moves Stockfish praises the screen is as full as it gets.
  check('covered: the praised moves are there', (await settled(page)) && /Geniale/.test(await beside(page)), await beside(page));
  const game = raw(id);
  const me = sideOfMe(game) === 'white' ? 0 : 1;
  const judged = game.analysis.flatMap((entry, i) => (entry.best && gradeAt(game.analysis, i) ? [i] : []));
  const mine = judged.filter((i) => i % 2 === me).at(-2);
  const theirs = judged.find((i) => i % 2 !== me);
  // `fits`: the words of the screen are all in view, with nothing to scroll.
  for (const [w, h, fits] of [[2560, 1080, true], [3440, 1440, true], [2560, 960, true], [1920, 1080, true], [1920, 810, true], [1720, 1080, true], [1600, 900, true], [1366, 768, true], [1280, 1080, true], [1280, 720, false], [1024, 768, false], [390, 844, true]]) {
    await page.setViewportSize({ width: w, height: h });
    const covered = [];
    const scrolls = [];
    const look = async (name) => {
      // The names under the line of the game follow the move a frame later.
      let found = [];
      await settles(async () => (found = await measureCovered(page)).length === 0, 1200);
      covered.push(...found.map((text) => `${name}: ${text}`));
      const more = await page.evaluate(() => {
        const el = document.querySelector('.review .words');
        return el ? el.scrollHeight - el.clientHeight : 0;
      });
      if (more > 1) scrolls.push(`${name} ${more}px`);
    };
    await openGame(page, id);
    await settles(async () => (await plyOf(page)) === -1);
    await look('summary');
    if (w === 1920) await page.screenshot({ path: `${SHOTS}/rivedi-riassunto-${w}x${h}.png` });
    for (const ply of [mine, theirs, 10]) {
      await openGame(page, id, ply + 1);
      await settles(async () => (await plyOf(page)) === ply);
      await look(`move ${ply + 1}`);
    }
    await openGame(page, id, mine + 1);
    await settles(async () => (await plyOf(page)) === mine);
    await page.getByRole('button', { name: 'Trova la mossa' }).click();
    await look('find');
    await page.getByRole('button', { name: 'Mostrala' }).click();
    await look('find, shown');
    await page.getByRole('button', { name: 'Torna alla partita' }).click();
    await page.getByRole('button', { name: 'Prova qui' }).click();
    await look('try here');
    await page.keyboard.press('Escape');
    await page.evaluate(() => (location.hash = '#/rivedi'));
    await settles(async () => (await rows(page).count()) > 3);
    await look('list');
    check(`covered ${w}×${h}: every text can be read`, covered.length === 0, covered.join(' | '));
    if (fits) check(`covered ${w}×${h}: and it is all in view`, scrolls.length === 0, scrolls.join(' | '));
  }
  check('covered: no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Sizes', async () => {
  for (const [w, h] of SIZES) {
    const { page, seen, context } = await openPage(browser, { viewport: { width: w, height: h } });
    await page.goto(`${BASE}?demo#/rivedi`);
    await settles(async () => (await rows(page).count()) > 3, 8000);
    await sleep(700);
    reportLayout('list', w, h, await measureLayout(page));
    const id = await rows(page).first().getAttribute('data-id');
    await openGame(page, id);
    await sleep(800);
    // A docked window gives the board what its width allows.
    const board = w / h > 2.2 ? 0.7 : 0.6;
    reportLayout('summary', w, h, await measureLayout(page), { board });
    await main(page).click();
    await settles(async () => (await plyOf(page)) >= 0);
    await sleep(1600);
    const layout = await measureLayout(page);
    reportLayout('move', w, h, layout, { board });
    if (w / h > 1.5) {
      const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1);
      check(`move ${w}×${h}: everything on one screen`, fits);
    }
    if ([2560, 1720, 1366, 390].includes(w) && [1080, 768, 844].includes(h)) await page.screenshot({ path: `${SHOTS}/rivedi-${w}x${h}.png`, fullPage: w < 500 });
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await context.close();
  }
});

await browser.close();
await app.close();
await fake.close();

console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
