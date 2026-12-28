<script lang="ts">
  /*
   * A line being studied: it is shown once, then I play my side and the other
   * side answers by itself. Beside it, the other answers the opponent could
   * have given, with the names the catalogue has for them.
   *
   * A move that is not the one of the line is never "wrong": the line plays
   * another one, and that is all that is said. When it is over the line takes
   * its place in the calendar of Allenati.
   */
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { moveNumber, toItalian } from '../../board/notation';
  import { deepest, italianName, keysOfLine, repliesFrom, START_KEY } from '../../openings/catalogue';
  import { library, openCatalogue } from '../../openings/library.svelte';
  import { COLOR_NAME, isMine, movesText, type Color } from '../../openings/lines';
  import { cardRest, positionAt, uciOf } from '../../openings/route';
  import { openShelf } from '../../openings/shelf.svelte';
  import { again, beginStudy, endSentence, playable, reply, showMove, study, tryMove, turn, watched } from '../../openings/study.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  interface Props {
    color: Color;
    /** The moves of the line, as an address writes them: `e2e4-c7c5`. */
    line: string;
    /** One of the lines that come back today: `onnext` leads to the one after. */
    review?: { at: number; of: number; onnext: () => void } | null;
  }
  let { color, line, review = null }: Props = $props();

  $effect(() => {
    void openCatalogue().catch(() => {});
    void openShelf();
  });
  $effect(() => {
    const side = color;
    const base = line.split('-').filter(Boolean);
    const seen = review !== null;
    untrack(() => void openShelf().then(() => beginStudy(side, base, seen)));
  });
  const run = $derived(study.run);
  const book = $derived(library.catalogue);
  const named = $derived(book && run ? deepest(book, keysOfLine(run.base)) : null);
  const name = $derived(named ? italianName(named) : '');

  /* ---------- the line is shown, one move at a time ---------- */
  const SHOW_EVERY = 700;
  let showPly = $state(0);
  $effect(() => {
    if (run?.phase !== 'watch') return;
    const moves = run.line.ucis.length;
    untrack(() => (showPly = 0));
    const timer = setInterval(() => {
      if (showPly >= moves) clearInterval(timer);
      else showPly++;
    }, SHOW_EVERY);
    return () => clearInterval(timer);
  });
  const shownAll = $derived(run?.phase === 'watch' && showPly >= run.line.ucis.length);

  /* ---------- the board ---------- */
  const onBoard = $derived(!run ? 0 : run.phase === 'asking' ? run.base.length : run.phase === 'watch' ? showPly : run.ply);
  const boardKey = $derived(run ? run.line.ucis.slice(0, onBoard).join(' ') : '');
  let shown: string | null = null;
  $effect(() => {
    const board = stage.board;
    const key = boardKey;
    const side = color;
    if (!board) return;
    untrack(() => {
      const to = key === '' ? [] : key.split(' ');
      const { fen, last } = positionAt(to);
      board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
      board.setOrientation(side);
      const before = shown === null ? null : shown === '' ? [] : shown.split(' ');
      const oneMore = before !== null && to.length === before.length + 1 && before.every((uci, i) => to[i] === uci);
      if (oneMore && last) void board.play(last, 'good', { brief: true });
      else if (shown !== key) board.setPosition(fen, last);
      shown = key;
      showLight({ type: 'ambient' });
    });
  });

  // The other side answers by itself, a moment after my move.
  const REPLY_AFTER = 520;
  $effect(() => {
    if (run?.phase !== 'play') return;
    void run.ply;
    if (untrack(turn) !== 'theirs') return;
    const timer = setTimeout(reply, REPLY_AFTER);
    return () => clearTimeout(timer);
  });

  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const now = study.run;
    if (!board || !now || turn() !== 'mine') return;
    const before = now.line.ucis.slice(0, now.ply);
    const { pos } = positionAt(before);
    if (!pos.isLegal(move)) return;
    const uci = uciOf(pos, move);
    // Another move goes back to its square by itself: nothing is played.
    if (now.line.ucis[now.ply] !== uci) {
      tryMove(uci);
      return;
    }
    shown = [...before, uci].join(' ');
    void board.play(move, 'good', { ...meta, brief: true });
    tryMove(uci);
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => (turn() === 'mine' ? color : null), onMove });
  });

  /* ---------- what is said ---------- */
  const sans = $derived(run?.line.sans ?? []);
  const said = (ply: number): string => `${ply % 2 === 0 ? moveNumber(ply + 1) : `${Math.floor(ply / 2) + 1}… `}${toItalian(sans[ply] ?? '')}`;
  const sentence = $derived.by(() => {
    if (!run) return '';
    if (run.phase === 'asking') return 'Chiedo a Lichess come prosegue la linea…';
    if (run.phase === 'watch') return shownAll ? 'Questa è la linea. Adesso tocca a te.' : 'Guarda la linea una volta. Poi tocca a te.';
    if (run.phase === 'done') return run.outcome && run.next ? endSentence(run.outcome, run.slips, run.next) : '';
    if (run.other) return 'In questa linea si gioca altro. Riprova, o fattela mostrare.';
    if (turn() === 'theirs') return run.ply === 0 ? 'Comincia l’avversario.' : 'Giusta.';
    return run.ply === 0 || isMine(run.ply - 1, run.color) ? 'Che cosa giochi?' : `L’avversario ha giocato ${said(run.ply - 1)}. E tu?`;
  });

  /* ---------- the other answers the opponent had ---------- */
  /** The last move of the other side on the board, in the play. */
  const theirs = $derived.by(() => {
    if (!run || (run.phase !== 'play' && run.phase !== 'done')) return -1;
    for (let ply = run.ply - 1; ply >= 0; ply--) if (!isMine(ply, run.color)) return ply;
    return -1;
  });
  const others = $derived.by(() => {
    if (!book || !run || theirs < 0) return [];
    const keys = keysOfLine(run.line.ucis.slice(0, theirs));
    const from = theirs === 0 ? START_KEY : keys.at(-1);
    if (from === undefined) return [];
    return repliesFrom(book, from)
      .filter((entry) => entry.uci !== run.line.ucis[theirs])
      .slice(0, 9);
  });

  const mineCount = $derived(run ? run.line.ucis.filter((_, ply) => isMine(ply, run.color)).length : 0);
  const mineDone = $derived(run ? run.line.ucis.slice(0, run.ply).filter((_, ply) => isMine(ply, run.color)).length : 0);
  const back = $derived(hrefFor('aperture', ...cardRest(named?.ucis ?? [])));
