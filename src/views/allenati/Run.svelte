<script lang="ts">
  /*
   * A run through positions. In the middle the board with the position to
   * solve; on the right what is asked, and further away the next two,
   * already there but without a word about them; on the left the ones done.
   * When one is done the whole row moves on by one place.
   *
   * The right move of an error of mine is the move that was given as best,
   * by Lichess or by the engine; the right move of a puzzle is its solution;
   * a move that mates is right by the rules. Another move in an error of
   * mine is looked at by the engine, here: within 2 points of its own choice
   * it is as good, and counts as right; otherwise its answer is shown. In a
   * puzzle any other move is only "another move": the puzzle is Lichess's.
   */
  import { Chess } from 'chessops/chess';
  import { makeFen, parseFen } from 'chessops/fen';
  import { parseSan } from 'chessops/san';
  import type { NormalMove } from 'chessops/types';
  import { isNormal } from 'chessops/types';
  import { makeUci, parseUci } from 'chessops/util';
  import { tick, untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';

  import { attachInput } from '../../board/input';
  import { KINDS, type MoveKind } from '../../board/kinds';
  import { motion } from '../../board/motion';
  import { toItalian } from '../../board/notation';
  import { opinionOf } from '../../engine/probe';
  import { dueLines } from '../../openings/shelf';
  import { openShelf, shelves } from '../../openings/shelf.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import { archive } from '../../review/archive.svelte';
  import { judgeAttempt } from '../../review/find';
  import { sourceOf } from '../../train/exercises';
  import { checkMove, labelFor } from '../../train/puzzles';
  import { aboutOf, begin, complete, itemsFor, knowGame, puzzlesFor, run, settle, tally, type Done, type Mode } from '../../train/run.svelte';
  import { after, inDays, type Outcome } from '../../train/schedule';
  import { itemId, sessionSentence, type Item } from '../../train/session';
  import { sideOf, solved as solvedShot, waiting as waitingShot } from '../../train/shots';
  import { training } from '../../train/store.svelte';
  import { puzzlesAllowed, supply } from '../../train/supply.svelte';
  import { themeName } from '../../train/themes';
  import { isTyping } from '../../ui/keys';
  import { paced, unhurried } from '../../ui/pace.svelte';
  import { fly, FLY_MS } from '../../ui/fly';
  import Icon from '../../ui/Icon.svelte';
  import Retry from '../../ui/Retry.svelte';
  import Waiting from '../../ui/Waiting.svelte';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { lightCues, playLight } from '../../ui/moveLight';
  import { hrefFor } from '../../ui/route';
  import SideBoard from '../../ui/SideBoard.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  /** `from`: what the run is about when it is not everything: a game, a phase of it (`aboutOf`). */
  let { mode, from = '' }: { mode: Mode; from?: string } = $props();
  const about = $derived(aboutOf(mode, from));
  const PHASE_NAME = { opening: 'dell’apertura', middlegame: 'del mediogioco', endgame: 'del finale' } as const;

  /* ---------- the run ---------- */
  let started = $state(false);
  /** «Riprova» when no puzzle came: the run is prepared again from the start. */
  let attempts = $state(0);
  $effect(() => {
    const wanted = mode;
    const about = aboutOf(mode, from) ? from : '';
    void attempts;
    if (!training.ready || !archive.ready) return;
    let current = true;
    untrack(() => {
      started = false;
      const go = (): void => {
        if (!current) return;
        begin(wanted, about);
        started = true;
      };
      // A run left half way goes on from where it was.
      if (run.mode === wanted && run.from === about && !run.finished && run.items.length > 0) return go();
      // My errors are in this browser; puzzles have to be here before the first one is needed.
      void Promise.all([settle(), puzzlesFor(wanted, about), knowGame(wanted, about)]).then(go);
    });
    return () => (current = false);
  });

  // An empty run fills up when something arrives after it began: the first games, the puzzles.
  $effect(() => {
    if (!started || run.items.length > 0) return;
    void training.list;
    void supply.state;
    untrack(() => {
      if (itemsFor(mode, from).length > 0) begin(mode, from);
    });
  });

  const item = $derived(started ? run.current : null);
  const key = $derived(item ? itemId(item) : '');
  const finished = $derived(started && run.finished);
  /** The lines of the openings due today: offered when the session is over. */
  $effect(() => {
    void openShelf();
  });
  const lines = $derived(allowed('openings') && shelves.ready ? dueLines(shelves.now, training.today).length : 0);
  const recent = $derived([...run.done].reverse().slice(0, 3));

  /* ---------- the position on the board ---------- */
  /** `looking`: the engine is looking at a move of mine that is not the one given. */
  type Phase = 'lead' | 'think' | 'wrong' | 'looking' | 'solved' | 'shown';
  let phase = $state<Phase>('think');
  let mistakes = $state(0);
  let helped = $state(false);
  let earned = $state<MoveKind | null>(null);
  let said = $state('');
  /** Solved with another move, which the engine puts beside its own. */
  let fine = $state(false);
  /** How the engine answers a move of mine that has better: the position after its reply. */
  let answer = $state.raw<{ fen: string; before: string; move: NormalMove; san: string } | null>(null);
  let pos = Chess.default();
  let step = 0;
  let last: NormalMove | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let auto: ReturnType<typeof setTimeout> | undefined;
  let stopLight = (): void => {};
  let flights: (() => void)[] = [];

  const outcome = (): Outcome => (mistakes > 0 ? 'wrong' : helped ? 'helped' : 'right');
  const open = $derived(phase === 'think' || phase === 'wrong');
  const over = $derived(phase === 'solved' || phase === 'shown');
  const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

  function setUp(now: Item): void {
    const board = stage.board;
    if (!board) return;
    mistakes = 0;
    helped = false;
    earned = null;
    said = '';
    fine = false;
    answer = null;
    step = 0;
    last = undefined;
    stopLight();
    showLight({ type: 'ambient' });
    board.host.setAttribute('aria-label', 'Scacchiera dell’esercizio');
    board.setOrientation(sideOf(now));
    if (now.kind === 'error') {
      pos = at(now.exercise.fen);
      board.setPosition(now.exercise.fen);
      phase = 'think';
      return;
    }
    // The opponent's last move is played on the board: it is what creates the chance.
    const puzzle = now.puzzle;
    pos = at(puzzle.start);
    last = puzzle.lead;
    board.setPosition(puzzle.fen);
    phase = 'lead';
    timer = setTimeout(
      () => {
        void board.play(puzzle.lead, 'good');
        phase = 'think';
      },
      motion.calm ? 0 : paced(760),
    );
  }

  $effect(() => {
    const board = stage.board;
    void key;
    if (!board) return;
    const now = untrack(() => item);
    if (!now) return;
    untrack(() => setUp(now));
    return () => {
      clearTimeout(timer);
      clearTimeout(auto);
      stopLight();
    };
  });

  /** A right move that ends the position: its label, its light, and the row moves on by itself if nothing went wrong. */
  function finish(move: NormalMove, label: MoveKind | null, meta: { dropped: boolean }): void {
    const board = stage.board;
    if (!board) return;
    earned = label;
    // The mate is the short one here: the row moves on when it always did.
    void board.play(move, label ?? 'good', label === 'mate' ? { ...meta, flight: 'short' } : meta);
    if (label) stopLight = playLight(lightCues(label, motion.calm, 'judgement', board.impact));
    phase = 'solved';
    if (outcome() === 'right') auto = setTimeout(() => void advance(), label ? unhurried(label === 'brilliant' ? 3600 : 2600) : paced(1300));
  }

  function refuse(move: NormalMove, text: string): void {
    const board = stage.board;
    if (!board) return;
    mistakes++;
    said = text;
    phase = 'wrong';
    board.setPosition(makeFen(pos.toSetup()), last, 'good');
    board.wrong(move);
  }

  /** The opponent's answer in a puzzle, then it is my move again. */
  function reply(now: Extract<Item, { kind: 'puzzle' }>): void {
    const board = stage.board;
    const answer = parseUci(now.puzzle.solution[step] ?? '');
    if (!board || !answer || !isNormal(answer)) return;
    phase = 'lead';
    timer = setTimeout(
      () => {
        pos.play(answer);
        last = answer;
        step++;
        void board.play(answer, 'good');
        phase = mistakes > 0 ? 'wrong' : 'think';
      },
      motion.calm ? 0 : paced(520),
    );
  }

  function tryMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const now = item;
    if (!board || !now || !open) return;
    if (now.kind === 'error') {
      const result = judgeAttempt(pos, move, now.exercise.bestSan, now.exercise.played);
      if (result === 'best' || result === 'mate') return finish(move, result === 'mate' ? 'mate' : 'best', meta);
      const source = sourceOf(now.exercise);
      if (result === 'played') return refuse(move, `È la mossa che hai giocato in partita. ${source} ne preferisce un’altra.`);
      if (!allowed('engine')) return refuse(move, `${source} preferisce un’altra mossa.`);
      return consider(now, move, meta);
    }
    const result = checkMove(pos, move, now.puzzle.solution[step]!);
    if (result === 'other') return refuse(move, 'Non è la mossa di questo puzzle.');
    pos.play(move);
    last = move;
    step++;
    if (result === 'mate' || step >= now.puzzle.solution.length) {
      return finish(move, labelFor(now.puzzle, { firstTry: outcome() === 'right', mate: pos.isCheckmate(), myRating: supply.rating }), meta);
    }
    said = '';
    void board.play(move, 'good', meta);
    reply(now);
  }

  /** Another move in an error of mine: it stays on the board while the engine looks at it. */
  function consider(now: Extract<Item, { kind: 'error' }>, move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    if (!board) return;
    const source = sourceOf(now.exercise);
    const before = makeFen(pos.toSetup());
    phase = 'looking';
    said = 'Stockfish guarda la tua mossa.';
    answer = null;
    void board.play(move, 'good', meta);
    void opinionOf(before, makeUci(move)).then((opinion) => {
      if (item !== now || phase !== 'looking') return;
      // No engine after all: what could be said before it existed.
      if (!opinion) return refuse(move, `${source} preferisce un’altra mossa.`);
      if (opinion.fine) {
        fine = true;
        said = '';
        phase = 'solved';
        if (outcome() === 'right') auto = setTimeout(() => void advance(), unhurried(3200));
        return;
      }
      refuse(move, 'C’è di meglio: per Stockfish questa mossa perde più di 2 punti di probabilità di vittoria.');
      const reply = opinion.reply[0];
      const after = at(opinion.fen);
      const answered = reply ? parseSan(after, reply) : undefined;
      if (!reply || !answered || !isNormal(answered)) return;
      after.play(answered);
      answer = { fen: makeFen(after.toSetup()), before: opinion.fen, move: answered, san: reply };
    });
  }

  /** "Mostrami la mossa": the board plays it. The exercise stays where it was in the calendar. */
  function reveal(): void {
    const board = stage.board;
    const now = item;
    if (!board || !now || !open) return;
    helped = true;
    said = '';
    answer = null;
    board.setPosition(makeFen(pos.toSetup()), last, 'good');
    const move = now.kind === 'error' ? parseSan(pos, now.exercise.bestSan) : parseUci(now.puzzle.solution[step] ?? '');
    if (!move || !isNormal(move)) return;
    pos.play(move);
    last = move;
    step++;
    void board.play(move, 'good');
    if (now.kind === 'puzzle' && step < now.puzzle.solution.length) reply(now);
    else phase = 'shown';
  }

  // The board answers to the hand only while a move is being looked for.
  $effect(() => {
    const board = stage.board;
    const now = item;
    if (!board || !now || !open) return;
    const me = sideOf(now);
    return attachInput(board, { movable: () => me, onMove: tryMove });
  });

  /* ---------- the row moves on ---------- */
  let doneEls = $state<HTMLElement[]>([]);
  let nextEls = $state<HTMLElement[]>([]);
  const still = (): boolean => motion.calm || document.documentElement.classList.contains('narrow-layout');

  async function advance(): Promise<void> {
    clearTimeout(auto);
    const board = stage.board;
    const now = item;
    if (!board || !now || !over) return;
    for (const stop of flights) stop();
    flights = [];
    const boardBox = board.host.getBoundingClientRect();
    const nextBox = nextEls[0]?.getBoundingClientRect();
    const upcoming = run.next[0];
    complete(outcome(), earned);
    if (still()) return;
    await tick();
    // One movement: the position just done shrinks into its place on the left, the next one grows in from the right.
    const slot = doneEls[0]?.getBoundingClientRect();
    if (slot) flights.push(fly(solvedShot(now), boardBox, slot));
    if (upcoming && nextBox) flights.push(fly(waitingShot(upcoming), nextBox, boardBox, true));
  }
  $effect(() => () => {
    for (const stop of flights) stop();
  });
  const flown = (node: Element, { delay, duration }: { delay: number; duration: number }) => fade(node, still() ? { duration: 0 } : { delay, duration });
  const slide = (node: Element, fromTo: { from: DOMRect; to: DOMRect }) => flip(node, fromTo, { duration: still() ? 0 : FLY_MS });

  /* ---------- words ---------- */
  const total = $derived(run.items.length);
  const number = $derived(Math.min(total, run.done.length + 1));
  const turn = $derived(item ? (sideOf(item) === 'white' ? 'Muove il Bianco.' : 'Muove il Nero.') : '');
  /** When an error of mine comes back, worked out before it is stored: the same rule. */
  const back = $derived.by(() => {
    if (!item || item.kind !== 'error' || !over) return '';
    const next = after(item.exercise, outcome(), training.today);
    return next.learned ? 'Imparata: da sola non torna più.' : `Torna ${inDays(next.due, training.today)}.`;
  });
  const OUTCOME: Readonly<Record<Outcome, string>> = { right: 'Al primo colpo', wrong: 'Non al primo colpo', helped: 'Con aiuto' };
  const caption = (d: Done): string => {
    if (d.item.kind !== 'error' || d.due === undefined) return OUTCOME[d.outcome];
    return `${OUTCOME[d.outcome]} · ${d.learned ? 'imparata' : `torna ${inDays(d.due, training.today)}`}`;
  };
  const summary = $derived(finished ? sessionSentence(tally()).split('. ') : []);
  const BACK: Readonly<Record<Mode, string>> = { sessione: 'La sessione di oggi', errori: 'I miei errori', puzzle: 'Puzzle di Lichess' };

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector('dialog[open]')) return;
    const target = e.target instanceof Element ? e.target : null;
    if ((e.key === 'Enter' || e.key === ' ') && over && !target?.closest('button, a')) {
      e.preventDefault();
      void advance();
    }
  }
