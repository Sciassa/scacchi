<script lang="ts">
  /*
   * Training the repertoire: the app plays the other side's moves, I answer.
   * A move is right when it is the one in my repertoire: nothing here says
   * whether it is a good move, only whether it is the one I wrote down.
   */
  import { INITIAL_FEN } from 'chessops/fen';
  import type { NormalMove } from 'chessops/types';
  import { parseUci } from 'chessops/util';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { motion } from '../../board/motion';
  import { moveNumber, toItalian } from '../../board/notation';
  import { books, linesOf, openBooks, refresh } from '../../openings/book.svelte';
  import { afterLine, isMine, nextDue, planDrill } from '../../openings/drill';
  import { COLOR_NAME, continuations, movesText, type Color, type Line } from '../../openings/repertoire';
  import { positionAt, restOf, uciOf } from '../../openings/route';
  import { beginDrill, closeLine, drill } from '../../openings/session.svelte';
  import { inDays, INTERVALS, todayIs } from '../../train/schedule';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  let { color }: { color: Color } = $props();

  const book = $derived(books[color]);
  const lines = $derived(linesOf(color));
  const back = $derived(hrefFor('aperture', ...restOf(color, [])));

  /* ---------- the run ---------- */
  let started = $state(false);
  $effect(() => {
    void openBooks().then(() => {
      // A run of this colour half done is found where it was.
      if (drill.color !== color || drill.finished || drill.lines.length === 0) beginDrill(color);
      started = true;
      void refresh(color);
    });
  });
  const line = $derived(started && drill.color === color ? drill.current : null);
  const plan = $derived(planDrill(lines, book.progress, color, todayIs()));
  const comesBack = $derived(nextDue(lines, book.progress, todayIs()));

  /* ---------- the line on the board ---------- */
  let ply = $state(0);
  let wrong = $state(false);
  let helped = $state(false);
  let over = $state(false);
  let said = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const myTurn = $derived(line !== null && !over && ply < line.ucis.length && isMine(ply, color));

  function step(of: Line, at: number): void {
    clearTimeout(timer);
    const board = stage.board;
    if (!board) return;
    if (at >= of.ucis.length) {
      over = true;
      const outcome = helped ? 'helped' : wrong ? 'wrong' : 'right';
      // When it comes back is read from the calendar, not promised by heart.
      const then = afterLine(book.progress[of.id], outcome, todayIs());
      const back = then.learned ? '' : ` Torna ${inDays(then.due, todayIs())}.`;
      said = outcome === 'right' ? `Tutta giusta.${back}` : outcome === 'wrong' ? back.trim() : `Con aiuto.${back}`;
      // Right at the first try: on to the next by itself. Otherwise I say when.
      if (outcome === 'right') timer = setTimeout(next, motion.calm ? 0 : 900);
      return;
    }
    if (isMine(at, color)) return;
    timer = setTimeout(
      () => {
        const move = parseUci(of.ucis[at]!) as NormalMove;
        void board.play(move, 'good', { brief: true });
        ply = at + 1;
        step(of, at + 1);
      },
      motion.calm ? 0 : 480,
    );
  }

  function next(): void {
    clearTimeout(timer);
    closeLine(helped ? 'helped' : wrong ? 'wrong' : 'right');
  }

  $effect(() => {
    const board = stage.board;
    const of = line;
    if (!board) return;
    untrack(() => {
      clearTimeout(timer);
      board.host.setAttribute('aria-label', 'Scacchiera del repertorio');
      board.setOrientation(color);
      board.setPosition(INITIAL_FEN);
      showLight({ type: 'ambient' });
      ply = 0;
      wrong = false;
      helped = false;
      over = false;
      said = '';
      if (of) step(of, 0);
    });
    return () => clearTimeout(timer);
  });

  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const of = line;
    if (!board || !of || !myTurn) return;
    const { pos, fen, last } = positionAt(of.ucis.slice(0, ply));
    if (!pos.isLegal(move)) return;
    const uci = uciOf(pos, move);
    if (uci === of.ucis[ply]) {
      said = '';
      void board.play(move, 'good', { ...meta, brief: true });
      ply += 1;
      step(of, ply);
    } else if (continuations(lines, of.ucis.slice(0, ply)).includes(uci)) {
      // Another move of my own repertoire: not an error, but not this line.
      board.setPosition(fen, last);
      said = 'Anche questa è nel tuo repertorio. Qui però alleno un’altra linea.';
    } else {
      wrong = true;
      board.wrong(move);
      said = 'Nel tuo repertorio qui c’è un’altra mossa.';
    }
  }

  $effect(() => {
    const board = stage.board;
    if (!board || !myTurn) return;
    return attachInput(board, { movable: () => color, onMove });
  });

  function show(): void {
    const board = stage.board;
    const of = line;
    if (!board || !of || !myTurn) return;
    helped = true;
    const san = toItalian(of.sans[ply]!);
    said = `Nel repertorio c’è ${moveNumber(ply + 1)}${san}.`;
    void board.play(parseUci(of.ucis[ply]!) as NormalMove, 'good', { brief: true });
    ply += 1;
    step(of, ply);
  }

  function onkeydown(e: KeyboardEvent): void {
    if (e.key !== 'Enter' || !over || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('button, a, .cb')) return;
    e.preventDefault();
    next();
  }

  const right = $derived(drill.done.filter((entry) => entry.outcome === 'right').length);
  /** The lines of this run that the calendar brings back tomorrow. */
  const again = $derived(
    drill.done.filter((entry) => {
      const p = book.progress[entry.line.id];
      return p !== undefined && !p.learned && p.due === todayIs() + 1;
    }).length,
  );
</script>

<svelte:window {onkeydown} />

