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
  import { follow } from '../../ui/follow';
  import { more } from '../../ui/more';
  import type { NormalMove } from 'chessops/types';
  import { parseUci } from 'chessops/util';
  import { tick, untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { moveNumber, toItalian } from '../../board/notation';
  import { mastersHeld } from '../../openings/ask.svelte';
  import { deepest, italianName, keysOfLine, namedAt, repliesFrom, START_KEY } from '../../openings/catalogue';
  import { gamesText, total } from '../../openings/explorer';
  import { loadIdeas, type Idea, type Ideas } from '../../openings/ideas';
  import { library, openCatalogue } from '../../openings/library.svelte';
  import { COLOR_NAME, isMine, type Color } from '../../openings/lines';
  import { cardRest, positionAt, uciOf } from '../../openings/route';
  import { openShelf } from '../../openings/shelf.svelte';
  import { again, align, beginStudy, endSentence, lookAt, onBoard, playable, reach, reply, rewatch, showMove, study, tryMove, turn, watched } from '../../openings/study.svelte';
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
    /** The line is studied as it is, without asking how it goes on: the lines of a course, and the ones learned in one. */
    exact?: boolean;
    /*
     * A step of a course (`Learn.svelte`). Plain values, one by one: an object
     * made again at every step would look like another line to who reads it.
     */
    /** Where «back» leads, and what it says: with it the screen is a step of a course. */
    backHref?: string;
    backLabel?: string;
    /** The name of the step, and what is said above and below it. */
    title?: string;
    over?: string;
    sub?: string;
    /** Played at once, without being looked at first. */
    play?: boolean;
    /** How many moves are on the board when the line is first shown. */
    from?: number;
    /** No place in the calendar: a mistake seen once. */
    loose?: boolean;
    /** The opening the line is studied for. */
    family?: string;
    /** A move that is not the one of the line is shown, and then I play it. */
    teach?: boolean;
    /** Said beside the board while the line is looked at: the texts of the opening, or what the step is about. */
    idea?: Idea | null;
    note?: string;
    /** What the main button says while the line is looked at, and what it does instead of «Tocca a me». */
    watchLabel?: string;
    onwatched?: (() => void) | null;
    /** The line was played to its end. */
    ondone?: (() => void) | null;
    /** Where the main button leads then. */
    nextLabel?: string;
    nextHref?: string;
  }
  let {
    color,
    line,
    review = null,
    exact = false,
    backHref = '',
    backLabel = '',
    title = '',
    over = '',
    sub = '',
    play = false,
    from = 1,
    loose = false,
    family = '',
    teach = false,
    idea: told = null,
    note = '',
    watchLabel = '',
    onwatched = null,
    ondone = null,
    nextLabel = '',
    nextHref = '',
  }: Props = $props();
  /** A step of a course: nothing of the catalogue beside it, and the way back is the course. */
  const course = $derived(backHref !== '');

  $effect(() => {
    void openCatalogue().catch(() => {});
    void openShelf();
  });
  $effect(() => {
    const side = color;
    const base = line.split('-').filter(Boolean);
    const seen = review !== null || play;
    const options = { exact, from, loose, ...(family ? { family } : {}) };
    const step = backHref !== '';
    untrack(
      () =>
        void openShelf().then(() => {
          beginStudy(side, base, seen, options);
          // From «L'idea» to «Gioca le prime mosse» the line is the same: it goes from being looked at to being played.
          if (step) align(seen);
        }),
    );
  });
  // The step is done when the line has been played to its end, however it went.
  $effect(() => {
    if (study.run?.phase !== 'done' || !ondone) return;
    untrack(ondone);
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
    endShow();
    lookAt(to);
  }

  /* ---------- «ti faccio vedere la mossa»: the move of the line is played, taken back, and then it is mine to play ---------- */
  const SHOW_FOR = 1100;
  let showing = $state(false);
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  function endShow(): void {
    if (!showing) return;
    clearTimeout(showTimer);
    showing = false;
    const board = stage.board;
    const now = study.run;
    if (!board || !now) return;
    const before = now.line.ucis.slice(0, onBoard());
    const { fen, last } = positionAt(before);
    board.setPosition(fen, last);
    shown = before.join(' ');
  }
  function show(now: NonNullable<typeof study.run>): void {
    const board = stage.board;
    const right = parseUci(now.line.ucis[now.ply] ?? '');
    if (!board || !right || !('from' in right)) return;
    showing = true;
    // Whatever the board shows next, it is not this.
    shown = null;
    void board.play(right, 'good', { brief: true });
    showTimer = setTimeout(endShow, paced(SHOW_FOR));
  }
  $effect(() => () => clearTimeout(showTimer));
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
      clearTimeout(showTimer);
      showing = false;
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
      if (teach) show(now);
      return;
    }
    shown = [...before, uci].join(' ');
    void board.play(move, 'good', { ...meta, brief: true });
    tryMove(uci);
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    const detach = attachInput(board, { movable: () => (turn() === 'mine' && !showing ? color : null), onMove });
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
  const said = (ply: number): string => `${moveNumber(ply + 1)}${toItalian(sans[ply] ?? '')}`;
  const sentence = $derived.by(() => {
    if (!run) return '';
    if (run.phase === 'asking') return 'Chiedo a Lichess come prosegue la linea…';
    if (run.phase === 'watch') return onwatched ? 'Scorri le mosse al tuo ritmo, avanti e indietro.' : 'Scorri la linea quanto vuoi. Poi tocca a te.';
    if (run.phase === 'done') {
      if (run.outcome && run.next) return endSentence(run.outcome, run.slips, run.next);
      return run.slips > 0 ? 'Fatta. La prossima volta verrà meglio.' : 'Fatta, senza errori.';
    }
    if (run.back !== null) return run.back === 0 ? 'La posizione iniziale. La linea ti aspetta dov’era.' : `Stai riguardando ${said(run.back - 1)}. La linea ti aspetta dov’era.`;
    if (run.other) return teach ? `Qui si gioca ${said(run.ply)}. Guardala, poi falla tu.` : 'In questa linea si gioca altro. Riprova, o fattela mostrare.';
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
  const spoken = $derived.by(() => {
    if (!run || run.phase === 'asking') return -1;
    if (run.phase !== 'play') return at - 1;
    for (let ply = at - 1; ply >= 0; ply--) if (!isMine(ply, run.color)) return ply;
    return -1;
  });
  const keys = $derived(run ? keysOfLine(run.line.ucis) : []);
  /** The name of the position after that move, when the catalogue has one for it. */
  const position = $derived(book && spoken >= 0 && keys[spoken] !== undefined ? namedAt(book, keys[spoken]!) : null);
  /**
   * How many games of the masters went through that move, where it is known
   * already: counted by Lichess for the catalogue, or in an answer of its
   * explorer that this visit has asked. Nobody is asked for this.
   */
  const masters = $derived.by((): number | null => {
    if (!run || spoken < 0) return null;
    const held = mastersHeld(run.line.ucis.slice(0, spoken))?.moves.find((move) => move.uci === run.line.ucis[spoken]);
    if (held) return total(held);
    return position?.masters ?? null;
  });
  const others = $derived.by(() => {
    if (!book || !run || spoken < 0) return [];
    const from = spoken === 0 ? START_KEY : keys[spoken - 1];
    if (from === undefined) return [];
    return repliesFrom(book, from)
      .filter((entry) => entry.uci !== run.line.ucis[spoken])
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
  const idea = $derived(!free ? null : course ? told : named ? (ideas?.families[named.family] ?? null) : null);

  const mineCount = $derived(run ? run.line.ucis.filter((_, ply) => isMine(ply, run.color)).length : 0);
  const mineDone = $derived(run ? run.line.ucis.slice(0, run.ply).filter((_, ply) => isMine(ply, run.color)).length : 0);
  const back = $derived(course ? backHref : hrefFor('aperture', ...cardRest(named?.ucis ?? [])));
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
  <div class="cols" {@attach more}>
    <div class="near">
      <a class="b back" href={back}><Icon name="arrow-left" />{course ? backLabel : 'La scheda'}</a>

      <header>
        {#if course}
          {#if over}<p class="soft over">{over}</p>{/if}
          <h2 class="big" title={title}>{title}</h2>
          <p class="soft">{sub || `Giochi col ${COLOR_NAME[color]}`}</p>
        {:else}
          <h2 class="big" title={name || undefined}>{name || 'Una linea'}</h2>
          <p class="soft">
            Giochi col {COLOR_NAME[color]}{#if review}<span class="wide"> · {review.at + 1} di {review.of}</span>{/if}
          </p>
        {/if}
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
            {#if onwatched}
              <button type="button" class="b primary" onclick={onwatched}>{watchLabel || 'Tocca a me'}</button>
            {:else if playable()}
              <button type="button" class="b primary" onclick={watched}>{watchLabel || 'Tocca a me'}</button>
            {:else}
              <p class="soft">Col {COLOR_NAME[color]} in questa linea non c’è ancora una mossa tua: scegline una più lunga dal catalogo, o studiala con l’altro colore.</p>
            {/if}
          {:else if run.phase === 'play'}
            {#if lookingBack}
              <button type="button" class="b primary" onclick={() => lookAt(run.ply)}><Icon name="arrow-u-up-left" />Torna alla linea</button>
            {:else}
              <button type="button" class="b" disabled={turn() !== 'mine' || showing} onclick={showMove}><Icon name="eye" />Mostrami la mossa</button>
            {/if}
            <button type="button" class="quiet" onclick={rewatch}><Icon name="arrow-counter-clockwise" />Riguarda la linea</button>
          {:else if run.phase === 'done'}
            {#if review}
              <button type="button" class="b primary" onclick={review.onnext}>{review.at + 1 < review.of ? 'Avanti' : 'Fine'}</button>
            {:else if course}
              <a class="b primary" href={nextHref || back}>{nextLabel || backLabel}</a>
            {:else}
              <a class="b primary" href={back}>Torna alla scheda</a>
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
          <ol class="moves narrow" bind:this={list} aria-label={free ? 'Le mosse della linea' : 'Le mosse fin qui'} {@attach more} {@attach follow}>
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
        <div class="acts"><a class="b primary" href={course ? back : hrefFor('aperture')}>{course ? backLabel : 'Torna alle tue aperture'}</a></div>
      {/if}
    </div>

    <div class={['beside', { plain: course }]} data-told={spoken} {@attach more}>
      {#if course}
        {#if run && spoken >= 0 && !idea}
          <div class="told">
            <p class="which narrow">{said(spoken)}</p>
            {#if position}<p class="pos" title={italianName(position)}>{italianName(position)}</p>{/if}
          </div>
        {/if}
        {#if note && free}<p class="note" data-note>{note}</p>{/if}
        {#if idea}<IdeaText {idea} gist trap={false} />{/if}
      {:else if run && spoken >= 0}
        <div class="told">
          <p class="which narrow">{said(spoken)}</p>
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
      {#if idea && !course}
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
  /* What the column holds keeps its height (the column scrolls): a name squeezed between two lines was cut. */
  .beside > :global(*) {
    flex: none;
  }
  /* In a course there is no count under the name: less room is kept for it. */
  /* In a course step the name of the position may be missing: nothing is kept empty for it. */
  .beside.plain .told {
    min-height: 0;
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
  header .over {
    margin: 0 0 var(--s2);
  }
  .note {
    max-width: 44ch;
    margin-bottom: var(--s4);
    font-size: 1.15rem;
    line-height: 1.45;
    text-wrap: pretty;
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