</script>

<svelte:window {onkeydown} />

<section class="zone left run" aria-label="Posizioni fatte" in:zoneIn out:zoneOut>
  <a class="quiet back" href={hrefFor('allenati')}><Icon name="arrow-left" />Allenati</a>
  {#if started && total > 0}
    <p class="count" aria-label={finished ? `${total} posizioni fatte` : `Posizione ${number} di ${total}`}>
      <b class="wide">{finished ? total : number}</b><span class="soft">di {total}</span>
    </p>
    <ol class="ticks" aria-hidden="true">
      {#each run.items as entry, i (itemId(entry))}
        <li class={[run.done[i]?.outcome ?? (i === run.done.length ? 'now' : 'todo')]}></li>
      {/each}
    </ol>
    <ol class="done">
      {#each recent as d, i (itemId(d.item))}
        <li animate:slide in:flown={{ delay: FLY_MS - 40, duration: 120 }} style:--fade={1 - i * 0.22}>
          <div class="thumb" bind:this={doneEls[i]}>
            <SideBoard {...solvedShot(d.item)} label="Posizione fatta" />
          </div>
          <p class="soft">
            {#if d.label}<span class="earned"><KindGlyph kind={d.label} /></span>{/if}
            <span>{caption(d)}</span>
          </p>
        </li>
      {/each}
    </ol>
  {/if}
</section>

<section class="zone right run" aria-label="La posizione" data-run={mode} data-item={key} data-phase={finished ? 'finished' : started ? phase : 'loading'} in:zoneIn out:zoneOut>
  <div class="info" aria-live="polite">
    {#if !started}
      <p class="soft" role="status">{attempts > 0 || supply.state === 'loading' ? 'Chiedo i puzzle a Lichess…' : 'Preparo le posizioni…'}</p>
      {#if supply.state === 'loading'}<Waiting purpose="puzzles" what="i puzzle" />{/if}
    {:else if total === 0}
      <h2 class="big">{mode === 'puzzle' && supply.state === 'rate' ? 'Una pausa di un minuto.' : 'Niente da fare, per ora.'}</h2>
      <p class="soft">
        {#if mode === 'puzzle'}
          {supply.state === 'permission' ? 'Per i puzzle di Lichess serve un permesso in più: si dà da Allenati.' : supply.state === 'rate' ? 'Troppe richieste: Lichess chiede di aspettare.' : 'Lichess non ha mandato puzzle: non risponde, o ha risposto con un errore. Riprova tra poco.'}
        {:else if mode === 'errori'}
          {about?.phase ? 'Di questa fase della partita non c’è nessun errore da allenare.' : about ? 'Di questa partita non c’è nessun errore da allenare.' : 'Nessun errore in scadenza e nessuno nuovo. Arrivano dalle partite analizzate.'}
        {:else}
          Nessun errore in scadenza, e i puzzle di Lichess adesso non arrivano.
        {/if}
      </p>
      <div class="acts">
        <!-- The puzzles did not come: asked again here, without going out and in. -->
        {#if mode !== 'errori' && puzzlesAllowed() && supply.state !== 'ready' && supply.state !== 'permission'}<Retry onclick={() => attempts++} />{/if}
        <a class="b primary" href={hrefFor('gioca')}><Icon name="sword" />Gioca</a>
      </div>
    {:else if finished}
      <p class="soft kind">{about?.phase ? `Gli errori ${PHASE_NAME[about.phase]}` : about?.theme ? `Puzzle di Lichess sul ${about.theme === 'endgame' ? 'finale' : 'mediogioco'}` : about ? 'Gli errori di questa partita' : BACK[mode]}</p>
      <h2 class="big wide">{summary[0]}.</h2>
      <p class="then">{summary.slice(1).join('. ')}</p>
      {#if supply.waiting > 0}<p class="soft">{supply.waiting === 1 ? 'Un risultato aspetta' : `${supply.waiting} risultati aspettano`} la rete per arrivare a Lichess.</p>{/if}
      {#if about?.game && (about.phase || about.theme)}
        <!-- Asked for from the summary of a game: back there, where it shows they were done. -->
        <a class="b primary main" href={hrefFor('rivedi', about.game)} data-back="summary">Torna al riepilogo</a>
        <a class="b" href={hrefFor('gioca')}>Gioca</a>
      {:else}
        <a class="b primary main" href={hrefFor('gioca')}>Gioca</a>
      {/if}
      {#if lines > 0}<a class="b" href={hrefFor('aperture', 'ripasso')}>{lines === 1 ? 'Ripassa 1 linea di apertura' : `Ripassa ${lines} linee di apertura`}</a>{/if}
      <a class="quiet" href={hrefFor('allenati')}><Icon name="barbell" />Torna ad Allenati</a>
    {:else if item}
      <p class="soft kind">
        {#if item.kind === 'error'}Dalla tua partita contro {item.exercise.opponent}{:else}Puzzle di Lichess{/if}
      </p>
      {#if over && earned}
        <h2 class="big label"><KindGlyph kind={earned} /><span class="wide">{KINDS[earned].label}</span></h2>
      {:else if phase === 'solved'}
        <h2 class="big">{fine ? 'Va bene anche questa.' : 'Risolto.'}</h2>
      {:else if phase === 'shown'}
        <h2 class="big">Ecco la mossa.</h2>
      {:else}
        <h2 class="big">{item.kind === 'error' ? `Trova la mossa di ${sourceOf(item.exercise)}.` : 'Trova la mossa.'}</h2>
      {/if}

      {#if over}
        {#if item.kind === 'error'}
          {#if fine}<p class="then">Per Stockfish vale quanto la sua scelta, entro 2 punti di probabilità di vittoria.</p>{/if}
          <p class="then">{sourceOf(item.exercise)} giocava <b class="narrow">{toItalian(item.exercise.bestSan)}</b>. In partita avevi giocato <span class="narrow">{toItalian(item.exercise.played)}</span>.</p>
          <p class="soft">{back}</p>
          <a class="quiet" href={hrefFor('rivedi', item.exercise.gameId, item.exercise.ply + 1)}><Icon name="eye" />Apri la partita</a>
        {:else}
          <p class="then">Temi secondo Lichess: {item.puzzle.themes.map((theme) => themeName(theme)).join(', ') || 'nessuno'}.</p>
          <p class="soft">
            Puzzle da {item.puzzle.rating} punti. {supply.rated ? 'Conta sul tuo punteggio puzzle.' : 'Non conta sul tuo punteggio puzzle.'}
          </p>
          <a class="quiet" href="https://lichess.org/training/{item.puzzle.id}" target="_blank" rel="noopener"><Icon name="arrow-up-right" />Aprilo su Lichess</a>
        {/if}
        <button type="button" class="b primary main" onclick={() => void advance()}>{run.done.length + 1 >= total ? 'Fine' : 'Avanti'}</button>
      {:else}
        <p class="then">{turn}</p>
        <p class="said" role="status">{said}</p>
        {#if answer && phase === 'wrong'}
          <div class="answer">
            <div class="thumb"><SideBoard fen={answer.fen} move={answer.move} before={answer.before} orientation={sideOf(item)} label="Come risponde Stockfish alla tua mossa" /></div>
            <p class="soft">Stockfish risponde <b class="narrow">{toItalian(answer.san)}</b>.</p>
          </div>
        {/if}
        <button type="button" class="quiet" onclick={reveal} disabled={!open}><Icon name="lightbulb" />Mostrami la mossa</button>
      {/if}
    {/if}
  </div>

  {#if started && !finished && run.next.length > 0}
    <div class="next" aria-label="Le prossime">
      <p class="soft">Poi</p>
      <ol>
        {#each run.next as upcoming, i (itemId(upcoming))}
          <li animate:slide in:flown={{ delay: 160, duration: 260 }}>
            <div class="thumb" bind:this={nextEls[i]}><SideBoard {...waitingShot(upcoming)} label="Una delle prossime posizioni" /></div>
          </li>
        {/each}
      </ol>
    </div>
  {/if}
</section>

<style>
  .run {
    gap: var(--s4);
  }
  /* ----- left: how far along, and what is done ----- */
  .left.run {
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
    margin: 0;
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
  .done {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--s3);
    min-height: 0;
    width: 100%;
    margin: var(--s3) 0 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
  }
  .done li {
    display: flex;
    flex: none;
    flex-direction: row-reverse;
    align-items: flex-end;
    gap: var(--s3);
    width: 100%;
    opacity: var(--fade);
  }
  .done .thumb {
    flex: none;
    width: clamp(6rem, 42cqw, 12.5rem);
  }
  .done p {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.4rem;
    min-width: 0;
    font-size: max(13px, 0.95rem);
    text-wrap: balance;
  }
  .earned {
    font-size: 0.8rem;
  }

  /* ----- right: what is asked, then the next two ----- */
  .right.run {
    flex-direction: row;
    align-items: stretch;
    gap: clamp(1rem, 5cqw, 4rem);
  }
  .info {
    display: flex;
    flex: 0 1 25rem;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: var(--s3);
    min-width: min(100%, 15rem);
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
  .label {
    display: flex;
    align-items: center;
    gap: 0.35em;
  }
  .label :global(.glyph) {
    font-size: 0.5em;
  }
  .then {
    max-width: 30ch;
    font-size: 1.3rem;
    line-height: 1.3;
    text-wrap: pretty;
  }
  .said {
    min-height: 2.9em;
    max-width: 30ch;
    font-size: 1.1rem;
    font-weight: 560;
    line-height: 1.3;
  }
  /* How the engine answers a move that has better: a small board and one line, beside what was said. */
  .answer {
    display: flex;
    align-items: center;
    gap: var(--s4);
  }
  .answer .thumb {
    flex: none;
    width: 9rem;
  }
  .b.main {
    margin-top: var(--s4);
    max-width: 19rem;
  }
  .next {
    display: flex;
    flex: 0 1 15rem;
    flex-direction: column;
    justify-content: center;
    gap: var(--s2);
    min-width: 7rem;
    margin-left: auto;
  }
  .next ol {
    display: flex;
    flex-direction: column;
    gap: var(--s4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .next li:nth-child(2) {
    opacity: 0.6;
  }
  /* A docked window: there is room for what is asked, not for what comes later. */
  @container (max-width: 30rem) {
    .next {
      display: none;
    }
  }

  :global(.narrow-layout) .left.run {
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
  :global(.narrow-layout) .done,
  :global(.narrow-layout) .next {
    display: none;
  }
  :global(.narrow-layout) .said {
    min-height: 0;
  }
  /* On a phone the way forward comes right after what happened: nothing to scroll for. */
  :global(.narrow-layout) .info .b.main {
    order: 1;
    margin-top: 0;
  }
  :global(.narrow-layout) .info > .soft:not(.kind),
  :global(.narrow-layout) .info > a.quiet {
    order: 2;
  }
  :global(.narrow-layout) .kind {
    display: none;
  }
  /* What to do when there is nothing to train: ask again, or play. */
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2) var(--s3);
  }
</style>
