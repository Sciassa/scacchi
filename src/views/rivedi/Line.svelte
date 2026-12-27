<script lang="ts">
  /*
   * The second board: it plays by itself, one move at a time, a line that
   * comes from Lichess (what it would have played) or from the game (what
   * was played next). Under it the moves, each one a button, and one
   * sentence saying what the move on the board does: only what anybody can
   * see, by the rules.
   */
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import type { Color } from 'chessops/types';

  import { motion } from '../../board/motion';
  import { moveNumber, toItalian } from '../../board/notation';
  import { replay, type Step } from '../../board/replay';
  import { describeMove } from '../../review/sentence';
  import Segmented from '../../ui/Segmented.svelte';
  import SideBoard from '../../ui/SideBoard.svelte';

  export interface Segment {
    readonly id: string;
    readonly name: string;
    /** The position the line starts from, and the ply of its first move (0 is White's first). */
    readonly fen: string;
    readonly ply: number;
    readonly sans: readonly string[];
    /** Whose line it is, when the name does not say. */
    readonly by?: string;
  }

  interface Props {
    segments: readonly Segment[];
    orientation: Color;
    /** Changes when the whole thing is to be shown again from the start, slowly, one line after the other. */
    tour?: number;
  }

  let { segments, orientation, tour = 0 }: Props = $props();

  const PACE = 950;
  const SLOW = 1700;

  let chosen = $state(0);
  /** How many moves of the line are on the board. */
  let shown = $state(0);
  let touring = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const segment = $derived(segments[Math.min(chosen, segments.length - 1)]!);
  /** The line as positions. A move the rules do not allow ends it there. */
  const steps = $derived.by((): Step[] => {
    for (let length = segment.sans.length; length > 0; length--) {
      try {
        return replay(segment.sans.slice(0, length), segment.fen);
      } catch {
        // Shorter, until every move is legal.
      }
    }
    return [];
  });
  const current = $derived(shown > 0 ? steps[shown - 1] : undefined);
  const fen = $derived(current?.fen ?? segment.fen);
  const caption = $derived.by(() => {
    if (!current) return '';
    const pos = Chess.fromSetup(parseFen(current.fenBefore).unwrap()).unwrap();
    return describeMove(pos, current.move);
  });

  function advance(pace: number): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (shown < steps.length) {
        shown++;
        advance(pace);
      } else if (touring && chosen < segments.length - 1) {
        chosen++;
        shown = 0;
        advance(pace);
      } else {
        touring = false;
      }
    }, pace);
  }

  // A new line (another move of the game, or the tour asked again) starts from its beginning.
  let seenTour = 0;
  $effect(() => {
    void segments;
    const asked = tour !== seenTour;
    seenTour = tour;
    touring = asked;
    chosen = 0;
    clearTimeout(timer);
    // With animations off nothing moves by itself: the first move stands there, the rest is a click away.
    if (motion.calm) {
      shown = Math.min(1, steps.length);
      return;
    }
    shown = 0;
    advance(asked ? SLOW : PACE);
    return () => clearTimeout(timer);
  });

  function pick(index: number): void {
    clearTimeout(timer);
    touring = false;
    shown = index;
  }
  function choose(id: string): void {
    clearTimeout(timer);
    touring = false;
    chosen = Math.max(0, segments.findIndex((s) => s.id === id));
    shown = 0;
    if (!motion.calm) advance(PACE);
    else shown = Math.min(1, steps.length);
  }
</script>

<div class="line">
  {#if segments.length > 1}
    <Segmented label="Quale seguito mostrare" options={segments} value={segment.id} onchange={choose} />
  {:else}
    <h3>{segment.name}</h3>
  {/if}
  <div class="board">
    <SideBoard {fen} move={current?.move} before={current?.fenBefore} {orientation} label="Scacchiera della linea: {caption || 'posizione prima della mossa'}" />
  </div>
  <p class="caption" aria-live="polite">{caption || ' '}</p>
  <ol class="moves narrow" aria-label={segment.by ? `${segment.name}, secondo ${segment.by}` : segment.name}>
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
    /* As large as the height allows (the words below need their room), never wider than its zone. */
    width: min(100%, var(--bs) - 11.5rem);
  }
  /* One column: the second board is as wide as the first. */
  :global(.narrow-layout) .line {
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
    /* Two rows at most: a longer line of Lichess goes on, but not on this screen. */
    height: 4.4rem;
    overflow: hidden;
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
