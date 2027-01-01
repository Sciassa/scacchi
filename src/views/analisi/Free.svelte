<script lang="ts">
  import { Chess, normalizeMove } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import type { NormalMove } from 'chessops/types';
  import { parseUci } from 'chessops/util';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { moveNumber, toItalian } from '../../board/notation';
  import { probe } from '../../engine/probe';
  import { FIRST_NODES, sanLine } from '../../engine/record';
  import type { Found } from '../../engine/uci';
  import { clearBoard, flip, free, goTo, makeMove, openLine, setEngine } from '../../free/board.svelte';
  import { firstPly, overAt, pgnOf, read, stepsOf } from '../../free/line';
  import { allowed } from '../../play/assistance.svelte';
  import { betweenColours, signedEval } from '../../review/sentence';
  import { follow } from '../../ui/follow';
  import Icon from '../../ui/Icon.svelte';
  import { navKey, stepTo } from '../../ui/keys';
  import { showLight } from '../../ui/light.svelte';
  import { more } from '../../ui/more';
  import { notify } from '../../ui/notice.svelte';
  import { stage } from '../../ui/stage.svelte';
  import Switch from '../../ui/Switch.svelte';
  import Transport from '../../ui/Transport.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  /** How many lines Stockfish gives, and how far it looks the second time, by nodes like everything else. */
  const LINES = 3;
  const DEEP_NODES = 1_500_000;
  /** How many moves of a line are written. */
  const LINE_MOVES = 8;

  const steps = $derived(stepsOf(free.line));
  const at = $derived(Math.min(free.at, steps.length));
  const fen = $derived(at === 0 ? free.line.start : steps[at - 1]!.fen);
  const turn = $derived(fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const over = $derived(overAt(fen));
  const first = $derived(firstPly(free.line.start));

  /* ---------- the board ---------- */
  let shown = { start: '', at: -1, last: '' };
  function place(animate: boolean): void {
    const board = stage.board;
    if (!board) return;
    const last = at > 0 ? steps[at - 1]! : null;
    const key = { start: free.line.start, at, last: free.line.ucis[at - 1] ?? '' };
    const same = shown.start === key.start && shown.at === key.at && shown.last === key.last;
    if (!same) {
      // One move on from what the board shows: it is played. Anything else is put there at once.
      const next = shown.start === key.start && shown.at === at - 1 && shown.last === (free.line.ucis[at - 2] ?? '');
      if (animate && last && next) void board.play(last.move, 'good', { brief: true });
      else board.setPosition(fen, last?.move);
    }
    shown = key;
  }
  let quick = false;
  $effect(() => {
    const board = stage.board;
    void fen;
    void at;
    if (!board) return;
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera libera');
      place(!quick);
      quick = false;
      showLight({ type: 'ambient' });
    });
  });
  $effect(() => {
    stage.board?.setOrientation(free.orientation);
  });
  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    if (!board || over) return;
    makeMove(move);
    // The hand has already made it: the board plays it as it was made, and the effect finds it done.
    shown = { start: free.line.start, at: free.at, last: free.line.ucis[free.at - 1] ?? '' };
    void board.play(move, 'good', meta);
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => (overAt(fen) ? null : turn), onMove });
  });

  function show(next: number, held = false): void {
    quick = held;
    goTo(next);
  }
  function onkeydown(e: KeyboardEvent): void {
    const key = navKey(e);
    if (!key || key.second || key.step === 'toggle') return;
    e.preventDefault();
    show(stepTo(key.step, at, 0, steps.length), key.held);
  }

  /* ---------- Stockfish, beside ---------- */
  const engineOpen = $derived(allowed('engine'));
  let seen = $state.raw<{ fen: string; found: Found } | null>(null);
  let thinking = $state(false);
  let silent = $state(false);
  let again = $state(0);
  $effect(() => {
    const here = fen;
    void again;
    const wanted = free.engine && engineOpen && !over;
    if (!wanted) return void (thinking = false);
    let current = true;
    thinking = true;
    silent = false;
    // A position is looked at for a moment before it is asked: going through the moves quickly asks nothing.
    const timer = setTimeout(async () => {
      const soon = await probe(here, FIRST_NODES, LINES);
      if (!current) return;
      if (!soon) {
        thinking = false;
        silent = true;
        return;
      }
      seen = { fen: here, found: soon };
      const deep = await probe(here, DEEP_NODES, LINES);
      if (!current) return;
      if (deep) seen = { fen: here, found: deep };
      thinking = false;
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  });
  /** What Stockfish said of the position on the board; what it said of another one is not shown as if it were. */
  const found = $derived(seen?.fen === fen ? seen.found : null);
  const choices = $derived.by(() => {
    if (!found) return [];
    const all = [{ eval: found.eval, line: found.line }, ...(found.others ?? [])];
    return all.map((choice) => {
      const sans = sanLine(fen, choice.line, LINE_MOVES);
      const ply = first + at;
      return {
        uci: choice.line[0] ?? '',
        value: signedEval(choice.eval),
        first: sans[0] ? toItalian(sans[0]) : '',
        text: sans.map((san, i) => `${i === 0 || (ply + i) % 2 === 0 ? moveNumber(ply + i + 1) : ''}${toItalian(san)}`).join(' '),
      };
    });
  });
  function playChoice(uci: string): void {
    const setup = parseFen(fen);
    const parsed = parseUci(uci);
    if (setup.isErr || !parsed || !('from' in parsed)) return;
    const pos = Chess.fromSetup(setup.value);
    if (pos.isErr) return;
    const move = normalizeMove(pos.value, parsed) as NormalMove;
    if (pos.value.isLegal(move)) makeMove(move);
  }

  /* ---------- the moves, written ---------- */
  const written = $derived(steps.map((step, i) => ({ n: i === 0 || (first + i) % 2 === 0 ? moveNumber(first + i + 1) : '', san: toItalian(step.san) })));

  /* ---------- a position or a game, pasted; and copied ---------- */
  let draft = $state('');
  let said = $state('');
  let field = $state<HTMLTextAreaElement>();
  function openDraft(event: SubmitEvent): void {
    event.preventDefault();
    const result = read(draft);
    if ('error' in result) return void (said = result.error);
    quick = true;
    openLine(result.line);
    draft = '';
    said = result.moves === 0 ? 'Posizione aperta.' : result.moves === 1 ? 'Partita aperta: una mossa.' : `Partita aperta: ${result.moves} mosse.`;
  }
  async function copy(text: string, what: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${what} negli appunti.`, 2500);
    } catch {
      // No way to the clipboard from here: the text is put where it can be taken by hand.
      draft = text;
      said = 'Non posso copiare da solo: il testo è qui, selezionato.';
      queueMicrotask(() => field?.select());
    }
  }

  // Starting again throws the line away: when there is one, it takes two presses.
  let clearing = $state(false);
  let clearingTimer: ReturnType<typeof setTimeout> | undefined;
  function askClear(): void {
    clearTimeout(clearingTimer);
    if (steps.length === 0 || clearing) {
      clearing = false;
      quick = true;
      clearBoard();
      said = '';
      return;
    }
    clearing = true;
    clearingTimer = setTimeout(() => (clearing = false), 4000);
  }
  $effect(() => () => clearTimeout(clearingTimer));
</script>

<svelte:window {onkeydown} />

<section class="zone left free" aria-label="Stockfish" data-free={at} data-of={steps.length} data-turn={turn} data-over={over} in:zoneIn out:zoneOut>
  <div class="engine">
    <Switch checked={free.engine} onchange={setEngine}>Stockfish</Switch>
    {#if !free.engine}
      <p class="soft">Spento: la scacchiera è solo tua.</p>
    {:else if !engineOpen}
      <p class="soft" role="status">Adesso è chiuso: stai cercando una partita, o ne hai una per corrispondenza. Torna quando è finita.</p>
    {:else if over}
      <h2 class="wide value">{over.startsWith('Scacco') ? '#' : '0,0'}</h2>
      <p class="say" role="status">{over}</p>
    {:else}
      <h2 class={['wide value', { dim: thinking && !found }]} data-value>{found ? signedEval(found.eval) : '…'}</h2>
      <p class="say" role="status" data-engine={found ? (thinking ? 'deeper' : 'done') : silent ? 'silent' : 'thinking'}>
        {#if found}
          {betweenColours(found.eval)[0]!.toUpperCase() + betweenColours(found.eval).slice(1)}.
        {:else if silent}
          Stockfish non risponde.
        {:else}
          Stockfish guarda la posizione…
        {/if}
      </p>
      {#if silent && !found}
        <button type="button" class="b" onclick={() => again++}><Icon name="arrow-clockwise" />Riprova</button>
      {/if}
      {#if choices.length > 0}
        <ol class="choices" aria-label="Le scelte di Stockfish">
          {#each choices as choice, i (i)}
            <li>
              <button type="button" class="choice" title="Gioca {choice.first}" onclick={() => playChoice(choice.uci)}>
                <span class="wide n">{choice.value}</span>
                <span class="narrow line">{choice.text}</span>
              </button>
            </li>
          {/each}
        </ol>
        <p class="soft by">
          Analisi di Stockfish, in questo browser{#if found}, profondità {found.depth}{/if}. I numeri sono per il Bianco: una riga si gioca con un clic.
        </p>
      {/if}
    {/if}
  </div>
</section>

<section class="zone right free" aria-label="Scacchiera libera" in:zoneIn out:zoneOut>
  <header>
    <h2 class="big">Scacchiera libera</h2>
    <p class="soft" role="status" data-says>{over || (turn === 'white' ? 'Muove il Bianco.' : 'Muove il Nero.')} Muovi i pezzi di tutti e due.</p>
  </header>

  {#if written.length > 0}
    <ol class="moves narrow" aria-label="Le mosse" {@attach more} {@attach follow}>
      {#each written as move, i (i)}
        <li>
          <button type="button" class={{ on: i === at - 1 }} aria-current={i === at - 1 ? 'step' : undefined} onclick={() => show(i + 1, true)}>
            {#if move.n}<span class="n">{move.n}</span>{/if}{move.san}
          </button>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="soft none">Ancora nessuna mossa.</p>
  {/if}

  <Transport label="Le mosse sulla scacchiera" canBack={at > 0} canForward={at < steps.length} onback={() => show(at - 1)} onforward={() => show(at + 1)} onstart={() => show(0, true)} onend={() => show(steps.length, true)} />

  <div class="tools">
    <button type="button" class="b" onclick={flip}><Icon name="arrows-down-up" />Gira</button>
    <button type="button" class="b" data-clear onclick={askClear} aria-live="polite"><Icon name="skip-back" />{clearing ? 'Cancello le mosse?' : 'Da capo'}</button>
    <button type="button" class="b" onclick={() => copy(fen, 'Posizione (FEN)')}><Icon name="copy" />Copia la posizione</button>
    <button type="button" class="b" disabled={steps.length === 0} onclick={() => copy(pgnOf(free.line), 'Partita (PGN)')}><Icon name="copy" />Copia le mosse</button>
  </div>

  <form class="paste" onsubmit={openDraft}>
    <label for="free-paste">Incolla una posizione (FEN) o una partita (PGN)</label>
    <div class="row">
      <textarea id="free-paste" rows="2" bind:this={field} bind:value={draft} spellcheck="false" autocomplete="off" aria-describedby="free-said" placeholder="1. e4 e5 2. Cf3 …"></textarea>
      <button type="submit" class="b" disabled={draft.trim() === ''}>Apri</button>
    </div>
    <p class="soft said" id="free-said" role="status">{said}</p>
  </form>
</section>

<style>
  .free {
    container-type: size;
    gap: var(--s4);
    justify-content: safe center;
    overflow-y: auto;
    scrollbar-width: none;
  }
  .engine {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s3);
    margin-left: auto;
    width: min(100%, 26rem);
  }
  .value {
    font-size: clamp(3rem, 100cqw / 5, 5.6rem);
    font-weight: 700;
    line-height: 1;
  }
  .value.dim {
    opacity: 0.45;
  }
  .say {
    font-size: 1.25rem;
  }
  /* The three choices: the number, then the line; a line is played with a click. */
  .choices {
    display: flex;
    flex-direction: column;
    width: 100%;
  }
  .choices li {
    border-top: 1px solid var(--line);
  }
  .choices li:last-child {
    border-bottom: 1px solid var(--line);
  }
  .choice {
    display: grid;
    grid-template-columns: 4.2rem 1fr;
    align-items: baseline;
    gap: var(--s2);
    width: 100%;
    min-height: var(--hit);
    padding: 0.55rem 0;
  }
  .choice .n {
    font-size: 1.2rem;
    font-weight: 700;
  }
  .choice .line {
    color: var(--soft);
    font-size: 1.08rem;
    line-height: 1.45;
  }
  .choice:hover .line {
    color: var(--ink);
  }
  .by {
    font-size: 0.95rem;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: var(--s1);
  }
  .big {
    font-size: clamp(1.9rem, 100cqw / 9, 2.6rem);
    font-weight: 680;
    font-stretch: 112%;
    line-height: 1.1;
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 0 0.2rem;
    position: relative;
    min-height: 2.2rem;
    max-height: 13.2rem;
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
  .none {
    min-height: 2.2rem;
    line-height: 2.2rem;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2);
  }
  .paste {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    max-width: 34rem;
  }
  .paste label {
    color: var(--soft);
  }
  .row {
    display: flex;
    align-items: stretch;
    gap: var(--s2);
  }
  textarea {
    flex: 1;
    min-width: 0;
    padding: 0.6rem 0.8rem;
    border: 0;
    border-radius: var(--r-control);
    background: var(--fill);
    color: var(--ink);
    font: inherit;
    line-height: 1.4;
    resize: none;
  }
  textarea::placeholder {
    color: var(--soft);
  }
  .said {
    min-height: 1.5em;
  }
  /* A low zone: the air gives way first, then the list of the moves. */
  @container (max-height: 44rem) {
    .moves {
      max-height: 6.6rem;
    }
  }
  /* One column: a zone is as tall as what it holds. */
  :global(.narrow-layout) .free {
    container-type: inline-size;
    overflow-y: visible;
  }
  :global(.narrow-layout) .engine {
    margin-left: 0;
    width: 100%;
  }
</style>
