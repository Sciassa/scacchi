<script lang="ts">
  /*
   * «Provala»: a game from the end of the opening's line, against Stockfish
   * playing far below its strength, in this browser. No clock, no score,
   * nothing kept, and it can be left at any move. It is the engine: when a
   * real game starts the section is closed and the engine with it, and
   * afterwards the game to try is found where it was.
   */
  import { follow } from '../../ui/follow';
  import { more } from '../../ui/more';
  import type { NormalMove } from 'chessops/types';
  import { tick, untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { moveNumber, toItalian } from '../../board/notation';
  import { COLOR_NAME, lineOf, type Color } from '../../openings/lines';
  import { positionAt } from '../../openings/route';
  import { beginTrial, LEVELS, myMoves, playTrial, restartTrial, resumeTrial, setLevel, trial, trialTurn, TRIED_ENOUGH, type LevelId } from '../../openings/trial.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import Icon from '../../ui/Icon.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { showLight } from '../../ui/light.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  interface Props {
    color: Color;
    /** The line the game starts from, as an address writes it. */
    line: string;
    backHref: string;
    backLabel: string;
    over: string;
    /** The opening has been tried: enough moves of mine, or the game is over. */
    ondone: () => void;
  }
  let { color, line, backHref, backLabel, over, ondone }: Props = $props();

  const KEY = 'scacchi:prova';
  function kept(): LevelId {
    try {
      const saved = localStorage.getItem(KEY);
      return LEVELS.find((level) => level.id === saved)?.id ?? 'one';
    } catch {
      return 'one';
    }
  }
  let level = $state<LevelId>(kept());
  function choose(id: LevelId): void {
    level = id;
    setLevel(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // Private window: the choice lasts as long as the page.
    }
  }

  $effect(() => {
    const side = color;
    const start = line.split('-').filter(Boolean);
    untrack(() => beginTrial(side, start, level));
  });

  const run = $derived(trial.run);
  const turn = $derived(run ? trialTurn() : null);
  const mine = $derived(run ? myMoves() : 0);
  /** The engine is not there: it did not answer, or a game of mine keeps it closed (by correspondence too). */
  const shut = $derived(run !== null && run.over === '' && (run.closed || !allowed('engine')));
  const tried = $derived(mine >= TRIED_ENOUGH || (run !== null && run.over !== '' && mine > 0));
  $effect(() => {
    if (tried) untrack(ondone);
  });

  /* ---------- the board ---------- */
  let shown = -1;
  $effect(() => {
    const board = stage.board;
    const now = run;
    const count = now?.moves.length ?? -1;
    const side = color;
    if (!board || !now) return;
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera della partita di prova');
      board.setOrientation(side);
      const last = now.moves.at(-1);
      if (count === shown + 1 && last && shown >= 0) void board.play(last, 'good', { brief: true });
      else if (count !== shown) board.setPosition(now.fen, last ?? positionAt(now.start).last);
      shown = count;
      showLight({ type: 'ambient' });
    });
  });
  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const now = trial.run;
    if (!board || !now || trialTurn() !== 'mine') return;
    const count = now.moves.length;
    if (!playTrial(move)) return;
    shown = count + 1;
    void board.play(move, 'good', { ...meta, brief: true });
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => (trialTurn() === 'mine' && allowed('engine') ? color : null), onMove });
  });

  /* ---------- what is said ---------- */
  const startSans = $derived(lineOf(line.split('-').filter(Boolean))?.sans ?? []);
  const sans = $derived([...startSans, ...(run?.sans ?? [])]);
  const sentence = $derived.by(() => {
    if (!run) return '';
    if (run.over) return run.over;
    if (!allowed('engine')) return 'Stockfish adesso è chiuso: hai una partita in corso. La prova riprende quando è finita.';
    if (run.closed) return 'Stockfish non è partito: il motore non è arrivato. Riprova, o ricarica la pagina.';
    if (run.thinking || turn === 'theirs') return 'Stockfish sta scegliendo la mossa…';
    return run.moves.length === 0 ? 'Da qui giochi tu. Che cosa fai?' : 'Tocca a te.';
  });
  let list = $state<HTMLOListElement>();
  $effect(() => {
    void sans.length;
    const el = list;
    if (el) void tick().then(() => (el.scrollTop = el.scrollHeight));
  });
