<script lang="ts">
  /*
   * The whole game on one line, as wide as the window: the advantage after
   * every move seen from my side (up is me), the moves that were errors or
   * earned a label, and under them the time each move took. Everything is drawn once per game; only the cursor moves, with a
   * transform.
   */
  import { KINDS } from '../../board/kinds';
  import { remFor } from '../../ui/frame';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { placePhases, plyAt, xOf, type Timeline } from '../../review/timeline';

  interface Props {
    line: Timeline;
    /** The move shown on the board; -1 before the first. */
    ply: number;
    /** "10. Cxb5" for a move. */
    label: (ply: number) => string;
    onpick: (ply: number) => void;
    /** While a move is being looked for: the advantage would give it away. */
    veiled?: boolean;
    /** The analysis is on its way: the line grows from the left as it arrives. */
    waiting?: boolean;
  }

  let { line, ply, label, onpick, veiled = false, waiting = false }: Props = $props();
  let track: HTMLDivElement;
  /** Its width in pixels, and in rem: words that would meet on the line make room for each other. */
  let wide = $state(0);
  const rem = $derived(wide > 0 ? remFor(window.innerWidth, window.innerHeight) : 16);
  const rems = $derived(wide / rem);
  let hover: number | null = $state(null);
  let held = false;

  const at = (e: PointerEvent): number => {
    const box = track.getBoundingClientRect();
    return plyAt((e.clientX - box.left) / box.width, line.plies);
  };
  function down(e: PointerEvent): void {
    if (e.button !== 0 || line.plies === 0) return;
    held = true;
    track.setPointerCapture(e.pointerId);
    onpick(at(e));
  }
  function move(e: PointerEvent): void {
    if (line.plies === 0) return;
    const over = at(e);
    hover = e.pointerType === 'mouse' ? over : null;
    if (held && over !== ply) onpick(over);
  }
  const up = (): void => void (held = false);

  const barWidth = $derived(Math.max(1.4, Math.min(9, (1000 / Math.max(1, line.plies)) * 0.46)));
  const cursor = $derived(ply < 0 ? null : xOf(ply, line.plies));
  /** The height of the picture of the advantage, in pixels. */
  let high = $state(0);
  /** In one column the names of the two sides are not written. */
  const captions = $derived(line.line !== null && !(wide > 0 && document.documentElement.classList.contains('narrow-layout')));
  const phases = $derived(placePhases(line, { wide: rems, high: high / rem, captions }));
  /** A number under the line gives way to the name of the move that stands on it. */
  const covered = (x: number): boolean =>
    [ply, hover ?? -1].some((at) => at >= 0 && Math.abs(xOf(at, line.plies) - x) * rems < label(at).length * 0.3 + 1.8);
  const text = $derived(ply < 0 ? 'Posizione iniziale' : `${label(ply)}${line.marks.filter((m) => m.ply === ply).map((m) => `, ${KINDS[m.kind].label}`).join('')}`);
</script>

