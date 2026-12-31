<script lang="ts">
  /*
   * The second board: it plays, one move at a time, a line that comes from
   * the analysis (what it would have played) or from the engine (how the
   * move is punished). It starts by itself, and from then on it goes at my
   * pace: under it the same controls as everywhere (`Transport`), then one
   * sentence saying what the move on the board does (only what anybody can
   * see, by the rules), then the moves, each one a button.
   *
   * Paused, it stays where it is: it does not start again, does not go on to
   * the next line and does not go back to the beginning until it is asked
   * to, or until another move of the game is looked at.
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
    /** Changes when the whole thing is to be shown again from the start, slowly, one line after the other. */
    tour?: number;
  }

  let { segments, orientation, tour = 0 }: Props = $props();

  /** A move every this long at the normal pace; slower when everything is shown in turn. */
  const PACE = 950;
  const SLOW = 1700;

  let chosen = $state(0);
  /** How many moves of the line are on the board. */
  let shown = $state(0);
  let playing = $state(false);
  /** One line after the other, slowly: it survives a pause. */
  let touring = false;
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
        else if (touring && chosen < segments.length - 1) {
          chosen++;
          shown = 0;
        }
        // The last move of what there was to show: nothing more to wait for.
        if (shown >= steps.length && !(touring && chosen < segments.length - 1)) {
          touring = false;
          return pause();
        }
        schedule();
      },
      paced(touring ? SLOW : PACE),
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
  let seenTour = 0;
  $effect(() => {
    void subject;
    const asked = tour !== seenTour;
    seenTour = tour;
    untrack(() => {
      touring = asked;
      chosen = 0;
      // With animations off nothing moves by itself: the first move stands there, the rest is a press away.
      if (motion.calm) {
        pause();
        shown = Math.min(1, lines[0]?.length ?? 0);
        return;
      }
      shown = 0;
      begin();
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
    // At the end of a line, playing means that line once more from its start;
    // only when everything is being shown in turn does it go on to the next one.
    if (shown >= steps.length && !(touring && at < segments.length - 1)) shown = 0;
    begin();
  }
  function pick(index: number): void {
    pause();
    shown = index;
  }
  function choose(id: string): void {
    touring = false;
    chosen = Math.max(0, segments.findIndex((s) => s.id === id));
    if (motion.calm) {
      pause();
      shown = Math.min(1, lines[chosen]?.length ?? 0);
      return;
    }
    shown = 0;
    begin();
  }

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

<div class={['line', { noted: segments.some((one) => one.note) }]} data-line={segment.id} data-shown={shown} data-of={steps.length} data-playing={playing}>
  {#if segments.length > 1}
    <Segmented label="Quale seguito mostrare" options={segments} value={segment.id} onchange={choose} />
  {:else}
    <h3>{segment.name}</h3>
  {/if}
  {#if segment.note}<p class="note" data-note>{segment.note}</p>{/if}
  <div class="board">
    <SideBoard {fen} move={current?.move} before={current?.fenBefore} {orientation} label="Scacchiera della linea: {caption || 'posizione prima della mossa'}" />
  </div>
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
</style>
