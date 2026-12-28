<script lang="ts">
  /*
   * A line being studied. First I go through it at my own pace: it stands
   * still on its first move, and the keys, the controls or a click on a move
   * take me along it; «Fai scorrere» plays it. Beside each move, what can be
   * said of it without asking anybody: the name of the position, how often
   * the masters went that way, the other moves that have a name; below, the
   * ideas of the opening where there are sources for them.
   *
   * Then I play my side and the other side answers by itself. A move that is
   * not the one of the line is never "wrong": the line plays another one,
   * and that is all that is said. While I play I can look back at the moves
   * already made, never at the ones still to come. When it is over the line
   * takes its place in the calendar of Allenati.
   */
  import type { NormalMove } from 'chessops/types';
  import { tick, untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { moveNumber, toItalian } from '../../board/notation';
  import { mastersHeld } from '../../openings/ask.svelte';
  import { deepest, italianName, keysOfLine, namedAt, repliesFrom, START_KEY } from '../../openings/catalogue';
  import { gamesText, total } from '../../openings/explorer';
  import { loadIdeas, type Ideas } from '../../openings/ideas';
  import { library, openCatalogue } from '../../openings/library.svelte';
  import { COLOR_NAME, isMine, type Color } from '../../openings/lines';
  import { cardRest, positionAt, uciOf } from '../../openings/route';
  import { openShelf } from '../../openings/shelf.svelte';
  import { again, beginStudy, endSentence, lookAt, onBoard, playable, reach, reply, rewatch, showMove, study, tryMove, turn, watched } from '../../openings/study.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { navKey, stepTo } from '../../ui/keys';
  import { showLight } from '../../ui/light.svelte';
  import Waiting from '../../ui/Waiting.svelte';
  import { paced } from '../../ui/pace.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import Transport from '../../ui/Transport.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import IdeaText from './IdeaText.svelte';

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

  /** How many moves are on the board, and how far it may go. */
  const at = $derived(run ? onBoard() : 0);
  const far = $derived(run ? reach() : 0);
  /** The line is only looked at: every move of it can be reached. */
  const free = $derived(run?.phase === 'watch' || run?.phase === 'done');
  /** In the play: a move already made is on the board, not the one to make. */
  const lookingBack = $derived(run?.phase === 'play' && run.back !== null);

  /* ---------- «Fai scorrere»: the line plays by itself, when asked ---------- */
  const SHOW_EVERY = 700;
  let playing = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function pause(): void {
    clearTimeout(timer);
    playing = false;
  }
  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!playing || !free) return pause();
      lookAt(onBoard() + 1);
      if (onBoard() >= reach()) return pause();
      schedule();
    }, paced(SHOW_EVERY));
  }
  function toggle(): void {
    if (playing) return pause();
    if (!free) return;
    // From the end, playing means once more from the start.
    if (onBoard() >= reach()) lookAt(0);
    playing = true;
    schedule();
  }
  /** By hand: every step is a pause. */
  function step(to: number): void {
    pause();
    lookAt(to);
  }
  // Another phase, another line: nothing goes on playing.
  $effect(() => {
    void run?.phase;
    void line;
    return pause;
  });

  /* ---------- the board ---------- */
  // What I draw with the right button stays with its position for as long as I study this line.
  $effect(() => stage.board?.rememberShapes());
  const boardKey = $derived(run ? run.line.ucis.slice(0, at).join(' ') : '');
  let shown: string | null = null;
  /** A key held down: the positions go by without an animation each. */
  let quick = false;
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
      if (oneMore && last && !quick) void board.play(last, 'good', { brief: true });
      else if (shown !== key) board.setPosition(fen, last);
      shown = key;
      quick = false;
      showLight({ type: 'ambient' });
    });
  });

  // The other side answers by itself, a moment after my move: not while I look back.
  const REPLY_AFTER = 520;
  $effect(() => {
    if (run?.phase !== 'play') return;
    void run.ply;
    void run.back;
    if (untrack(turn) !== 'theirs') return;
    const waiting = setTimeout(reply, paced(REPLY_AFTER));
    return () => clearTimeout(waiting);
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
    const detach = attachInput(board, { movable: () => (turn() === 'mine' ? color : null), onMove });
    // While I look back in the play, the first touch on the board brings the line back and plays nothing.
    const onTouch = (e: PointerEvent): void => {
      const now = study.run;
      if (!now || now.phase !== 'play' || now.back === null || e.button !== 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      lookAt(now.ply);
    };
    board.host.addEventListener('pointerdown', onTouch, true);
    return () => {
      detach();
      board.host.removeEventListener('pointerdown', onTouch, true);
    };
  });

  function onkeydown(e: KeyboardEvent): void {
    const now = study.run;
    if (!now || now.phase === 'asking') return;
    const key = navKey(e);
    if (!key || key.second) return;
    if (key.step === 'toggle') {
      if (!free) return;
      e.preventDefault();
      return toggle();
    }
    e.preventDefault();
    quick = key.held;
    const to = stepTo(key.step, onBoard(), 0, reach());
    if (to === onBoard()) quick = false;
    step(to);
  }

  /* ---------- what is said ---------- */
  const sans = $derived(run?.line.sans ?? []);
  const said = (ply: number): string => `${ply % 2 === 0 ? moveNumber(ply + 1) : `${Math.floor(ply / 2) + 1}… `}${toItalian(sans[ply] ?? '')}`;
  const sentence = $derived.by(() => {
    if (!run) return '';
    if (run.phase === 'asking') return 'Chiedo a Lichess come prosegue la linea…';
    if (run.phase === 'watch') return 'Scorri la linea quanto vuoi. Poi tocca a te.';
    if (run.phase === 'done') return run.outcome && run.next ? endSentence(run.outcome, run.slips, run.next) : '';
    if (run.back !== null) return run.back === 0 ? 'La posizione iniziale. La linea ti aspetta dov’era.' : `Stai riguardando ${said(run.back - 1)}. La linea ti aspetta dov’era.`;
    if (run.other) return 'In questa linea si gioca altro. Riprova, o fattela mostrare.';
    if (turn() === 'theirs') return run.ply === 0 ? 'Comincia l’avversario.' : 'Giusta.';
    return run.ply === 0 || isMine(run.ply - 1, run.color) ? 'Che cosa giochi?' : `L’avversario ha giocato ${said(run.ply - 1)}. E tu?`;
  });

  /** The moves that can be read: the whole line while it is looked at, in the play only the ones made. */
  const listed = $derived(run ? sans.slice(0, run.phase === 'asking' ? run.base.length : far) : []);
  let list = $state<HTMLOListElement>();
  $effect(() => {
    void at;
    void listed.length;
    const el = list;
    if (!el) return;
    void tick().then(() => {
      const here = el.querySelector<HTMLElement>('.on');
      if (!here) return void (el.scrollTop = 0);
      const top = here.offsetTop;
      if (top < el.scrollTop || top + here.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, top - (el.clientHeight - here.offsetHeight) / 2);
    });
  });

  /* ---------- beside: what is known of the move on the board ---------- */
  /**
   * The move the right column speaks of: the one on the board while the line
   * is looked at; in the play the last move of the other side, so that
   * nothing is said of a move of mine before I have found it.
   */
  const told = $derived.by(() => {
    if (!run || run.phase === 'asking') return -1;
    if (run.phase !== 'play') return at - 1;
    for (let ply = at - 1; ply >= 0; ply--) if (!isMine(ply, run.color)) return ply;
    return -1;
  });
  const keys = $derived(run ? keysOfLine(run.line.ucis) : []);
  /** The name of the position after that move, when the catalogue has one for it. */
  const position = $derived(book && told >= 0 && keys[told] !== undefined ? namedAt(book, keys[told]!) : null);
  /**
   * How many games of the masters went through that move, where it is known
   * already: counted by Lichess for the catalogue, or in an answer of its
   * explorer that this visit has asked. Nobody is asked for this.
   */
  const masters = $derived.by((): number | null => {
    if (!run || told < 0) return null;
    const held = mastersHeld(run.line.ucis.slice(0, told))?.moves.find((move) => move.uci === run.line.ucis[told]);
    if (held) return total(held);
    return position?.masters ?? null;
  });
  const others = $derived.by(() => {
    if (!book || !run || told < 0) return [];
    const from = told === 0 ? START_KEY : keys[told - 1];
    if (from === undefined) return [];
    return repliesFrom(book, from)
      .filter((entry) => entry.uci !== run.line.ucis[told])
      .slice(0, free ? 6 : 9);
  });

  let ideas = $state.raw<Ideas | null>(null);
  $effect(() => {
    void loadIdeas().then(
      (loaded) => (ideas = loaded),
      () => {},
    );
  });
  /** Only while the line is looked at: in the play they would say the moves I am looking for. */
  const idea = $derived(free && named ? (ideas?.[named.family] ?? null) : null);

  const mineCount = $derived(run ? run.line.ucis.filter((_, ply) => isMine(ply, run.color)).length : 0);
  const mineDone = $derived(run ? run.line.ucis.slice(0, run.ply).filter((_, ply) => isMine(ply, run.color)).length : 0);
  const back = $derived(hrefFor('aperture', ...cardRest(named?.ucis ?? [])));
</script>

<svelte:window {onkeydown} />

<section
  class="zone right study"
  aria-label="Studio di una linea"
  data-phase={run?.phase ?? 'none'}
  data-ply={run?.ply ?? 0}
  data-at={at}
  data-playing={playing}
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
        {#if run.phase === 'play' && mineCount > 0}
          <div class="steps" role="img" aria-label={`${mineDone} mosse tue su ${mineCount}`}>
            {#each { length: mineCount } as _, i (i)}<i class={{ done: i < mineDone }}></i>{/each}
          </div>
        {/if}

        <p class="say" role="status">{sentence}</p>
        {#if run?.phase === 'asking'}<Waiting purpose="openings" what="il seguito della linea" />{/if}
        {#if run.short && run.phase !== 'asking'}<p class="soft short">{run.short}</p>{/if}

        <div class="acts">
          {#if run.phase === 'watch'}
            {#if playable()}
              <button type="button" class="b primary" onclick={watched}>Tocca a me</button>
            {:else}
              <p class="soft">Col {COLOR_NAME[color]} in questa linea non c’è ancora una mossa tua: scegline una più lunga dal catalogo, o studiala con l’altro colore.</p>
            {/if}
          {:else if run.phase === 'play'}
            {#if lookingBack}
              <button type="button" class="b primary" onclick={() => lookAt(run.ply)}><Icon name="arrow-u-up-left" />Torna alla linea</button>
            {:else}
              <button type="button" class="b" disabled={turn() !== 'mine'} onclick={showMove}><Icon name="eye" />Mostrami la mossa</button>
            {/if}
            <button type="button" class="quiet" onclick={rewatch}><Icon name="arrow-counter-clockwise" />Riguarda la linea</button>
          {:else if run.phase === 'done'}
            {#if review}
              <button type="button" class="b primary" onclick={review.onnext}>{review.at + 1 < review.of ? 'Avanti' : 'Fine'}</button>
            {:else}
              <a class="b primary" href={back}>Torna al catalogo</a>
            {/if}
            <button type="button" class="b" onclick={again}><Icon name="arrow-counter-clockwise" />Ancora una volta</button>
          {/if}
        </div>

        {#if run.phase !== 'asking'}
          {#if free}
            <Transport label="Le mosse della linea" canBack={at > 0} canForward={at < far} onback={() => step(at - 1)} onforward={() => step(at + 1)} ontoggle={toggle} {playing} play={at >= far ? 'Fai scorrere di nuovo' : 'Fai scorrere'} />
          {:else}
            <Transport label="Le mosse già fatte" canBack={at > 0} canForward={at < far} onback={() => step(at - 1)} onforward={() => step(at + 1)} />
          {/if}
        {/if}

        {#if listed.length > 0}
          <ol class="moves narrow" bind:this={list} aria-label={free ? 'Le mosse della linea' : 'Le mosse fin qui'}>
            {#each listed as san, i (i)}
              <li>
                <button type="button" class={{ on: i === at - 1 }} aria-current={i === at - 1 ? 'step' : undefined} disabled={run.phase === 'asking'} onclick={() => step(i + 1)}>
                  {#if i % 2 === 0}<span class="n">{moveNumber(i + 1)}</span>{/if}{toItalian(san)}
                </button>
              </li>
            {/each}
          </ol>
        {/if}
      {:else}
        <p class="say" role="status">Questa linea non si può giocare: le sue mosse non sono legali.</p>
        <div class="acts"><a class="b primary" href={hrefFor('aperture')}>Torna al catalogo</a></div>
      {/if}
    </div>

    <div class="beside" data-told={told}>
      {#if run && told >= 0}
        <div class="told">
          <p class="which narrow">{said(told)}</p>
          {#if position}<p class="pos" title={italianName(position)}>{italianName(position)}</p>{/if}
          {#if masters !== null && free}<p class="soft count">I maestri l’hanno giocata in <span class="wide">{gamesText(masters)}</span>, secondo Lichess.</p>{/if}
        </div>
        <h3>{free ? 'Al suo posto si gioca anche' : 'Al suo posto poteva giocare'}</h3>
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
          <p class="soft small">Le mosse che nel catalogo di Lichess hanno un nome, le più giocate dai maestri per prime.</p>
        {:else}
          <p class="soft">Qui nessun’altra mossa ha un nome.</p>
        {/if}
      {:else if run && run.phase === 'play'}
        <p class="soft hint">Quando l’avversario muove, qui compaiono le altre risposte che poteva dare.</p>
      {:else if run && free}
        <p class="soft hint">La posizione iniziale. Vai avanti di una mossa: qui compare ciò che si sa di lei.</p>
      {/if}
      {#if idea}
        <div class="ideas-of">
          <h3>Le idee</h3>
          <IdeaText {idea} />
        </div>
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
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  /* The move the column speaks of, the name its position has, and how often the masters went there. */
  .told {
    display: flex;
    flex-direction: column;
    gap: var(--s1);
    min-height: 6.4rem;
    margin-bottom: var(--s4);
  }
  .which {
    font-size: 2.1rem;
    font-weight: 700;
    line-height: 1.1;
  }
  .pos {
    overflow: hidden;
    font-size: 1.2rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    font-size: 1rem;
  }
  .ideas-of {
    margin-top: var(--s5);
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
  /* The whole line, each move a button: it wraps, and scrolls only if it is longer than its room. */
  .moves {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.15rem;
    max-width: 44ch;
    max-height: 9rem;
    margin: 0 -0.45rem;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    font-size: 1.2rem;
    scrollbar-width: thin;
  }
  .moves button {
    min-height: 2.2rem;
    padding: 0 0.45rem;
    border-radius: 0.5rem;
    color: var(--soft);
    font-weight: 540;
  }
  .moves button:hover:enabled {
    color: var(--ink);
  }
  .moves button.on {
    color: var(--ink);
    font-weight: 780;
  }
  .moves .n {
    margin-right: 0.15em;
  }
  h3 {
    margin-bottom: var(--s3);
    font-size: 1.35rem;
    font-weight: 640;
    line-height: 1.25;
  }
  .alts {
    flex: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
    list-style: none;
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