<section class="zone left drill" aria-label="A che punto sei" in:zoneIn out:zoneOut>
  <a class="quiet back" href={back}><Icon name="arrow-left" />Aperture</a>
  {#if started && drill.lines.length > 0}
    <p class="count" aria-label={`Linea ${Math.min(drill.done.length + 1, drill.lines.length)} di ${drill.lines.length}`}>
      <b class="wide">{Math.min(drill.done.length + 1, drill.lines.length)}</b><span class="soft">di {drill.lines.length}</span>
    </p>
    <ol class="ticks" aria-hidden="true">
      {#each drill.lines as entry, i (entry.id)}
        <li class={[drill.done[i]?.outcome, { now: i === drill.done.length }]}></li>
      {/each}
    </ol>
  {/if}
</section>

<section class="zone right drill" aria-label="Il repertorio" data-drill={!started || book.state === 'loading' ? 'loading' : drill.finished ? 'finished' : line ? (over ? 'over' : myTurn ? 'mine' : 'theirs') : 'empty'} data-ply={ply} in:zoneIn out:zoneOut>
  <div class="info" aria-live="polite">
    {#if !started || book.state === 'loading'}
      <p class="soft">Leggo il repertorio…</p>
    {:else if drill.finished}
      <p class="soft kind">Il repertorio del {COLOR_NAME[color]}</p>
      <h2 class="big wide">{right} su {drill.done.length}.</h2>
      <p class="then">
        {again === 0 ? 'Domani non torna nessuna linea.' : again === 1 ? 'Torna domani 1 linea.' : `Tornano domani ${again} linee.`}
      </p>
      <a class="b primary main" href={hrefFor('gioca')}>Gioca</a>
      <a class="quiet" href={back}><Icon name="tree-structure" />Torna alle aperture</a>
    {:else if line}
      <p class="soft kind">Il repertorio del {COLOR_NAME[color]}</p>
      <h2 class="big">{over ? said : myTurn ? 'Tocca a te.' : 'Guarda.'}</h2>
      <p class="moves narrow" aria-label="Le mosse fin qui">{ply === 0 ? '…' : movesText(line.sans.slice(0, ply))}</p>
      <p class="said">{over ? '' : said}</p>
      {#if over}
        <button type="button" class="b primary main" onclick={next}>Avanti</button>
      {:else}
        <button type="button" class="quiet" disabled={!myTurn} onclick={show}><Icon name="eye" />Mostrami la mossa</button>
      {/if}
    {:else if lines.length === 0}
      <h2 class="big">Il repertorio del {COLOR_NAME[color]} è vuoto.</h2>
      <p class="then">Dalle aperture, gioca una linea e aggiungila: poi la alleni qui.</p>
      <a class="b primary main" href={back}>Vai alle aperture</a>
    {:else}
      <h2 class="big">Niente da ripassare, oggi.</h2>
      <p class="then">
        Tornano solo le linee che sbagli, dopo {INTERVALS.slice(0, -1).join(', ')} e {INTERVALS.at(-1)} giorni.{comesBack !== null ? ` La prossima ${inDays(comesBack, todayIs())}.` : ''}
      </p>
      <button type="button" class="b primary main" onclick={() => beginDrill(color, true)}>{lines.length === 1 ? 'Ripassa la linea' : `Ripassa tutte le ${lines.length} linee`}</button>
      <a class="quiet" href={back}><Icon name="tree-structure" />Torna alle aperture</a>
    {/if}
    {#if started && plan.due.length > 0 && !line && !drill.finished}
      <p class="soft">In scadenza: {plan.due.length}.</p>
    {/if}
  </div>
</section>

<style>
  .drill {
    gap: var(--s4);
  }
  .left.drill {
    align-items: flex-end;
    text-align: right;
  }
  .back {
    align-self: flex-start;
  }
  .count {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    margin-top: auto;
    line-height: 1;
  }
  .count b {
    font-size: clamp(3rem, 30cqw, 6.4rem);
    font-weight: 760;
  }
  .count span {
    font-size: 1.2rem;
  }
  .ticks {
    display: flex;
    gap: 3px;
    width: min(100%, 17rem);
    margin: 0 0 auto;
    padding: 0;
    list-style: none;
  }
  .ticks li {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--ink);
    opacity: 0.16;
  }
  .ticks .right {
    background: var(--board-light);
    opacity: 1;
  }
  .ticks .wrong,
  .ticks .helped {
    opacity: 0.5;
  }
  .ticks .now {
    opacity: 0.9;
  }
  .info {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: var(--s3);
    max-width: 27rem;
  }
  .kind {
    font-size: 1.05rem;
  }
  .big {
    font-size: clamp(2rem, 13cqw, 3.5rem);
    font-weight: 720;
    line-height: 1.03;
    text-wrap: balance;
  }
  .big.wide {
    font-size: clamp(2.6rem, 17cqw, 5.4rem);
  }
  .then {
    max-width: 30ch;
    font-size: 1.3rem;
    line-height: 1.3;
    text-wrap: pretty;
  }
  .moves {
    min-height: 3em;
    max-width: 30ch;
    font-size: 1.3rem;
    line-height: 1.5;
  }
  .said {
    min-height: 2.9em;
    max-width: 30ch;
    font-size: 1.1rem;
    font-weight: 560;
    line-height: 1.3;
  }
  .b.main {
    margin-top: var(--s4);
    max-width: 19rem;
  }

  :global(.narrow-layout) .left.drill {
    align-items: flex-start;
    padding-bottom: 0;
    text-align: left;
  }
  :global(.narrow-layout) .count {
    margin-top: 0;
  }
  :global(.narrow-layout) .count b {
    font-size: 2.4rem;
  }
  :global(.narrow-layout) .said,
  :global(.narrow-layout) .moves {
    min-height: 0;
  }
</style>