<div class={['timeline', { veiled }]}>
  <div
    class="track"
    bind:this={track}
    bind:clientWidth={wide}
    role="slider"
    tabindex="0"
    aria-label="Mosse della partita"
    aria-orientation="horizontal"
    aria-valuemin={0}
    aria-valuemax={line.plies}
    aria-valuenow={ply + 1}
    aria-valuetext={text}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    onpointerleave={() => (hover = null)}
  >
    <div class="chart" bind:clientHeight={high}>
      {#if line.line}
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="timeline-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#f5f5ec" stop-opacity="0.2" />
              <stop offset="1" stop-color="#f5f5ec" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path class="area" d={line.area} />
          <path class="edge" d={line.line} />
        </svg>
        <i class="level"></i>
        <!-- Read from my side, whatever my colour: up is me, down the opponent. -->
        <span class="caption top">In vantaggio tu</span>
        <span class="caption bottom">In vantaggio l’avversario</span>
      {:else}
        <span class="caption none">{waiting ? 'L’analisi è partita: la linea del vantaggio si disegna qui.' : 'Senza un’analisi qui c’è solo il tempo di ogni mossa.'}</span>
      {/if}
      {#each phases as phase (phase.label)}
        <span class={['phase', { end: phase.end }]} style:left="{phase.x * 100}%" style:padding-top="{phase.top}rem"><span>{phase.label}</span></span>
      {/each}
      {#each line.marks as mark (`${mark.ply}${mark.kind}`)}
        <span class={['mark', { theirs: !mark.mine, on: mark.ply === ply }]} data-kind={mark.kind} style:left="{mark.x * 100}%" style:top="{mark.y * 100}%">
          <!-- Mine carry the symbol; the opponent's are only a dot of the same colour. -->
          {#if mark.mine}<KindGlyph kind={mark.kind} />{:else}<i style:background="var(--k-{mark.kind})"></i>{/if}
        </span>
      {/each}
    </div>
    <div class="times">
      {#if line.bars.length > 0}
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          {#each line.bars as bar (bar.ply)}
            <rect class={{ theirs: !bar.mine }} x={bar.x * 1000 - barWidth / 2} y={100 - Math.max(2, bar.height * 100)} width={barWidth} height={Math.max(2, bar.height * 100)} />
          {/each}
        </svg>
        <span class="caption top">Tempo per mossa</span>
      {/if}
    </div>
    <div class="ticks" aria-hidden="true">
      {#each line.ticks as tick (tick.label)}
        <span class={{ covered: covered(tick.x) }} style:left="{tick.x * 100}%">{tick.label}</span>
      {/each}
    </div>
    {#if hover !== null && hover !== ply}
      <div class="cursor ghost" style:transform="translateX({xOf(hover, line.plies) * 100}%)" aria-hidden="true">
        <i></i><b class="narrow">{label(hover)}</b>
      </div>
    {/if}
    {#if cursor !== null}
      <div class="cursor" style:transform="translateX({cursor * 100}%)" aria-hidden="true">
        <i></i><b class="narrow">{label(ply)}</b>
      </div>
    {/if}
  </div>
</div>

<style>
  .timeline {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .track {
    position: relative;
    display: grid;
    grid-template-rows: minmax(0, 1fr) minmax(1.6rem, 22%) 1.5rem;
    flex: 1;
    min-height: 0;
    cursor: pointer;
    touch-action: none;
  }
  .track:focus-visible {
    outline-offset: 6px;
  }
  .chart,
  .times,
  .ticks {
    position: relative;
    min-height: 0;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .area {
    fill: url(#timeline-area);
  }
  .edge {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  /* The level position: a hairline across the middle. */
  .level {
    position: absolute;
    inset: 50% 0 auto;
    height: 1px;
    background: var(--line);
  }
  .caption {
    position: absolute;
    left: 0;
    color: var(--soft);
    font-size: var(--small);
    line-height: 1;
    pointer-events: none;
  }
  .caption.top {
    top: 0;
  }
  .caption.bottom {
    bottom: 0.2rem;
  }
  .caption.none {
    top: 40%;
  }
  .phase {
    position: absolute;
    top: 0;
    bottom: 0;
    padding-left: 0.5rem;
    border-left: 1px solid var(--line);
    color: var(--soft);
    font-size: var(--small);
    line-height: 1;
    pointer-events: none;
  }
  /* A judgement of Lichess, where the line stood after that move. */
  .mark {
    position: absolute;
    z-index: 1;
    margin: -1em 0 0 -1em;
    font-size: max(13px, 0.8rem);
    pointer-events: none;
  }
  .mark.theirs {
    margin: -0.3rem 0 0 -0.3rem;
    opacity: 0.7;
  }
  .mark i {
    display: block;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
  }
  .mark.on {
    z-index: 2;
    opacity: 1;
  }
  .times {
    margin-top: 0.3rem;
    border-top: 1px solid var(--line);
  }
  .times .caption.top {
    top: 0.35rem;
  }
  rect {
    fill: var(--ink);
  }
  rect.theirs {
    fill: var(--soft);
    opacity: 0.5;
  }
  .ticks span {
    position: absolute;
    bottom: 0;
    color: var(--soft);
    font-size: var(--small);
    font-stretch: 88%;
    line-height: 1.5rem;
    transform: translateX(-50%);
  }
  .ticks .covered {
    visibility: hidden;
  }
  /* The move on the board: one line through everything, and its name below. */
  .cursor {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transition: transform var(--quick) var(--out);
  }
  .cursor i {
    position: absolute;
    inset: 0 auto 1.5rem 0;
    width: 1px;
    background: var(--ink);
  }
  /* A phase that begins near the right edge writes its name before its line. */
  .phase.end span {
    position: absolute;
    right: 100%;
    padding-right: 0.5rem;
  }
  /* One column: the names of the two sides would cover the phases. */
  :global(.narrow-layout) .chart .caption.top,
  :global(.narrow-layout) .chart .caption.bottom {
    display: none;
  }
  .cursor b {
    position: absolute;
    bottom: 0;
    left: 0;
    padding: 0 0.5rem;
    background: var(--floor);
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.5rem;
    white-space: nowrap;
    transform: translateX(-50%);
  }
  .cursor.ghost {
    transition: none;
    opacity: 0.6;
  }
  .cursor.ghost b {
    font-weight: 540;
  }
  /* With the advantage hidden the cursor marks only the times: a line over an empty band reads as a leftover. */
  .veiled .cursor i {
    top: auto;
    height: max(1.6rem, 22% - 0.33rem);
  }
  .veiled .chart {
    visibility: hidden;
  }
  :global(.calm) .cursor {
    transition: none;
  }
</style>
