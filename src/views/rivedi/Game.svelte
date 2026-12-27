<script lang="ts">
  /*
   * One game, looked at again. On the left what Lichess says of the move on
   * the board, in words; in the middle the board; on the right a second
   * board that plays the line of Lichess; below, as wide as the window, the
   * whole game on one line. Every judgment, number and line shown here is
   * the one Lichess computed: see the skill `analisi`.
   */
  import { Chess } from 'chessops/chess';
  import { INITIAL_FEN, parseFen } from 'chessops/fen';
  import { parseSan } from 'chessops/san';
  import type { NormalMove } from 'chessops/types';
  import { isNormal } from 'chessops/types';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { hasLabel, KINDS, type MoveKind } from '../../board/kinds';
  import { motion } from '../../board/motion';
  import { moveNumber, toItalian } from '../../board/notation';
  import { replay, type Step } from '../../board/replay';
  import { LichessError } from '../../lichess/http.svelte';
  import { inDemo } from '../../lichess/who.svelte';
  import { endingOf, verdict } from '../../play/outcome';
  import { fetchGame, gameById } from '../../review/archive.svelte';
  import { judgeAttempt, type Attempt } from '../../review/find';
  import { mySide, opponentOf, timeLabel, type Phase, type StoredGame } from '../../review/game';
  import { chartHeight, clockAfter, colorAt, evalAfter, evalBefore, evalText, judgmentAt, moments, timeSpent, type Judgment } from '../../review/reading';
  import { sentenceFor, SEVERITY_LABEL } from '../../review/sentence';
  import { clockText, thinkText, timelineOf, valueAt } from '../../review/timeline';
  import { errorsOf } from '../../train/run.svelte';
  import { training } from '../../train/store.svelte';
  import { awaitAnalysis, onAnalysis, checkAgain, lichessGameUrl, stopWaiting, waiting } from '../../review/waiting.svelte';
  import { isTyping } from '../../ui/actions';
  import Icon from '../../ui/Icon.svelte';
  import { pathOf, restOf } from '../../openings/route';
  import { allowed } from '../../play/assistance.svelte';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { lightCues, playLight } from '../../ui/moveLight';
  import { notify } from '../../ui/notice.svelte';
  import { hrefFor } from '../../ui/route';
  import { remember } from '../../ui/router.svelte';
  import SideBoard from '../../ui/SideBoard.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Line, { type Segment } from './Line.svelte';
  import Timeline from './Timeline.svelte';

  interface Props {
    id: string;
    /** The move to open at, counted from 1; absent: the summary. */
    start?: number | undefined;
  }
  let { id, start }: Props = $props();

  let game = $state.raw<StoredGame | null>(null);
  let load = $state<'loading' | 'ready' | 'missing' | 'offline'>('loading');
  /** The move on the board; -1 is the summary, before the first move. */
  let ply = $state(-1);
  let attempts = $state(0);

  function open(wanted: string): () => void {
    let current = true;
    load = 'loading';
    game = null;
    // An analysis asked for this game is still awaited: this screen listens again.
    if (waiting.id === wanted) onAnalysis(arrivedHere);
    else stopWaiting();
    gameById(wanted).then(
      (found) => {
        if (!current) return;
        if (!found) return void (load = 'missing');
        game = found;
        load = 'ready';
        ply = start !== undefined && Number.isInteger(start) ? Math.max(-1, Math.min(found.sans.length - 1, start - 1)) : -1;
        // Kept from an earlier visit without analysis: Lichess may have made it since.
        if (!found.analysis)
          fetchGame(wanted).then(
            (fresh) => {
              if (current && fresh?.analysis) game = fresh;
            },
            () => {},
          );
      },
      (error: unknown) => {
        if (!current) return;
        // During a game nothing is asked, and this screen is closed anyway.
        load = error instanceof LichessError && error.kind === 'forbidden' ? 'loading' : 'offline';
      },
    );
    return () => (current = false);
  }
  $effect(() => {
    const wanted = id;
    void attempts;
    return untrack(() => open(wanted));
  });
  // Leaving does not stop the waiting: it only stops telling this screen.
  $effect(() => () => onAnalysis(null));
  // The address names another move of the same game: go there.
  $effect(() => {
    const wanted = start;
    untrack(() => {
      if (game && wanted !== undefined && Number.isInteger(wanted) && wanted - 1 !== ply) go(wanted - 1);
    });
  });

  /* ---------- the game, read ---------- */
  const steps = $derived.by((): Step[] => {
    if (!game) return [];
    try {
      return replay(game.sans);
    } catch {
      return [];
    }
  });
  const last = $derived(steps.length - 1);
  const line = $derived(game ? timelineOf(game) : null);
  const key = $derived(game ? moments(game) : []);
  /** My errors of this game that became exercises and are not learned yet. */
  const toTrain = $derived(game ? errorsOf(game.id, training.list).length : 0);
  const analysed = $derived(game?.analysis !== undefined);
  /** The moments with the position each one left on the board. */
  const pictures = $derived(key.flatMap((moment) => (steps[moment.ply] ? [{ moment, step: steps[moment.ply]! }] : [])));
  const mine = $derived(game ? mySide(game) : null);
  const theirs = $derived(game ? opponentOf(game) : null);
  const said = $derived(game ? verdict(endingOf(game.status, game.winner) ?? { winner: null, reason: 'closed' }, game.me) : null);

  function kindAt(at: number): MoveKind {
    if (!game || at < 0) return 'good';
    const judged = judgmentAt(game, at);
    if (judged) return judged.severity;
    return at === last && game.status === 'mate' ? 'mate' : 'good';
  }
  const label = (at: number): string => `${moveNumber(at + 1)}${toItalian(game?.sans[at] ?? '')}`;

  const judgment = $derived(game && ply >= 0 ? judgmentAt(game, ply) : null);
  const kind = $derived(kindAt(ply));
  const sentence = $derived(judgment && game ? sentenceFor(judgment, game.me) : null);
  const myMove = $derived(game !== null && ply >= 0 && colorAt(ply) === game.me);
  const upcoming = $derived(key.find((moment) => moment.ply > ply));

  /* ---------- the board and the light ---------- */
  let stopLight = (): void => {};

  /** Puts the board on a move without playing it. */
  function place(at: number): void {
    const board = stage.board;
    if (!board) return;
    stopLight();
    const step = steps[at];
    const shown = kindAt(at);
    if (!step) {
      board.setPosition(INITIAL_FEN);
      showLight({ type: 'ambient' });
      return;
    }
    board.setPosition(step.fen, step.move, shown);
    showLight(hasLabel(shown) ? { type: 'judgement', kind: shown, level: 'rest' } : { type: 'ambient' });
  }

  function go(target: number, keepPlaying = false): void {
    if (!game) return;
    if (!keepPlaying) stopPlay();
    find = null;
    const from = ply;
    const next = Math.max(-1, Math.min(last, target));
    ply = next;
    remember('rivedi', id, ...(next >= 0 ? [next + 1] : []));
    const board = stage.board;
    const step = steps[next];
    // One move forward from what the board shows is played, with its effect; anything else is shown at once.
    if (board && step && next === from + 1 && board.fen === step.fenBefore) {
      stopLight();
      const shown = kindAt(next);
      void board.play(step.move, shown);
      stopLight = playLight(lightCues(shown, motion.calm, 'judgement'));
    } else place(next);
  }

  // The board is taken when the game is read, and given back in order when the screen is left.
  $effect(() => {
    const board = stage.board;
    const current = game;
    if (!board || !current) return;
    void steps;
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera della partita');
      board.setOrientation(current.me);
      place(ply);
    });
    return () => {
      stopLight();
      stopPlay();
    };
  });

  /* ---------- playing the game by itself ---------- */
  let playing = $state(false);
  let playTimer: ReturnType<typeof setTimeout> | undefined;
  function stopPlay(): void {
    clearTimeout(playTimer);
    playing = false;
  }
  function schedule(): void {
    clearTimeout(playTimer);
    // A judged move takes the time of its effect before the next one.
    playTimer = setTimeout(
      () => {
        if (ply >= last) return stopPlay();
        go(ply + 1, true);
        schedule();
      },
      ply >= 0 && hasLabel(kindAt(ply)) ? 2400 : 1000,
    );
  }
  function togglePlay(): void {
    if (playing) return stopPlay();
    if (ply >= last) go(-1);
    playing = true;
    go(ply + 1, true);
    schedule();
  }

  /* ---------- find the move ---------- */
  let find = $state<{ ply: number; outcome: Attempt | null; revealed: boolean } | null>(null);
  const solved = $derived(find !== null && (find.outcome === 'best' || find.outcome === 'mate'));

  function startFind(): void {
    const board = stage.board;
    if (!board || !judgment) return;
    stopPlay();
    stopLight();
    find = { ply, outcome: null, revealed: false };
    board.setPosition(steps[ply]!.fenBefore, steps[ply - 1]?.move, 'good');
    showLight({ type: 'ambient' });
  }

  function attempt(judged: Judgment, move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const step = steps[judged.ply];
    if (!board || !step || !find) return;
    const pos = Chess.fromSetup(parseFen(step.fenBefore).unwrap()).unwrap();
    const outcome = judgeAttempt(pos, move, judged.bestSan, judged.san);
    find = { ...find, outcome };
    if (outcome === 'best' || outcome === 'mate') {
      // Earned here, where it has a certain meaning: it is the move Lichess gave.
      const earned: MoveKind = outcome === 'mate' ? 'mate' : 'best';
      void board.play(move, earned, meta);
      stopLight = playLight(lightCues(earned, motion.calm, 'judgement'));
    } else {
      board.setPosition(step.fenBefore, steps[judged.ply - 1]?.move, 'good');
      board.wrong(move);
    }
  }

  function reveal(): void {
    const board = stage.board;
    const judged = find && game ? judgmentAt(game, find.ply) : null;
    const step = judged ? steps[judged.ply] : undefined;
    if (!board || !judged || !step || !find) return;
    const pos = Chess.fromSetup(parseFen(step.fenBefore).unwrap()).unwrap();
    const best = parseSan(pos, judged.bestSan);
    find = { ...find, revealed: true };
    board.setPosition(step.fenBefore, steps[judged.ply - 1]?.move, 'good');
    if (best && isNormal(best)) void board.play(best, 'good');
  }

  // The board answers to the hand only while a move is being looked for.
  $effect(() => {
    const board = stage.board;
    const looking = find !== null && !find.revealed && !solved ? find.ply : null;
    const judged = looking !== null && game ? judgmentAt(game, looking) : null;
    if (!board || !judged) return;
    return attachInput(board, { movable: () => judged.color, onMove: (move, meta) => attempt(judged, move, meta) });
  });

  /* ---------- the analysis, when Lichess has not made it yet ---------- */
  function arrivedHere(fresh: StoredGame): void {
    game = fresh;
    ply = -1;
    remember('rivedi', id);
    notify('L’analisi di Lichess è arrivata.');
  }
  function askAnalysis(): void {
    if (game) awaitAnalysis(game, arrivedHere);
  }

  /* ---------- the second board ---------- */
  let tour = $state(0);
  const segments = $derived.by((): Segment[] => {
    const step = steps[ply];
    if (!judgment || !step || !game) return [];
    return [
      { id: 'lichess', name: 'Lichess giocava', fen: step.fenBefore, ply, sans: judgment.line },
      { id: 'game', name: 'In partita', fen: step.fenBefore, ply, sans: game.sans.slice(ply, ply + 6) },
    ];
  });

  /* ---------- words ---------- */
  const PHASES: readonly { id: Phase; name: string }[] = [
    { id: 'opening', name: 'Apertura' },
    { id: 'middlegame', name: 'Mediogioco' },
    { id: 'endgame', name: 'Finale' },
  ];
  const percent = (value: number | undefined): string => (value === undefined ? '' : `${Math.round(value)}%`);
  const facts = $derived.by(() => {
    if (!game || ply < 0) return [];
    const list: string[] = [];
    const before = evalBefore(game, ply);
    const after = evalAfter(game, ply);
    if (judgment && before && after) list.push(`Vantaggio del Bianco: da ${evalText(before)} a ${evalText(after)}`);
    else if (after) list.push(`Vantaggio del Bianco: ${evalText(after)}`);
    const spent = timeSpent(game, ply);
    const left = clockAfter(game, ply);
    if (spent !== null && left !== null) list.push(`Pensata ${thinkText(spent)}, restavano ${clockText(left)}`);
    return list;
  });
  /** How much of the bar on the edge of the board is White's, from 0 to 1. */
  const share = $derived.by(() => {
    if (!game || ply < 0) return 0.5;
    const value = valueAt(game, ply);
    return value ? (chartHeight(value) + 1) / 2 : null;
  });

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || !game || document.querySelector('dialog[open]')) return;
    const target = e.target instanceof Element ? e.target : null;
    if (find) {
      if (e.key === 'Escape') go(find.ply);
      return;
    }
    if (target?.closest('[role=radiogroup]')) return;
    const space = e.key === ' ' && !target?.closest('button, a');
    const to = e.key === 'ArrowRight' ? ply + 1 : e.key === 'ArrowLeft' ? ply - 1 : e.key === 'Home' ? -1 : e.key === 'End' ? last : null;
    if (to === null && !space) return;
    e.preventDefault();
    if (space) togglePlay();
    else if (to !== null) go(to);
  }
