<script lang="ts">
  /*
   * The second board. It answers one question: what was there to play.
   *
   * Beside an error (`better`) it is the better move: its name as the title,
   * one line of what it keeps, the board with that move played (it leaves the
   * board a little and falls on its square, once, when the middle of the
   * screen has finished saying what the error costs: `waits`), and the rest
   * of the line a press away, in a column beside the board where the zone is
   * wide and under it where it is not.
   *
   * Beside any other move it plays, one move at a time, the lines the engine
   * has for it: it starts by itself, and from then on it goes at my pace.
   * Under it the same controls as everywhere (`Transport`), one sentence
   * saying what the move on the board does (only what anybody can see, by the
   * rules), then the moves, each one a button.
   *
   * Paused, it stays where it is: it does not start again and does not go
   * back to the beginning until it is asked to, or until another move of the
   * game is looked at.
   */
  import { follow } from '../../ui/follow';
  import { more as fading } from '../../ui/more';
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import type { Color } from 'chessops/types';
  import { tick, untrack } from 'svelte';

  import { motion } from '../../board/motion';
  import { moveNumber, toItalian } from '../../board/notation';
  import { replay, type Step } from '../../board/replay';
  import { describeMove } from '../../review/sentence';
  import { navKey } from '../../ui/keys';
  import { paced } from '../../ui/pace.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import SideBoard from '../../ui/SideBoard.svelte';
  import Transport from '../../ui/Transport.svelte';

  export interface Segment {
    readonly id: string;
    readonly name: string;
    /** The position the line starts from, and the ply of its first move (0 is White's first). */
    readonly fen: string;
    readonly ply: number;
    readonly sans: readonly string[];
    /** Whose line it is, when the name does not say. */
    readonly by?: string;
    /** One thing counted on the board along the line, said under its name. */
    readonly note?: string;
  }

  interface Props {
    segments: readonly Segment[];
    orientation: Color;
    /** The better move, beside an error: its title and the one line under it. The first line of `segments` is its line. */
    better?: { readonly title: string; readonly note: string } | undefined;
    /** Something else is moving in the middle of the screen: this board is dimmed, and its move waits. */
    waits?: boolean;
  }

  let { segments, orientation, better, waits = false }: Props = $props();

  /** A move every this long at the normal pace. */
  const PACE = 950;
  /** The better move is played a moment after its board is lit: the eye has to get there. */
  const ARRIVES = 320;

  let chosen = $state(0);
  /** How many moves of the line are on the board. */
  let shown = $state(0);
  let playing = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Each line as positions. A move the rules do not allow ends it there. */
  function stepsOf(segment: Segment): Step[] {
    for (let length = segment.sans.length; length > 0; length--) {
      try {
        return replay(segment.sans.slice(0, length), segment.fen);
      } catch {
        // Shorter, until every move is legal.
      }
    }
    return [];
  }
  const lines = $derived(segments.map(stepsOf));
  const at = $derived(Math.min(chosen, segments.length - 1));
  const segment = $derived(segments[at]!);
  const steps = $derived(lines[at] ?? []);
  const current = $derived(shown > 0 ? steps[Math.min(shown, steps.length) - 1] : undefined);
  const fen = $derived(current?.fen ?? segment.fen);
  const caption = $derived.by(() => {
    if (!current) return '';
    const pos = Chess.fromSetup(parseFen(current.fenBefore).unwrap()).unwrap();
    return describeMove(pos, current.move);
  });
  /** Is there anything after what is on the board: a move of this line, or the next line. */
  const more = $derived(shown < steps.length || at < segments.length - 1);
  const less = $derived(shown > 0 || at > 0);

  function pause(): void {
    clearTimeout(timer);
    playing = false;
  }
  function schedule(): void {
    clearTimeout(timer);
    if (!playing) return;
    timer = setTimeout(
      () => {
        if (shown < steps.length) shown++;
        // The last move of what there was to show: nothing more to wait for.
        if (shown >= steps.length) return pause();
        schedule();
      },
      paced(PACE),
    );
  }
  function begin(): void {
    playing = true;
    schedule();
  }

  /*
   * What is being looked at: the first line, by where it starts and what it
   * plays. A second line that arrives later (the engine's answer) is the same
   * subject: the board goes on from where it is, and a pause stays a pause.
   */
  const subject = $derived(segments[0] ? `${segments[0].id}|${segments[0].fen}|${segments[0].sans.join(' ')}` : '');
  let seen = '';
  $effect(() => {
    const now = subject;
    const held = waits;
    const answer = better !== undefined;
    untrack(() => {
      const fresh = now !== seen;
      seen = now;
      if (fresh) chosen = 0;
      // With animations off nothing moves by itself: the first move stands there, the rest is a press away.
      if (motion.calm) {
        pause();
        if (fresh) shown = Math.min(1, lines[0]?.length ?? 0);
        return;
      }
      if (!answer) {
        if (!fresh) return;
        shown = 0;
        return begin();
      }
      // The better move: nothing while the middle of the screen is moving; then that one move, once.
      if (fresh) {
        pause();
        shown = 0;
      }
      if (held) return pause();
      if (shown === 0 && !playing) timer = setTimeout(() => (shown = Math.min(1, steps.length)), ARRIVES);
    });
    return () => clearTimeout(timer);
  });

  /* ---------- by hand: every step is a pause ---------- */
  function forward(): void {
    pause();
    if (shown < steps.length) shown++;
    else if (at < segments.length - 1) {
      chosen = at + 1;
      shown = 0;
    }
  }
  function back(): void {
    pause();
    if (shown > 0) shown = Math.min(shown, steps.length) - 1;
    else if (at > 0) {
      // `at` follows `chosen`: the line before is named once, before anything changes.
      const before = at - 1;
      chosen = before;
      shown = lines[before]?.length ?? 0;
    }
  }
  function toggle(): void {
    if (playing) return pause();
    // At the end of a line, playing means that line once more from its start.
    if (shown >= steps.length) shown = 0;
    begin();
  }
  function pick(index: number): void {
    pause();
    shown = index;
  }
  function choose(id: string): void {
    chosen = Math.max(0, segments.findIndex((s) => s.id === id));
    if (motion.calm) {
      pause();
      shown = Math.min(1, lines[chosen]?.length ?? 0);
      return;
    }
    shown = 0;
    begin();
  }

  /** The moves as a score sheet: a number, White's move, Black's. A line that begins with Black has its first row half empty. */
  const rows = $derived.by(() => {
    const list: { n: number; white?: number; black?: number }[] = [];
    steps.forEach((_, i) => {
      const ply = segment.ply + i;
      const n = Math.floor(ply / 2) + 1;
      const row = list.at(-1)?.n === n ? list.at(-1)! : (list.push({ n }), list.at(-1)!);
      if (ply % 2 === 0) row.white = i;
      else row.black = i;
    });
    return list;
  });

  // With Maiusc the keys of the moves are for this board: alone they stay the game's.
  function onkeydown(e: KeyboardEvent): void {
    const key = navKey(e);
    if (!key?.second) return;
    e.preventDefault();
    if (key.step === 'toggle') toggle();
    else if (key.step === 'forward') forward();
    else if (key.step === 'back') back();
    else pick(key.step === 'start' ? 0 : steps.length);
  }

  // The move on the board is always in sight in the list: only the list scrolls for it.
  let list = $state<HTMLOListElement>();
  $effect(() => {
    void shown;
    void at;
    const el = list;
    if (!el) return;
    void tick().then(() => {
      const here = el.querySelector<HTMLElement>('.on');
      if (!here) return void (el.scrollTop = 0);
      // The list is the positioned parent: the place of the move is counted from its top.
      const top = here.offsetTop;
      if (top < el.scrollTop || top + here.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, top - (el.clientHeight - here.offsetHeight) / 2);
    });
  });