</script>

<section
  class="zone right study"
  aria-label="Studio di una linea"
  data-phase={run?.phase ?? 'none'}
  data-ply={run?.ply ?? 0}
  data-turn={run ? (turn() ?? '') : ''}
  data-line={run?.line.ucis.join('-') ?? ''}
  data-slips={run?.slips ?? 0}
  data-outcome={run?.outcome ?? ''}
  in:zoneIn
  out:zoneOut
>
  <div class="cols">
    <div class="near">
      <a class="b back" href={back}><Icon name="arrow-left" />Catalogo</a>

      <header>
        <h2 class="big" title={name || undefined}>{name || 'Una linea'}</h2>
        <p class="soft">
          Giochi col {COLOR_NAME[color]}{#if review}<span class="wide"> · {review.at + 1} di {review.of}</span>{/if}
        </p>
      </header>

      {#if run}
        {#if run.phase !== 'asking' && mineCount > 0}
          <div class="steps" role="img" aria-label={`${mineDone} mosse tue su ${mineCount}`}>
            {#each { length: mineCount } as _, i (i)}<i class={{ done: run.phase === 'done' || i < mineDone }}></i>{/each}
          </div>
        {/if}

        <p class="say" role="status">{sentence}</p>
        {#if run.short && run.phase !== 'asking'}<p class="soft short">{run.short}</p>{/if}

        <div class="acts">
          {#if run.phase === 'watch'}
            {#if playable()}
              <button type="button" class="b primary" onclick={watched}>Tocca a me</button>
            {:else}
              <p class="soft">Col {COLOR_NAME[color]} in questa linea non c’è ancora una mossa tua: scegline una più lunga dal catalogo, o studiala con l’altro colore.</p>
            {/if}
          {:else if run.phase === 'play'}
            <button type="button" class="b" disabled={turn() !== 'mine'} onclick={showMove}><Icon name="eye" />Mostrami la mossa</button>
          {:else if run.phase === 'done'}
            {#if review}
              <button type="button" class="b primary" onclick={review.onnext}>{review.at + 1 < review.of ? 'Avanti' : 'Fine'}</button>
            {:else}
              <a class="b primary" href={back}>Torna al catalogo</a>
            {/if}
            <button type="button" class="b" onclick={again}><Icon name="arrow-counter-clockwise" />Ancora una volta</button>
          {/if}
        </div>

        {#if onBoard > 0}
          <p class="moves narrow" aria-label="Le mosse fin qui">{movesText(sans.slice(0, onBoard))}</p>
        {/if}
      {:else}
        <p class="say" role="status">Questa linea non si può giocare: le sue mosse non sono legali.</p>
        <div class="acts"><a class="b primary" href={hrefFor('aperture')}>Torna al catalogo</a></div>
      {/if}
    </div>

    <div class="beside">
      {#if run && theirs >= 0}
        <h3>Al posto di <span class="narrow">{said(theirs)}</span> poteva giocare</h3>
        {#if others.length > 0}
          <ul class="alts">
            {#each others as other (other.uci)}
              <li>
                <a href={hrefFor('aperture', ...cardRest(other.opening.ucis))}>
                  <b class="narrow">{toItalian(other.san)}</b>
                  <span class="soft" title={italianName(other.opening)}>{italianName(other.opening)}</span>
                </a>
              </li>
            {/each}
          </ul>
          <p class="soft small">Le risposte che nel catalogo di Lichess hanno un nome, le più giocate dai maestri per prime.</p>
        {:else}
          <p class="soft">Qui nessun’altra risposta ha un nome.</p>
        {/if}
      {:else if run && run.phase !== 'asking'}
        <p class="soft hint">Quando l’avversario muove, qui compaiono le altre risposte che poteva dare.</p>
      {/if}
    </div>
  </div>
</section>

<style>
  .cols {
    display: flex;
    flex: 1 1 auto;
    gap: clamp(1.4rem, 4cqw, 4.5rem);
    min-width: 0;
    min-height: 0;
  }
  .near {
    display: flex;
    flex: 1 1 26rem;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s4);
    min-width: 0;
    max-width: 38rem;
  }
  .beside {
    display: flex;
    flex: 1 1 24rem;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    max-width: 36rem;
    padding-top: 5.2rem;
  }
  header {
    margin-top: var(--s5);
  }
  .big {
    display: -webkit-box;
    overflow: hidden;
    font-size: clamp(1.9rem, 2.35vw, 3.3rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
    text-wrap: balance;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }
  header p {
    margin-top: var(--s2);
    font-size: 1.1rem;
  }
  .steps {
    display: flex;
    gap: 0.35rem;
    width: min(100%, 22rem);
  }
  .steps i {
    flex: 1 1 0;
    height: 0.42rem;
    border-radius: 1rem;
    background: var(--fill-2);
  }
  .steps i.done {
    background: var(--board-light);
  }
  .say {
    min-height: 2.7em;
    max-width: 30ch;
    font-size: clamp(1.25rem, 1.5vw, 1.7rem);
    font-weight: 600;
    line-height: 1.3;
    text-wrap: balance;
  }
  .short {
    max-width: 44ch;
    text-wrap: pretty;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s3);
    min-height: 3.6rem;
  }
  .acts .primary {
    min-height: 3.6rem;
    padding: 0 1.6rem;
    border-radius: var(--r-main);
    font-size: 1.15rem;
    font-weight: 680;
    font-stretch: 108%;
  }
  .acts p {
    max-width: 44ch;
    text-wrap: pretty;
  }
  .moves {
    max-width: 44ch;
    font-size: 1.2rem;
    line-height: 1.5;
    color: var(--soft);
  }
  h3 {
    margin-bottom: var(--s3);
    font-size: 1.35rem;
    font-weight: 640;
    line-height: 1.25;
  }
  .alts {
    margin: 0;
    padding: 0;
    overflow-y: auto;
    border-top: 1px solid var(--line);
    list-style: none;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .alts a {
    display: grid;
    grid-template-columns: 5rem minmax(0, 1fr);
    align-items: baseline;
    min-height: var(--hit);
    padding: 0.75rem 0.3rem;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    text-decoration: none;
  }
  .alts a:hover {
    background: color-mix(in oklab, var(--ink), transparent 97%);
  }
  .alts b {
    font-size: 1.5rem;
    font-weight: 660;
  }
  .alts span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .small {
    margin-top: var(--s3);
    font-size: max(13px, 0.9rem);
    line-height: 1.4;
    text-wrap: pretty;
  }
  .hint {
    max-width: 34ch;
    text-wrap: pretty;
  }

  @container (max-width: 52rem) {
    .cols {
      flex-direction: column;
      overflow-y: auto;
    }
    .near,
    .beside {
      flex: none;
      max-width: none;
    }
    .beside {
      padding-top: 0;
    }
    header {
      margin-top: var(--s2);
    }
  }
</style>