</script>

<svelte:window {onkeydown} />

<section class="zone left review" aria-label="La mossa" data-review={id} data-ply={ply} data-ready={load === 'ready'} in:zoneIn out:zoneOut>
  <a class="quiet back" href={hrefFor('rivedi')}><Icon name="arrow-left" />Partite</a>

  {#if load === 'missing'}
    <h2 class="headline">Questa partita non c’è.</h2>
    <p class="say">Lichess non la trova, oppure non è una partita di scacchi normali giocata da te.</p>
  {:else if load === 'offline'}
    <h2 class="headline">Lichess non risponde.</h2>
    <p class="say">La partita non è ancora in questo browser e senza rete non si può scaricare.</p>
    <button type="button" class="b" onclick={() => attempts++}><Icon name="arrow-clockwise" />Riprova</button>
  {:else if game && said && mine && theirs}
    <div class="words" aria-live="polite">
      {#if find}
        {#if solved}
          <div class="judged"><KindGlyph kind={find.outcome === 'mate' ? 'mate' : 'best'} /><h2 class="wide">{find.outcome === 'mate' ? 'Scacco matto' : 'La migliore'}</h2></div>
          <p class="say">
            {#if find.outcome === 'best'}È la mossa di Lichess: {toItalian(judgmentAt(game, find.ply)?.bestSan ?? '')}.{:else}Lichess ne indicava un’altra, ma questo è matto: di meglio non c’è.{/if}
          </p>
        {:else}
          <h2 class="headline">Trova la mossa</h2>
          <p class="say">
            {#if find.revealed}
              Lichess giocava {toItalian(judgmentAt(game, find.ply)?.bestSan ?? '')}.
            {:else if find.outcome === 'played'}
              È la mossa che hai giocato in partita. Lichess ne preferisce un’altra.
            {:else if find.outcome === 'other'}
              Lichess preferisce un’altra mossa. Riprova, oppure fattela mostrare.
            {:else}
              Muove il {colorAt(find.ply) === 'white' ? 'Bianco' : 'Nero'}. Qui Lichess non giocava {label(find.ply)}: che cosa, allora?
            {/if}
          </p>
        {/if}
      {:else if ply < 0}
        <h2 class="headline wide">{said.headline}</h2>
        <p class="say">
          {said.detail}. Contro <b>{theirs.name}</b>{#if theirs.rating}&nbsp;<span class="soft">({theirs.rating})</span>{/if}, <span class="wide">{timeLabel(game.clock)}</span>, con il {game.me === 'white' ? 'Bianco' : 'Nero'}.
        </p>
        {#if game.opening}
          <p class="soft opening">
            {game.opening.name}
            {#if allowed('openings')}<a class="quiet" href={hrefFor('aperture', ...restOf(game.me, pathOf(game.sans, game.opening.ply)))}><Icon name="tree-structure" />Rivedi l’apertura</a>{/if}
          </p>
        {/if}
        {#if analysed}
          {#if mine.accuracy !== undefined}
            <dl class="numbers">
              <div><dt>La tua precisione</dt><dd class="wide">{percent(mine.accuracy)}</dd></div>
              {#if theirs.accuracy !== undefined}<div><dt>La sua</dt><dd class="wide dim">{percent(theirs.accuracy)}</dd></div>{/if}
            </dl>
            {#if mine.phases}
              <p class="soft phases">
                {#each PHASES.filter((phase) => mine.phases?.[phase.id] !== undefined) as phase, i (phase.id)}{i > 0 ? ' · ' : ''}{phase.name} {percent(mine.phases[phase.id])}{/each}
              </p>
            {/if}
          {/if}
          <p class="say after">
            {#if key.length === 0}
              Lichess non segnala errori tuoi in questa partita.
            {:else if key.length === 1}
              Un momento da rivedere.
            {:else}
              {key.length} momenti da rivedere: i tuoi errori più pesanti secondo Lichess.
            {/if}
          </p>
        {:else if waiting.id === game.id && waiting.state === 'asking'}
          <p class="say after" role="status">
            {#if inDemo()}
              Nella demo l’analisi arriva da sola, tra pochi secondi.
            {:else}
              Su Lichess, sotto la scacchiera, apri «Analisi del computer» e premi «Richiedi un’analisi del computer». Appena è pronta, parte da sola qui.
            {/if}
            {#if waiting.offline}<span class="soft"> Lichess ora non risponde: riprovo tra poco.</span>{/if}
          </p>
        {:else if waiting.id === game.id && waiting.state === 'late'}
          <p class="say after" role="status">Non è ancora arrivata. Lichess analizza una partita alla volta e ha un limite al giorno: può volerci di più.</p>
        {:else}
          <p class="say after">
            Lichess non ha ancora analizzato questa partita. L’analisi si chiede sul suo sito, che si apre qui accanto: sotto la scacchiera, «Analisi del computer», poi «Richiedi un’analisi del computer».
          </p>
        {/if}
      {:else}
        {#if hasLabel(kind)}
          <div class="judged"><KindGlyph {kind} /><h2 class="wide">{judgment ? SEVERITY_LABEL[judgment.severity] : KINDS[kind].label}</h2></div>
        {/if}
        <p class={['move narrow', { alone: !hasLabel(kind) }]}>
          {label(ply)}{#if !myMove}<span class="soft whose">mossa di {theirs.name}</span>{/if}
        </p>
        {#if sentence}
          <p class="say">{sentence.change} {sentence.instead}</p>
        {:else if kind === 'mate'}
          <p class="say">{myMove ? 'Hai dato scacco matto.' : 'Hai subito scacco matto.'}</p>
        {/if}
        {#each facts as fact (fact)}<p class="soft fact">{fact}</p>{/each}
      {/if}
    </div>

    <div class="actions">
      {#if find}
        {#if solved || find.revealed}
          {#if upcoming}
            <button type="button" class="b primary main" onclick={() => go(upcoming.ply)}>Prossimo momento</button>
          {:else}
            <button type="button" class="b primary main" onclick={() => find && go(find.ply)}>Torna alla partita</button>
          {/if}
        {:else}
          <button type="button" class="b main" onclick={reveal}><Icon name="eye" />Mostrala</button>
        {/if}
        {#if upcoming || !(solved || find.revealed)}
          <button type="button" class="quiet" onclick={() => find && go(find.ply)}><Icon name="arrow-u-up-left" />Torna alla partita</button>
        {/if}
      {:else}
        {#if !analysed}
          {#if waiting.id === game.id && waiting.state === 'late'}
            <button type="button" class="b primary main" onclick={() => void checkAgain()}>Controlla di nuovo</button>
          {:else if waiting.id === game.id && waiting.state === 'asking'}
            <button type="button" class="b main" onclick={stopWaiting}>Smetti di aspettare</button>
          {:else if ply < 0}
            <button type="button" class="b primary main" onclick={askAnalysis}>Analizza su Lichess</button>
          {/if}
          {#if !inDemo() && waiting.id === game.id}
            <a class="quiet" href={lichessGameUrl(game)} target="scacchi-lichess" rel="noreferrer"><Icon name="arrow-up-right" />Riapri su Lichess</a>
          {/if}
        {:else if upcoming}
          <button type="button" class="b primary main" onclick={() => go(upcoming.ply)}>{ply < 0 ? (key.length === 1 ? 'Vai al momento' : 'Primo momento') : 'Prossimo momento'}</button>
        {:else if ply < 0}
          <button type="button" class="b primary main" onclick={() => go(0)}>Scorri la partita</button>
        {:else if toTrain > 0 && allowed('puzzles')}
          <!-- The review is over: its errors are the next thing to do. -->
          <a class="b primary main" href={hrefFor('allenati', 'errori', game.id)} data-train={toTrain}>{toTrain === 1 ? 'Allena questo errore' : `Allena questi ${toTrain} errori`}</a>
        {:else}
          <a class="b primary main" href={hrefFor('rivedi')}>Altre partite</a>
        {/if}
        <div class="row">
          <div class="nav">
            <button type="button" class="b icon" aria-label="Mossa precedente" title="Mossa precedente (←)" disabled={ply < 0} onclick={() => go(ply - 1)}><Icon name="caret-left" /></button>
            <button type="button" class="b icon" aria-label={playing ? 'Ferma' : 'Fai scorrere la partita'} title="Fai scorrere la partita (spazio)" aria-pressed={playing} onclick={togglePlay}>
              <Icon name={playing ? 'pause-fill' : 'play-fill'} />
            </button>
            <button type="button" class="b icon" aria-label="Mossa successiva" title="Mossa successiva (→)" disabled={ply >= last} onclick={() => go(ply + 1)}><Icon name="caret-right" /></button>
          </div>
          {#if judgment}
            <div class="more">
              {#if myMove}<button type="button" class="quiet" onclick={startFind}><Icon name="crosshair" />Trova la mossa</button>{/if}
              <button type="button" class="quiet" onclick={() => tour++}><Icon name="eye" />Mostrami perché</button>
            </div>
          {/if}
        </div>
      {/if}
    </div>

    {#if analysed && ply >= 0 && !find && share !== null}
      <div class={['bar', { flipped: game.me === 'black' }]} aria-hidden="true"><i style:transform="scaleY({share})"></i></div>
    {/if}
  {/if}
</section>

<section class="zone right review" aria-label="Il seguito" in:zoneIn out:zoneOut>
  {#if game && load === 'ready'}
    {#if find && !(solved || find.revealed)}
      <p class="soft hidden-line">La linea di Lichess resta nascosta finché cerchi la mossa.</p>
    {:else if segments.length > 0}
      <Line {segments} orientation={game.me} {tour} />
    {:else if pictures.length > 0}
      <h3>I momenti</h3>
      <ol class="moments">
        {#each pictures as { moment, step } (moment.ply)}
            <li>
              <button type="button" onclick={() => go(moment.ply)}>
                <SideBoard fen={step.fen} move={step.move} orientation={game.me} label="Posizione dopo {label(moment.ply)}" />
                <span class="cap"><KindGlyph kind={moment.severity} /><span><b class="narrow">{label(moment.ply)}</b><span class="soft">{SEVERITY_LABEL[moment.severity]}</span></span></span>
              </button>
            </li>
        {/each}
      </ol>
    {/if}
  {/if}
</section>

<div class="strip" in:zoneIn out:zoneOut>
  {#if game && line && load === 'ready'}
    <Timeline {line} {ply} {label} onpick={(at) => go(at)} veiled={find !== null && !(solved || find.revealed)} />
  {/if}
</div>

<style>
  /* Both zones stop where the line of the game begins. */
  .review {
    bottom: calc(100vh - var(--by) - var(--bs));
    padding-top: 2.2vh;
    padding-bottom: 0;
  }
  .zone.left.review {
    gap: var(--s3);
  }
  .back {
    align-self: flex-start;
    margin-top: -0.6rem;
  }
  .words {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    min-height: 0;
  }
  .headline {
    font-size: clamp(2.2rem, 100cqw / 8.4, 4.4rem);
    font-weight: 760;
    line-height: 0.98;
    text-wrap: balance;
  }
  /* The judgment of Lichess: the largest thing on the screen. */
  .judged {
    display: flex;
    align-items: center;
    gap: clamp(0.6rem, 3cqw, 1.2rem);
    font-size: clamp(1.1rem, 100cqw / 16, 2.3rem);
  }
  .judged h2 {
    font-size: 1.5em;
    font-weight: 760;
    line-height: 1;
  }
  .move {
    font-size: 1.7rem;
    font-weight: 620;
    line-height: 1.2;
  }
  .move.alone {
    font-size: clamp(2.2rem, 100cqw / 8.4, 4rem);
    font-weight: 700;
  }
  .whose {
    margin-left: 0.8rem;
    font-size: 1rem;
    font-stretch: 100%;
    font-weight: 450;
  }
  .say {
    max-width: 30ch;
    font-size: clamp(1.05rem, 100cqw / 22, 1.42rem);
    line-height: 1.42;
    text-wrap: pretty;
  }
  .say b {
    font-weight: 640;
  }
  .say.after {
    margin-top: var(--s3);
  }
  .opening {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s1) var(--s4);
    margin-top: calc(var(--s2) * -1);
  }
  .numbers {
    display: flex;
    gap: var(--s6);
    margin-top: var(--s3);
  }
  dt {
    color: var(--soft);
  }
  dd {
    font-size: clamp(1.8rem, 100cqw / 10, 3rem);
    font-weight: 700;
    line-height: 1.1;
  }
  dd.dim {
    color: var(--soft);
  }
  .fact {
    font-size: 1rem;
  }
  .actions {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s3);
    margin-top: auto;
    padding-bottom: 1.6vh;
  }
  .actions .main {
    width: auto;
    min-width: min(100%, 16rem);
    min-height: 3.6rem;
    padding-inline: 1.6rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s5);
  }
  .nav {
    display: flex;
    gap: var(--s2);
  }
  .more {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s5);
  }
  /* The advantage, on the edge of the board: light for White, dark for Black. */
  .bar {
    position: fixed;
    top: var(--by);
    left: calc(var(--bx) - 0.75rem);
    width: 0.3rem;
    height: var(--bs);
    overflow: hidden;
    border-radius: 0.15rem;
    background: #2a2c29;
  }
  .bar i {
    position: absolute;
    inset: 0;
    background: var(--ink);
    transform-origin: 50% 100%;
    transition: transform var(--settle) var(--out);
  }
  .bar.flipped i {
    transform-origin: 50% 0;
  }
  :global(.calm) .bar i {
    transition: none;
  }

  .zone.right.review {
    gap: var(--s3);
  }
  h3 {
    min-height: var(--hit);
    font-size: 1.35rem;
    font-weight: 640;
    font-stretch: 108%;
    line-height: var(--hit);
  }
  .hidden-line {
    margin-top: var(--s7);
    max-width: 26ch;
    font-size: 1.15rem;
  }
  .moments {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--s5);
    max-width: 62rem;
  }
  .moments button {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    width: 100%;
    border-radius: 0.5rem;
    transition: transform var(--quick) var(--out);
  }
  .moments button:hover {
    transform: translateY(-0.2rem);
  }
  .cap {
    display: flex;
    align-items: center;
    gap: var(--s3);
    font-size: 0.9rem;
  }
  .cap > span {
    display: flex;
    flex-direction: column;
    font-size: 1rem;
    line-height: 1.3;
  }
  .cap b {
    font-size: 1.12rem;
    font-weight: 700;
  }

  .strip {
    position: fixed;
    z-index: 4;
    top: calc(var(--by) + var(--bs) + 1.6vh);
    right: 1.6rem;
    bottom: 1.2vh;
    left: calc(var(--rail) + 1.2rem);
  }

  :global(.narrow-layout) .review {
    bottom: auto;
  }
  :global(.narrow-layout) .zone.left.review {
    order: 1;
  }
  :global(.narrow-layout) .strip {
    position: relative;
    inset: auto;
    order: 2;
    height: 11rem;
    margin: 0 1.1rem;
  }
  :global(.narrow-layout) .zone.right.review {
    order: 3;
  }
  :global(.narrow-layout) .bar {
    display: none;
  }
  :global(.narrow-layout) .moments {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
</style>