</script>

<section class="zone right trial" aria-label="Partita di prova" data-trial={run?.moves.length ?? -1} data-turn={turn ?? ''} data-over={run?.over ?? ''} data-closed={shut} data-tried={tried} data-level={level} in:zoneIn out:zoneOut>
  <a class="b back" href={backHref}><Icon name="arrow-left" />{backLabel}</a>

  <header>
    <p class="soft">{over}</p>
    <h2 class="big">Provala</h2>
    <p class="soft">Giochi col {COLOR_NAME[color]} contro Stockfish, in questo browser. Niente orologio, niente punteggio: non finisce tra le tue partite.</p>
  </header>

  <p class="say" role="status">{sentence}</p>

  <div class="acts">
    {#if shut && allowed('engine')}
      <Retry main name="prova" onclick={resumeTrial} />
    {/if}
    <a class={['b', { primary: tried && !shut }]} href={backHref} data-stop>{tried ? 'Basta così' : 'Smetti'}</a>
    <button type="button" class="b" onclick={restartTrial} disabled={!run || run.moves.length === 0}><Icon name="arrow-counter-clockwise" />Ricomincia</button>
  </div>
  <p class="soft small" data-count>
    {#if tried}
      Il passo è fatto: {mine === 1 ? 'una mossa tua' : `${mine} mosse tue`}. Puoi andare avanti quanto vuoi.
    {:else}
      Con {TRIED_ENOUGH} mosse tue il passo è fatto: ne hai giocate {mine}.
    {/if}
  </p>

  <div class="level">
    <p class="soft">Quanto forte gioca</p>
    <Segmented label="Quanto forte gioca Stockfish" options={LEVELS} value={level} onchange={choose} />
  </div>

  {#if sans.length > 0}
    <ol class="moves narrow" bind:this={list} aria-label="Le mosse fin qui" data-end {@attach more} {@attach follow}>
      {#each sans as san, i (i)}
        <li class={{ old: i < startSans.length }}>{#if i % 2 === 0}<span class="n">{moveNumber(i + 1)}</span>{/if}{toItalian(san)}</li>
      {/each}
    </ol>
  {/if}
  <p class="soft small by">Le mosse dell’avversario le sceglie Stockfish, a forza ridotta. Nessuno giudica le tue.</p>
</section>

<style>
  .trial {
    align-items: flex-start;
    gap: var(--s4);
  }
  /* The fifth step of a course: its heading stands where the headings of the other four stand (`Study.svelte`). */
  header {
    margin-top: var(--s5);
  }
  header p {
    max-width: 46ch;
    font-size: 1.1rem;
    text-wrap: pretty;
  }
  .big {
    margin: var(--s2) 0;
    font-size: clamp(1.9rem, 2.35vw, 3.3rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
  }
  /* A zone as narrow as the one where the other steps close up. */
  @container (max-width: 52rem) {
    header {
      margin-top: var(--s2);
    }
  }
  .say {
    min-height: 1.4em;
    font-size: clamp(1.25rem, 1.5vw, 1.7rem);
    font-weight: 600;
    line-height: 1.3;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s3);
  }
  .acts .primary {
    min-height: 3.6rem;
    padding: 0 1.6rem;
    border-radius: var(--r-main);
    font-size: 1.15rem;
    font-weight: 680;
  }
  .small {
    max-width: 50ch;
    font-size: max(13px, 0.95rem);
    line-height: 1.4;
    text-wrap: pretty;
  }
  .level {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    max-width: 100%;
  }
  /* «Principiante» is a long word for a third of the usual width. */
  .level :global(.seg) {
    width: 25rem;
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.7rem;
    max-width: 46ch;
    max-height: 8.5rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    font-size: 1.15rem;
    font-weight: 560;
    scrollbar-width: thin;
  }
  .moves .old {
    color: var(--soft);
  }
  .moves .n {
    margin-right: 0.2em;
    color: var(--soft);
  }
  .by {
    margin-top: auto;
  }
</style>