</script>

<svelte:window {onkeydown} />

{#snippet moveButton(i: number | undefined)}
  {#if i === undefined}
    <span class="gap" aria-hidden="true">…</span>
  {:else}
    <button type="button" class={{ on: i === shown - 1 }} aria-current={i === shown - 1 ? 'step' : undefined} onclick={() => pick(i + 1)}>{toItalian(steps[i]!.san)}</button>
  {/if}
{/snippet}

<div class={['line', { noted: segments.some((one) => one.note), better: better !== undefined, waits: better !== undefined && waits }]} data-line={segment.id} data-shown={shown} data-of={steps.length} data-playing={playing} data-waits={better !== undefined && waits}>
  {#if better}
    <div class="head">
      <h3 class="title" data-better>{better.title}</h3>
      {#if better.note}<p class="soft said" data-said>{better.note}</p>{/if}
    </div>
  {:else if segments.length > 1}
    <Segmented label="Quale seguito mostrare" options={segments} value={segment.id} onchange={choose} />
  {:else}
    <h3>{segment.name}</h3>
  {/if}
  {#if !better && segment.note}<p class="note" data-note>{segment.note}</p>{/if}
  <!-- Beside an error, what is under the title is measured by itself (`.body`): the title takes the lines it needs, and the board what is left. -->
  <div class="body">
  <div class="board">
    <SideBoard {fen} move={current?.move} before={current?.fenBefore} {orientation} flight={better !== undefined && shown === 1} label="Scacchiera della linea: {caption || 'posizione prima della mossa'}" />
  </div>
  <div class="ctl">
    <Transport
      label="La linea sulla seconda scacchiera"
      canBack={less}
      canForward={more}
      onback={back}
      onforward={forward}
      ontoggle={toggle}
      {playing}
      play={shown < steps.length ? 'Fai scorrere la linea' : 'Fai scorrere di nuovo la linea'}
      keys={{ back: 'Maiusc ←', forward: 'Maiusc →', toggle: 'Maiusc Spazio' }}
    />
  </div>
  {#if better}
    <!-- What the move on the board does is said to who does not see it; beside an error the eye has the board. -->
    <p class="sr-only" aria-live="polite">{caption}</p>
    <ol class="sheet narrow" bind:this={list} aria-label={segment.by ? `${better.title}: la linea, secondo ${segment.by}` : `${better.title}: la linea`} {@attach fading} {@attach follow}>
      {#each rows as row (row.n)}
        <li><span class="n">{row.n}.</span>{@render moveButton(row.white)}{#if row.black !== undefined}{@render moveButton(row.black)}{/if}</li>
      {/each}
    </ol>
  {:else}
    <p class="caption" aria-live="polite">{caption || ' '}</p>
    <ol class="moves narrow" bind:this={list} aria-label={segment.by ? `${segment.name}, secondo ${segment.by}` : segment.name} {@attach fading} {@attach follow}>
      {#each steps as step, i (i)}
        <li>
          <button type="button" class={{ on: i === shown - 1 }} aria-current={i === shown - 1 ? 'step' : undefined} onclick={() => pick(i + 1)}>
            {#if i === 0 || (segment.ply + i) % 2 === 0}<span class="n">{moveNumber(segment.ply + i + 1)}</span>{/if}{toItalian(step.san)}
          </button>
        </li>
      {/each}
    </ol>
  {/if}
  </div>
</div>

<style>
  .line {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    min-height: 0;
    /*
     * The second board is as large as the height allows once the words and the
     * controls below it have their room, and never wider than its zone. The
     * words keep a width of their own: they do not shrink with the board.
     */
    --words: 16.5rem;
    --side: min(100cqw, max(9rem, 100cqh - var(--words)));
    width: max(var(--side), min(100cqw, 27rem));
  }
  .board {
    width: var(--side);
  }
  /* The controls take two lines, and so may the words. */
  @container (max-width: 25.5rem) {
    .line {
      --words: 21.5rem;
    }
  }
  /* A line with something counted along it: the count takes two lines at most, and the board gives them. */
  .line.noted {
    --words: 20rem;
  }
  @container (max-width: 25.5rem) {
    .line.noted {
      --words: 25rem;
    }
  }
  .note {
    font-size: 1.12rem;
    text-wrap: balance;
  }
  /* One column: the second board is as wide as the first. */
  :global(.narrow-layout) .line {
    --side: 100%;
    width: 100%;
  }
  h3 {
    min-height: var(--hit);
    font-size: 1.35rem;
    font-weight: 640;
    font-stretch: 108%;
    line-height: var(--hit);
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.2rem;
    position: relative;
    /* Two rows are seen; a longer line scrolls, and the move on the board is always one of them. */
    height: 4.4rem;
    overflow-y: auto;
    scrollbar-width: thin;
    margin-inline: -0.5rem;
    font-size: 1.12rem;
  }
  .moves button {
    min-height: 2.2rem;
    padding: 0 0.5rem;
    border-radius: 0.5rem;
    color: var(--soft);
    font-weight: 540;
  }
  .moves button:hover {
    color: var(--ink);
  }
  .moves button.on {
    color: var(--ink);
    font-weight: 780;
  }
  .n {
    margin-right: 0.15em;
  }
  .caption {
    min-height: 1.5em;
    font-size: 1.12rem;
  }

  /* Beside any other move the parts follow one another, as they did. */
  .body {
    display: contents;
  }

  /*
   * The better move. The title takes the lines it needs; what is under it
   * (`.body`) is measured by itself. Where the zone is wide (21:9) the board
   * takes the height there is and the moves stand in a column at its right;
   * where it is not (16:9) the board is as wide as the column allows, and
   * controls and moves go under it. The controls are always in sight: what
   * gives way is the board, and then the moves scroll.
   */
  .line.better {
    --ctl: 4rem;
    --sheet: 14.5rem;
    flex: 1 1 auto;
    width: 100%;
    height: 100%;
  }
  .better .head {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .better .title {
    flex: none;
    min-height: auto;
    font-size: 2.1rem;
    font-weight: 700;
    font-stretch: 112%;
    line-height: 1.15;
    letter-spacing: -0.01em;
    text-wrap: balance;
  }
  .better .said {
    flex: none;
    font-size: 1.12rem;
    line-height: 1.35;
  }
  .better .body {
    container-type: size;
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
    grid-template-areas: 'board sheet' 'ctl sheet' '. sheet';
    gap: var(--s3) var(--s5);
  }
  .better .board {
    grid-area: board;
    width: min(100cqw - var(--sheet) - var(--s5), max(9rem, 100cqh - var(--ctl)));
  }
  .better .ctl {
    grid-area: ctl;
  }
  .sheet {
    grid-area: sheet;
    display: grid;
    align-content: start;
    gap: 0.1rem 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    position: relative;
    font-size: 1.12rem;
  }
  .sheet li {
    display: grid;
    grid-template-columns: 2.6rem minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
  }
  .sheet .n,
  .sheet .gap {
    color: var(--soft);
  }
  .sheet .gap {
    padding: 0 0.5rem;
  }
  .sheet button {
    justify-self: start;
    min-height: 2.2rem;
    padding: 0 0.5rem;
    border-radius: 0.5rem;
    color: var(--soft);
    font-weight: 540;
    text-align: left;
    white-space: nowrap;
  }
  .sheet button:hover {
    color: var(--ink);
  }
  .sheet button.on {
    color: var(--ink);
    font-weight: 780;
  }
  /* While the middle of the screen is saying what the error costs, this side waits, dimmed: one thing at a time. */
  .line.better > *,
  .line.better .body > * {
    transition: opacity 320ms ease-out;
  }
  .line.better.waits > .head,
  .line.better.waits .body > * {
    opacity: 0.3;
  }
  /* Not wide enough for a column of moves beside the board: the moves go under it, two full moves to a row. */
  @container (max-width: 40rem) {
    .better .body {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto auto minmax(2.3rem, 1fr);
      grid-template-areas: 'board' 'ctl' 'sheet';
    }
    .better .board {
      width: min(100cqw, max(9rem, 100cqh - var(--ctl) - 7.6rem));
    }
    .sheet {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.1rem var(--s4);
    }
  }
  /* The controls take two lines; and a row holds one full move, not two. */
  @container (max-width: 25.5rem) {
    .line.better {
      --ctl: 7.6rem;
    }
    .sheet {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container (max-width: 40rem) and (max-height: 38rem) {
    .better .title {
      font-size: 1.6rem;
    }
  }
  :global(.narrow-layout) .line.better {
    height: auto;
  }
  :global(.narrow-layout) .better .body {
    container-type: normal;
    display: flex;
    flex-direction: column;
  }
  :global(.narrow-layout) .better .board {
    width: 100%;
  }
</style>
