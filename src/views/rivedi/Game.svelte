<script lang="ts">
  /*
   * One game, looked at again. Each place answers one question. On the left,
   * what happened: what the analysis says of the move on the board, in words.
   * In the middle, what it costs: the board, which acts out the answer to an
   * error and then goes back to the move. On the right, what was there to
   * play: a second board with the better move. Below, as wide as the window,
   * the whole game on one line.
   *
   * A game opens on its last position and goes back by itself to the moment
   * it turned (`review/why.ts`), once in a visit.
   *
   * The analysis is the one of Lichess when it has made one, and otherwise
   * the one Stockfish makes in this browser: it starts by itself, and the
   * line of the advantage grows as it goes. The labels are worked out here
   * from its values (`review/reading.ts`), every move has its words
   * (`review/sentence.ts`), and before the first move stands the summary,
   * phase by phase (`review/summary.ts`). Everything is told from my side.
   * Who judged is said once, small. See the skill `analisi`.
   */
  import { openProfile } from '../../profile/card.svelte';
  import { more } from '../../ui/more';
  import { Chess } from 'chessops/chess';
  import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
  import { makeSan, parseSan } from 'chessops/san';
  import type { NormalMove } from 'chessops/types';
  import { isNormal } from 'chessops/types';
  import { makeUci } from 'chessops/util';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { hasLabel, KINDS, type MoveKind } from '../../board/kinds';
  import HowDecided from './HowDecided.svelte';
  import { motion } from '../../board/motion';
  import { moveNumber, toItalian } from '../../board/notation';
  import { forcedMoves, replay, type Step } from '../../board/replay';
  import { LichessError } from '../../lichess/http.svelte';
  import { leadInWords, materialAt } from '../../play/material';
  import { endingOf, verdict } from '../../play/outcome';
  import { analyse, awaiting, engine, needsAnalysis, needsEngine, replyTo, withAnalysis } from '../../engine/analysis.svelte';
  import { opinionOf, probe } from '../../engine/probe';
  import { sanLine, wholeGame } from '../../engine/record';
  import type { Found } from '../../engine/uci';
  import { whyNot } from '../../lichess/why';
  import { fade } from 'svelte/transition';
  import { fetchGame, gameById } from '../../review/archive.svelte';
  import { judgeAttempt, type Attempt } from '../../review/find';
  import { mySide, opponentOf, timeLabel, type Entry, type Praise, type StoredGame } from '../../review/game';
  import { consequenceOf } from '../../review/material';
  import { betterAt, chartHeight, clockAfter, colorAt, heavier, judgmentAt, moments, seenBy, standBefore, timeSpent, verdictAt, type Judgment, type Verdict } from '../../review/reading';
  import { arrange, asideOf, ASIDE_MOVES, asksFor, knownFirst, type Aside, type Looked } from '../../review/beside';
  import { praiseSentence, sentenceFor, SEVERITY_LABEL, signedEval, standing, stays, wordsFor } from '../../review/sentence';
  import { exerciseOf, summaryOf } from '../../review/summary';
  import { hasActed, hasRewound, hasSeen, markActed, markRewound, markSeen } from '../../review/visit';
  import { betterTitle, insteadLine, nextMoment, REWIND_MS, rewindTimes, rewindTo, sceneOf } from '../../review/why';
  import { clockText, thinkText, timelineOf, valueAt } from '../../review/timeline';
  import { phaseErrors, puzzlesDone, wordOf } from '../../train/phases.svelte';
  import { errorsOf } from '../../train/run.svelte';
  import { inDays } from '../../train/schedule';
  import { training } from '../../train/store.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { italianOf } from '../../openings/italian';
  import { learnRest, pathOf, restOf } from '../../openings/route';
  import { allowed } from '../../play/assistance.svelte';
  import { navKey, stepTo } from '../../ui/keys';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { showLight } from '../../ui/light.svelte';
  import Waiting from '../../ui/Waiting.svelte';
  import { lightCues, playLight } from '../../ui/moveLight';
  import { paced, unhurried } from '../../ui/pace.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { remember } from '../../ui/router.svelte';
  import { stage } from '../../ui/stage.svelte';
  import Transport from '../../ui/Transport.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Line, { type Segment } from './Line.svelte';
  import Timeline from './Timeline.svelte';

  interface Props {
    id: string;
    /** The move to open at, counted from 1; absent: the summary. */
    start?: number | undefined;
  }
  let { id, start }: Props = $props();

  /** The game as the archive has it; `game`, below, is the same with what the engine has found so far. */
  let base = $state.raw<StoredGame | null>(null);
  let load = $state<'loading' | 'ready' | 'missing' | 'offline'>('loading');
  /** Why the game could not be read from Lichess: a headline and a sentence that says what to do. */
  let trouble = $state({ title: '', why: '' });
  /** The move on the board; -1 is the summary, before the first move. */
  let ply = $state(-1);
  let attempts = $state(0);

  function open(wanted: string): () => void {
    let current = true;
    load = 'loading';
    base = null;
    gameById(wanted).then(
      (found) => {
        if (!current) return;
        if (!found) return void (load = 'missing');
        base = found;
        load = 'ready';
        ply = start !== undefined && Number.isInteger(start) ? Math.max(-1, Math.min(found.sans.length - 1, start - 1)) : -1;
        openSummary(found);
        if (ply >= 0) arrive(ply, false);
        // No analysis yet: the engine starts at once, here. Nothing to press, nowhere to go. A game
        // Lichess analysed keeps its judgments: the engine only looks for the labels Lichess has not.
        if (needsEngine(found)) analyse(found);
        // Analysed by Lichess: nothing more to ask it.
        if (found.analysis && !found.by) return;
        // Lichess may know more of the game by now: the clocks, the opening, or an analysis of its
        // own, which takes the place of the engine's.
        fetchGame(wanted).then(
          (fresh) => {
            if (current && fresh && (needsAnalysis(found) || (fresh.analysis && !fresh.by))) base = fresh;
          },
          () => {},
        );
      },
      (error: unknown) => {
        if (!current) return;
        // During a game nothing is asked, and this screen is closed anyway. If it is still here in a
        // moment (the section was shut only for an instant) the game is asked for again: a screen
        // never stays on «Chiedo la partita…» with nobody asking.
        if (error instanceof LichessError && error.kind === 'forbidden') {
          load = 'loading';
          setTimeout(() => {
            if (current) attempts++;
          }, 1000);
          return;
        }
        const kind = error instanceof LichessError ? error.kind : '';
        trouble = {
          title: kind === 'network' ? 'Lichess non risponde.' : kind === 'rate' ? 'Un momento.' : 'La partita non arriva.',
          why: `La partita non è ancora in questo browser. ${whyNot(error, 'scaricarla')}`,
        };
        load = 'offline';
      },
    );
    return () => (current = false);
  }
  $effect(() => {
    const wanted = id;
    void attempts;
    return untrack(() => open(wanted));
  });
  // The address names another move of the same game: go there.
  $effect(() => {
    const wanted = start;
    untrack(() => {
      if (game && wanted !== undefined && Number.isInteger(wanted) && wanted - 1 !== ply) go(wanted - 1);
    });
  });

  /* ---------- the analysis, while it arrives ---------- */
  /** What the engine is doing with this game, if it was asked. */
  const work = $derived(engine.jobs[id]);
  const latest = $derived(base ? withAnalysis(base) : null);
  /**
   * What is being looked at does not change under the eyes. The second pass
   * may judge a move differently: the move on the board keeps the judgment it
   * had when it was reached, and the summary the numbers it first showed,
   * until the player moves on.
   */
  let held: { at: number; entry?: Entry; whole?: StoredGame; praise?: Praise | 'awaited' | null } | null = null;
  /**
   * The moves of which Stockfish may still say more than the numbers do
   * (Geniale, Grande mossa, La migliore): until it has, their word is not
   * given, so that it is given once.
   */
  const pending = $derived(base && needsEngine(base) ? awaiting(id) : []);
  /** The engine is about to be asked for this game (it is, as soon as the game is read): every move is still to be looked at. */
  const unasked = $derived(base !== null && needsEngine(base) && work === undefined && allowed('engine'));
  const awaitedAt = (at: number): boolean => unasked || pending.includes(at);
  const sameEntry = (a: Entry, b: Entry): boolean => a.cp === b.cp && a.mate === b.mate && a.judgment === b.judgment && a.best === b.best;
  const game = $derived.by((): StoredGame | null => {
    const now = latest;
    const at = ply;
    if (!now || !now.analysis) return now;
    if (held?.at !== at) held = { at };
    if (at < 0) {
      if (now.by !== 'stockfish' || !wholeGame(now)) return now;
      held.whole ??= now;
      // The numbers stay; a label found meanwhile is one more thing to go and see.
      return held.whole.labels === now.labels ? held.whole : { ...held.whole, labels: now.labels };
    }
    let shown = now;
    const entry = now.analysis[at];
    if (now.by === 'stockfish' && entry) {
      held.entry ??= entry;
      if (!sameEntry(held.entry, entry)) {
        const analysis = [...now.analysis];
        analysis[at] = held.entry;
        shown = { ...shown, analysis };
      }
    }
    // The same for a label: one that arrives while its move is on the board waits for the next visit,
    // unless the move was said to be still looked at: then this is its word, given now for the first time.
    const praise = now.labels?.[at] ?? null;
    if (held.praise === undefined) held.praise = praise ?? (awaitedAt(at) ? 'awaited' : null);
    if (praise && held.praise === null) {
      const labels = { ...now.labels };
      delete labels[at];
      shown = { ...shown, labels };
    }
    return shown;
  });
  /** Whose judgments these are: every sentence names it. */
  const source = $derived(game?.by === 'stockfish' ? 'Stockfish' : 'Lichess');
  /** The whole game has been looked at: the summary and the moments can be shown. */
  const whole = $derived(game !== null && wholeGame(game));
  /**
   * Nothing more is on its way for this game: the engine has finished with
   * it, or cannot work on it now. Only then the columns of the summary say
   * their points and offer their exercise: a praise or an exercise that came
   * later would push down what is being read.
   */
  const settled = $derived(
    base !== null && whole && (!needsEngine(base) || work === undefined || work.stage === 'done' || work.stage === 'failed' || (work.stage === 'waiting' && !allowed('engine'))),
  );
  /** The first pass is still on its way through the game. */
  const analysing = $derived(base !== null && needsAnalysis(base) && !whole && work !== undefined && (work.stage === 'first' || (work.stage === 'waiting' && allowed('engine'))));

  /* ---------- the game, read ---------- */
  /**
   * The moves as positions. They change only when the moves do: the game is a
   * new object every time the engine has something more to say, and the board
   * must not be put back on its position, cutting what it is showing, for that.
   */
  const played = $derived(game ? `${game.id} ${game.sans.join(' ')}` : '');
  const steps = $derived.by((): Step[] => {
    void played;
    const sans = untrack(() => game?.sans);
    if (!sans) return [];
    try {
      return replay(sans);
    } catch {
      return [];
    }
  });
  const side = $derived(game?.me);
  const last = $derived(steps.length - 1);
  /** The moves that were the only legal ones: nothing else is said of them. */
  const forced = $derived(forcedMoves(steps));
  const line = $derived(game ? timelineOf(game, 16, forced) : null);
  const key = $derived(game && whole ? moments(game) : []);
  /** My errors of this game that became exercises and are not learned yet. */
  const toTrain = $derived(game ? errorsOf(game.id, training.list).length : 0);
  const mine = $derived(game ? mySide(game) : null);
  const theirs = $derived(game ? opponentOf(game) : null);
  const said = $derived(game ? verdict(endingOf(game.status, game.winner) ?? { winner: null, reason: 'closed' }, game.me) : null);

  /** What is said of a move: one label, the strongest (`verdictAt`). */
  const verdictOf = (at: number): Verdict | null => (game && at >= 0 ? verdictAt(game, at, forced[at]) : null);
  /** Ottima, Buona, Da manuale and the only move are words beside the board: on it they are a move like any other. */
  const SHOWN: Readonly<Partial<Record<Verdict, MoveKind>>> = { mate: 'mate', brilliant: 'brilliant', great: 'great', blunder: 'blunder', mistake: 'mistake', inacc: 'inacc', best: 'best' };
  function kindAt(at: number): MoveKind {
    // Geniale and Grande mossa with their whole effect; La migliore with its one quiet ring.
    return SHOWN[verdictOf(at) ?? 'good'] ?? 'good';
  }
  /** La migliore is said without stopping: no light, no pause, no large word. */
  const loud = (shown: MoveKind): boolean => hasLabel(shown) && shown !== 'best';
  const label = (at: number): string => `${moveNumber(at + 1)}${toItalian(game?.sans[at] ?? '')}`;

  const told = $derived(verdictOf(ply));
  /** The move on the board as an error, when that is what is said of it. */
  const judgment = $derived(game && (told === 'blunder' || told === 'mistake' || told === 'inacc') ? judgmentAt(game, ply) : null);
  const kind = $derived(kindAt(ply));
  /** A label Lichess does not give: always the engine's, and its sentence says so. */
  const praise = $derived(game && (told === 'brilliant' || told === 'great') ? (game.labels?.[ply] ?? null) : null);
  const myMove = $derived(game !== null && ply >= 0 && colorAt(ply) === game.me);
  /** Stockfish has not finished with the move on the board, and what it finds may change its word: no word yet. */
  const looking = $derived(ply >= 0 && (told === null || told === 'book' || told === 'excellent' || told === 'good') && awaitedAt(ply));
  /** The move the game goes back to, and «Vai alla mossa decisiva» leads to: the heaviest error the summary speaks of. */
  const decisive = $derived(game && whole ? rewindTo(game) : null);
  /** Counts the moments seen in this visit (they are remembered in a module: the screen can be taken away and put back). */
  let seenCount = $state(0);
  $effect(() => {
    if (!game || ply < 0 || !key.some((moment) => moment.ply === ply) || hasSeen(game.id, ply)) return;
    markSeen(game.id, ply);
    untrack(() => (seenCount += 1));
  });
  /** Where the main action leads: from the summary to the decisive move, then to my other moments in the order of the game, none twice. */
  const upcoming = $derived.by(() => {
    void seenCount;
    if (!game) return undefined;
    if (ply < 0) return decisive ? { ply: decisive.ply } : undefined;
    const id = game.id;
    const next = nextMoment(key.map((moment) => moment.ply), ply, (at) => hasSeen(id, at));
    return next === null ? undefined : { ply: next };
  });

  /* ---------- the board and the light ---------- */
  let stopLight = (): void => {};
  // What I draw with the right button stays with its move for as long as this game is open.
  $effect(() => stage.board?.rememberShapes());

  /** Puts the board on a move without playing it. */
  function place(at: number): void {
    const board = stage.board;
    if (!board) return;
    stopLight();
    // The summary is not a position of its own: the board stands where the game ended, or where it turned.
    const on = at < 0 ? shownAt : at;
    const step = steps[on];
    const shown = kindAt(on);
    if (!step) {
      board.setPosition(INITIAL_FEN);
      showLight({ type: 'ambient' });
      return;
    }
    board.setPosition(step.fen, step.move, shown);
    // An error of the opponent the game was won on: the room is green, as when the game went back to it.
    if (at < 0 && aim && !aim.mine && on === aim.ply) showLight({ type: 'lead', mine: true });
    else showLight(loud(shown) ? { type: 'judgement', kind: shown, level: 'rest' } : { type: 'ambient' });
  }

  /** `quick`: a key is being held down, and the moves go by without an effect each. */
  function go(target: number, keepPlaying = false, quick = false): void {
    if (!game) return;
    if (!keepPlaying) stopPlay();
    endRewind(false);
    stopScene();
    peek = null;
    find = null;
    trial = null;
    const from = ply;
    const next = Math.max(-1, Math.min(last, target));
    // Back before the first move by hand: the summary, over the starting position.
    if (next < 0 && from >= 0) shownAt = -1;
    ply = next;
    remember('rivedi', id, ...(next >= 0 ? [next + 1] : []));
    const board = stage.board;
    const step = steps[next];
    // From the summary the first move is played from the starting position, whatever the board was showing.
    if (board && step && !quick && from < 0 && next === 0) board.setPosition(INITIAL_FEN);
    // One move forward from what the board shows is played, with its effect; anything else is shown at once.
    const plays = board !== undefined && step !== undefined && !quick && next === from + 1 && board.fen === step.fenBefore;
    if (board && step && plays) {
      stopLight();
      const shown = kindAt(next);
      void board.play(step.move, shown);
      if (loud(shown)) stopLight = playLight(lightCues(shown, motion.calm, 'judgement', board.impact));
      else showLight({ type: 'ambient' });
    } else place(next);
    arrive(next, plays);
  }

  // The board is taken when the game is read, and given back in order when the screen is left.
  $effect(() => {
    const board = stage.board;
    const me = side;
    if (!board || !me) return;
    void steps;
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera della partita');
      board.setOrientation(me);
      place(ply);
    });
    return () => {
      stopLight();
      stopPlay();
      endRewind(false);
      stopScene();
    };
  });
  // The move on the board is judged while it is looked at (the engine got there): its mark follows.
  let marked: { at: number; kind: MoveKind } = { at: -2, kind: 'good' };
  $effect(() => {
    const now = { at: ply, kind };
    untrack(() => {
      if (now.at >= 0 && now.at === marked.at && now.kind !== marked.kind && centre === 'quiet' && peek === null && !find && !trial && !playing) place(now.at);
      marked = now;
    });
  });

  /* ---------- the summary: the game goes back to where it turned ---------- */
  /**
   * The move the board shows while the summary is open: the last one and,
   * once the game has gone back, the one it turned on. -1 is the starting position.
   */
  let shownAt = $state(-1);
  /** Where the game turned: my first moment, or the heaviest error of the opponent. Null: nowhere, or nobody knows yet. */
  let aim = $state.raw<{ ply: number; mine: boolean } | null>(null);
  /**
   * The rewind. `wait`: the last position, before anything moves. `back`: the
   * words at the sides are gone and the moves are taken back. `fly`: the move
   * the game turned on leaves the board and falls. `here`: «Qui.».
   */
  let rewind = $state<'no' | 'wait' | 'back' | 'fly' | 'here'>('no');
  let rewindTimers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, run: () => void): void => void rewindTimers.push(setTimeout(run, ms));
  /** Before the words go, how long the last position stands; and how long the word «Qui.» does. */
  const STANDS = 700;
  const HERE = 1250;

  /**
   * Called when a game is read. The game goes back only when it opens on its
   * summary and the judgments are there already: if the engine is still at
   * work the last position stays, and nothing moves by itself when it has
   * finished. Once in a visit; opened again, the game is found where it turned.
   */
  function openSummary(found: StoredGame): void {
    endRewind(false);
    stopScene();
    peek = null;
    shownAt = found.sans.length - 1;
    aim = null;
    if (ply >= 0 || found.sans.length === 0) return;
    const read = withAnalysis(found);
    const stop = wholeGame(read) ? rewindTo(read) : null;
    if (!stop) return;
    aim = stop;
    if (hasRewound(found.id) || motion.calm) {
      markRewound(found.id);
      shownAt = stop.ply;
      return;
    }
    // Read while the screen is on its way out: the last position stays, and nothing is set going.
    if (left) return;
    rewind = 'wait';
    later(STANDS, () => goBack(found.id, stop));
  }

  /** The light of who was ahead after the move at `at`: nothing under half a pawn. */
  function leadLight(at: number): void {
    const value = game ? seenBy(valueAt(game, at), game.me) : null;
    const height = value ? chartHeight(value) : 0;
    const now = value && 'mate' in value ? Math.sign(value.mate) : Math.abs(height) < 0.08 ? 0 : Math.sign(height);
    showLight(now === 0 ? { type: 'ambient' } : { type: 'lead', mine: now > 0 });
  }

  function goBack(gameId: string, stop: { ply: number; mine: boolean }): void {
    const board = stage.board;
    if (!board || steps.length === 0) return endRewind(true);
    markRewound(gameId);
    rewind = 'back';
    // The words go first; then the board leans back and the moves are taken back, quickly and then slower.
    later(300, () => {
      const from = steps.length - 1;
      const count = from - stop.ply + 1;
      const total = Math.min(REWIND_MS, Math.max(1500, paced(REWIND_MS)));
      board.lean(true);
      leadLight(from);
      const times = rewindTimes(count, total);
      times.forEach((at, i) =>
        later(at, () => {
          const on = from - i;
          const step = steps[on]!;
          board.back(step.fenBefore, step.move, steps[on - 1]?.move, 200);
          shownAt = on - 1;
          leadLight(on - 1);
        }),
      );
      // The last move taken back has landed: the board straightens, and the move the game turned on leaves it.
      later((times.at(-1) ?? 0) + 230, () => {
        board.lean(false);
        later(170, () => {
          const step = steps[stop.ply]!;
          const shown = kindAt(stop.ply);
          if (board.fen !== step.fenBefore) board.setPosition(step.fenBefore, steps[stop.ply - 1]?.move, 'good');
          rewind = 'fly';
          void board.play(step.move, shown, { flight: 'full' });
          shownAt = stop.ply;
          const lands = board.impact;
          stopLight();
          if (stop.mine) stopLight = playLight(lightCues(shown, motion.calm, 'judgement', lands));
          else later(lands, () => showLight({ type: 'lead', mine: true }));
          later(lands, () => (rewind = 'here'));
          later(lands + HERE, () => (rewind = 'no'));
        });
      });
    });
  }

  /**
   * Ends the rewind wherever it is: the board stands where the game turned.
   * `show`: put the board there now; otherwise whoever ends it is about to put it elsewhere.
   */
  function endRewind(show: boolean): void {
    for (const timer of rewindTimers) clearTimeout(timer);
    rewindTimers = [];
    if (rewind === 'no') return;
    const begun = rewind !== 'wait';
    const flown = rewind === 'here';
    rewind = 'no';
    stage.board?.lean(false);
    // Nothing had moved yet: the last position stays, and the game will go back another time.
    if (!begun) return;
    if (aim) shownAt = aim.ply;
    // Landed already: the board is there, and what is left of the effect goes on.
    if (show && !flown) {
      stopLight();
      place(-1);
    }
  }
  // A click or a key takes it to its end; what was pressed then does what it does.
  $effect(() => {
    if (rewind === 'no') return;
    const skip = (): void => endRewind(true);
    window.addEventListener('pointerdown', skip, true);
    return () => window.removeEventListener('pointerdown', skip, true);
  });

  /* ---------- the middle: what an error costs, acted on the board ---------- */
  /**
   * `effect`: the move has just been played with its effect. `scene`: the
   * answer to it is being acted. Meanwhile the second board waits, dimmed:
   * never two things moving at once.
   */
  let centre = $state<'quiet' | 'effect' | 'scene'>('quiet');
  /** The scene: how many moves of the answer are on the board. */
  let scene = $state.raw<{ ply: number; on: number } | null>(null);
  /** A move of the answer shown on the board because it was pressed. */
  let peek = $state<number | null>(null);
  let centreTimer: ReturnType<typeof setTimeout> | undefined;
  let sceneTimer: ReturnType<typeof setTimeout> | undefined;
  /** Something was pressed since this move was reached: an answer of the engine that comes later does not start the scene. */
  let touched = false;
  let reached = -2;
  /**
   * The effect is over and the engine has not answered yet: the second board
   * goes on waiting for a while, so that the scene and its move never move
   * together. After that the scene is a press away.
   */
  let awaited = false;
  const ANSWER_WITHIN = 2500;
  /** How long the effect of an error takes, before the scene. */
  const EFFECT: Readonly<Partial<Record<MoveKind, number>>> = { blunder: 1900, mistake: 1200, inacc: 700 };
  $effect(() => {
    const touch = (): void => {
      touched = true;
      // Nothing will start by itself now: the second board need not wait.
      if (awaited) settle();
    };
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    return () => {
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
    };
  });

  /** The scene starts by itself once for each error in a visit, never for an imprecision, and never with animations off. */
  const actsAlone = (at: number): boolean =>
    judgment !== null && judgment.ply === at && judgment.severity !== 'inacc' && !motion.calm && !playing && !find && !trial && !touched && peek === null && !hasActed(id, at);

  /** The middle has nothing more to say: the second board is lit. */
  function settle(): void {
    clearTimeout(centreTimer);
    awaited = false;
    centre = 'quiet';
  }

  /** A move has been reached: `withEffect`, played with its effect. */
  function arrive(at: number, withEffect: boolean): void {
    settle();
    touched = false;
    reached = at;
    const wait = at >= 0 ? EFFECT[kindAt(at)] : undefined;
    if (wait === undefined || motion.calm || left) return;
    centre = 'effect';
    centreTimer = setTimeout(
      () => {
        if (ply !== at) return;
        if (!actsAlone(at)) return settle();
        if (punish) return playScene();
        // The engine is still looking at the answer: a little longer, and then the scene is only a press away.
        if (silent === at || !allowed('engine')) return settle();
        awaited = true;
        centreTimer = setTimeout(settle, ANSWER_WITHIN);
      },
      withEffect ? wait : 380,
    );
  }

  function stopScene(): void {
    clearTimeout(sceneTimer);
    scene = null;
    settle();
  }

  /**
   * Acts the answer to the error on the board: each move leaves the board a
   * little and falls on its square, in the colour of the error, when what it
   * costs can be counted; otherwise two moves, moved as any move. Then the
   * pieces go home. The move the screen is on never changes.
   */
  function playScene(): void {
    const board = stage.board;
    const acted = punish;
    const at = ply;
    const step = steps[at];
    if (!board || !acted || !step) return;
    stopPlay();
    stopScene();
    stopLight();
    peek = null;
    markActed(id, at);
    place(at);
    centre = 'scene';
    scene = { ply: at, on: 0 };
    const tint = kindAt(at);
    const alive = (): boolean => scene?.ply === at && ply === at;
    const home = (left: number): void => {
      if (!alive()) return;
      if (left === 0) {
        place(at);
        return stopScene();
      }
      const move = acted.steps[left - 1]!;
      board.back(move.fenBefore, move.move, left >= 2 ? acted.steps[left - 2]!.move : step.move, 240);
      sceneTimer = setTimeout(() => home(left - 1), left === 1 ? 260 : 150);
    };
    const next = (k: number): void => {
      if (!alive()) return;
      const move = acted.steps[k];
      if (!move) {
        // Everything has been shown: it stands a moment, then the pieces go home.
        scene = { ply: at, on: 0 };
        return home(acted.steps.length);
      }
      void board.play(move.move, 'good', acted.certain ? { flight: 'low', tint } : {});
      scene = { ply: at, on: k + 1 };
      sceneTimer = setTimeout(() => next(k + 1), acted.certain && board.impact > 0 ? board.impact + unhurried(650) : unhurried(1000));
    };
    sceneTimer = setTimeout(() => next(0), 420);
  }

  /** A move of the answer, pressed: its position on the board, until it is pressed again. */
  function showPeek(k: number): void {
    const board = stage.board;
    const move = punish?.steps[k];
    if (!board || !move) return;
    stopPlay();
    stopScene();
    stopLight();
    if (peek === k) {
      peek = null;
      return place(ply);
    }
    peek = k;
    board.setPosition(move.fen, move.move, 'good');
    showLight({ type: 'ambient' });
  }

  /* ---------- playing the game by itself ---------- */
  let playing = $state(false);
  let playTimer: ReturnType<typeof setTimeout> | undefined;
  function stopPlay(): void {
    clearTimeout(playTimer);
    playing = false;
  }
  /**
   * The screen starts to leave. It stays in the document while it fades, and
   * its effects are torn down only afterwards: whatever moves the board by
   * itself stops now, because the board is already someone else's.
   */
  function leaving(): void {
    left = true;
    endRewind(false);
    stopScene();
    stopPlay();
  }
  // Not a reactive value: it is read by what runs while the screen is no longer followed.
  let left = false;
  // And when the screen is gone for good, whatever was still waiting is called off, whether or not the game had been read.
  $effect(() => leaving);
  function schedule(): void {
    clearTimeout(playTimer);
    // A judged move takes the time of its effect before the next one, at any pace.
    playTimer = setTimeout(
      () => {
        if (ply >= last) return stopPlay();
        go(ply + 1, true);
        if (ply >= last) return stopPlay();
        schedule();
      },
      ply >= 0 && loud(kindAt(ply)) ? unhurried(kindAt(ply) === 'brilliant' ? 3200 : 2400) : paced(1000),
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
  /**
   * `fine`: another move, which the engine puts within 2 points of its own
   * choice: as good. `better`: another move, and the engine has better; its
   * answer to it goes on the second board.
   */
  type Tried = Attempt | 'fine' | 'better';
  let find = $state.raw<{ ply: number; outcome: Tried | null; revealed: boolean; looking?: boolean; answer?: { fen: string; sans: readonly string[] } } | null>(null);
  const solved = $derived(find !== null && (find.outcome === 'best' || find.outcome === 'mate' || find.outcome === 'fine'));
  /** The error whose better move is being looked for. */
  const finding = $derived(find && game ? judgmentAt(game, find.ply) : null);
  let asked = 0;

  function startFind(): void {
    const board = stage.board;
    if (!board || !judgment) return;
    stopPlay();
    stopScene();
    stopLight();
    peek = null;
    trial = null;
    asked++;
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
    const back = (): void => {
      board.setPosition(step.fenBefore, steps[judged.ply - 1]?.move, 'good');
      board.wrong(move);
    };
    if (outcome === 'best' || outcome === 'mate') {
      find = { ply: find.ply, outcome, revealed: false };
      // Earned here, where it has a certain meaning: it is the move that was given as best.
      const earned: MoveKind = outcome === 'mate' ? 'mate' : 'best';
      void board.play(move, earned, meta);
      stopLight = playLight(lightCues(earned, motion.calm, 'judgement', board.impact));
    } else if (outcome === 'other' && allowed('engine')) {
      // Another move: the engine looks at it, here, while it stays on the board.
      const mine = ++asked;
      const at = find.ply;
      find = { ply: at, outcome: null, revealed: false, looking: true };
      void board.play(move, 'good', meta);
      void opinionOf(step.fenBefore, makeUci(move)).then((opinion) => {
        if (mine !== asked || find?.ply !== at) return;
        if (!opinion) {
          // No engine after all: what could be said before it existed.
          find = { ply: at, outcome: 'other', revealed: false };
          return back();
        }
        if (opinion.fine) return void (find = { ply: at, outcome: 'fine', revealed: false });
        find = { ply: at, outcome: 'better', revealed: false, ...(opinion.reply.length > 0 ? { answer: { fen: opinion.fen, sans: opinion.reply } } : {}) };
        back();
      });
    } else {
      find = { ply: find.ply, outcome, revealed: false };
      back();
    }
  }

  function reveal(): void {
    const board = stage.board;
    const judged = find && game ? judgmentAt(game, find.ply) : null;
    const step = judged ? steps[judged.ply] : undefined;
    if (!board || !judged || !step || !find) return;
    const pos = Chess.fromSetup(parseFen(step.fenBefore).unwrap()).unwrap();
    const best = parseSan(pos, judged.bestSan);
    asked++;
    find = { ply: find.ply, outcome: find.outcome, revealed: true };
    board.setPosition(step.fenBefore, steps[judged.ply - 1]?.move, 'good');
    if (best && isNormal(best)) void board.play(best, 'good');
  }

  // The board answers to the hand only while a move is being looked for.
  $effect(() => {
    const board = stage.board;
    const looking = find !== null && !find.revealed && !solved && !find.looking ? find.ply : null;
    const judged = looking !== null && game ? judgmentAt(game, looking) : null;
    if (!board || !judged) return;
    return attachInput(board, { movable: () => judged.color, onMove: (move, meta) => attempt(judged, move, meta) });
  });

  /* ---------- try here ---------- */
  /**
   * From any position of the game the pieces can be moved freely, for both
   * sides, and the engine says what it thinks of each position reached. One
   * gesture goes back to the game: the button, Esc, or any move of the line.
   */
  let trial = $state.raw<{ from: number; fen: string; last?: NormalMove; sans: readonly string[]; found: Found | null; thinking: boolean; over: string } | null>(null);

  /** What the rules say of a position where the game is over; empty otherwise. */
  function overAt(fen: string): string {
    const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    if (pos.isCheckmate()) return 'Scacco matto.';
    if (pos.isStalemate()) return 'Stallo: patta.';
    return pos.isInsufficientMaterial() ? 'Patta: nessuno può dare matto.' : '';
  }
  function look(fen: string): void {
    const mine = ++asked;
    void probe(fen).then((found) => {
      if (mine === asked && trial?.fen === fen) trial = { ...trial, found, thinking: false };
    });
  }
  function startTrial(): void {
    const board = stage.board;
    if (!board || !game) return;
    stopPlay();
    endRewind(false);
    stopScene();
    stopLight();
    peek = null;
    find = null;
    const fen = steps[ply]?.fen ?? INITIAL_FEN;
    const over = overAt(fen);
    trial = { from: ply, fen, sans: [], found: null, thinking: over === '', over };
    place(ply);
    showLight({ type: 'ambient' });
    if (!over) look(fen);
  }
  function tryMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    if (!board || !trial) return;
    const pos = Chess.fromSetup(parseFen(trial.fen).unwrap()).unwrap();
    const san = makeSan(pos, move);
    pos.play(move);
    const fen = makeFen(pos.toSetup());
    const over = overAt(fen);
    void board.play(move, 'good', meta);
    trial = { from: trial.from, fen, last: move, sans: [...trial.sans, san], found: trial.found, thinking: over === '', over };
    if (!over) look(fen);
    else asked++;
  }
  /** Where the trial stands for White, from the engine or from the rules. */
  const trialValue = $derived.by(() => {
    if (!trial) return null;
    if (trial.over) return trial.over.startsWith('Scacco') ? { mate: trial.fen.split(' ')[1] === 'w' ? -0.0001 : 0.0001 } : { cp: 0 };
    return trial.thinking ? null : (trial.found?.eval ?? null);
  });
  /** The moves tried, numbered from where the game was left. */
  const trialMoves = $derived(trial ? trial.sans.map((san, i) => `${i === 0 || (trial!.from + 1 + i) % 2 === 0 ? moveNumber(trial!.from + 2 + i) : ''}${toItalian(san)}`).join(' ') : '');

  $effect(() => {
    const board = stage.board;
    const fen = trial && !trial.over ? trial.fen : null;
    if (!board || fen === null) return;
    return attachInput(board, { movable: () => (fen.split(' ')[1] === 'b' ? 'black' : 'white'), onMove: tryMove });
  });

  /**
   * A move with a label of its own, played again with its whole effect: the board goes back
   * to the position before it, waits a moment, and the move is made as the first time.
   */
  let againTimer: ReturnType<typeof setTimeout> | undefined;
  function again(): void {
    const at = ply;
    if (at < 0) return;
    go(at - 1, false, true);
    clearTimeout(againTimer);
    againTimer = setTimeout(() => {
      // Still where it was left: nothing else was asked in the meantime.
      if (ply === at - 1 && !find && !trial) go(at);
    }, paced(520));
  }
  $effect(() => () => clearTimeout(againTimer));

  /* ---------- the second board ---------- */
  /** How the other side answers the judged move on the board, according to the engine. */
  let reply = $state.raw<{ ply: number; sans: readonly string[] } | null>(null);
  /** The move for which the engine was asked and did not answer. */
  let silent = $state(-2);
  const judged = $derived(judgment !== null);
  $effect(() => {
    const at = ply;
    const step = steps[at];
    const wanted = judged && !find && !trial && step !== undefined && allowed('engine');
    // While the engine is going through this very game the answer comes with its work: no engine more for it.
    const coming = work !== undefined && work.stage !== 'done' && work.stage !== 'failed';
    void work?.done;
    let current = true;
    untrack(() => {
      if (!wanted) return void (reply = null);
      if (reply?.ply === at) return;
      reply = null;
      const show = (found: Found | null): void => {
        if (!current) return;
        const sans = found ? sanLine(step.fen, found.line, 6) : [];
        if (sans.length > 0) reply = { ply: at, sans };
        // The engine was asked and did not answer: the line is not there, and that is said.
        silent = found ? -2 : at;
      };
      // The engine has been there already if it is analysing this game; otherwise that one position is asked.
      const known = replyTo(id, at);
      if (known) show(known);
      else if (!coming) void probe(step.fen).then(show);
    });
    return () => (current = false);
  });

  /*
   * A move that is not an error has lines beside it too, never the summary of the game: what
   * `asksFor` wants for it, asked one position at a time. A move is looked at for a moment
   * before anything is asked: going through the game quickly asks nothing.
   */
  let beside = $state.raw<{ ply: number; key: string; list: readonly Aside[]; waiting: boolean } | null>(null);
  const LOOKED_FOR = 180;
  /**
   * Everything the lines of a move depend on, as one word: the game is a new object every time the
   * engine publishes, and the lines are asked again only when this changes.
   */
  /** The rules end the game on this position (mate, stalemate, nobody can mate): nothing follows, and nobody is asked. */
  const endsHere = $derived.by(() => {
    const step = steps[ply];
    return step !== undefined && overAt(step.fen) !== '';
  });
  const besideKey = $derived.by((): string => {
    const step = steps[ply];
    if (!game || !step || judged || find || trial || endsHere || !allowed('engine')) return '';
    const coming = work !== undefined && work.stage !== 'done' && work.stage !== 'failed';
    void work?.done;
    const better = told === 'excellent' || told === 'good' ? betterAt(game, ply) : null;
    return [ply, told ?? '', game.labels?.[ply]?.second ?? '', better?.line.join(' ') ?? '', coming ? (replyTo(id, ply) ? 'known' : 'coming') : 'free'].join('|');
  });
  $effect(() => {
    const key = besideKey;
    return untrack(() => {
      const at = ply;
      const step = steps[at];
      if (!key || !game || !step) return void (beside = null);
      if (beside?.key === key && !beside.waiting) return;
      const coming = key.endsWith('|coming') || key.endsWith('|known');
      const verdict = told;
      const looked: Looked = { ply: at, fenBefore: step.fenBefore, fen: step.fen, san: step.san, uci: makeUci(step.move) };
      const mover = colorAt(at);
      const mine = mover === game.me;
      const better = verdict === 'excellent' || verdict === 'good' ? betterAt(game, at) : null;
      const asks = asksFor(verdict, looked, game.labels?.[at] ?? null, better);
      const ready: Aside[] = better ? [knownFirst(better, looked, mine)] : [];
      let current = true;
      const show = (list: readonly Aside[], waiting: boolean): void => {
        if (current) beside = { ply: at, key, list: arrange(list), waiting };
      };
      // The lines of the same move stay while more of them are asked; those of another move go.
      beside = { ply: at, key, list: beside?.ply === at ? beside.list : ready, waiting: true };
      const timer = setTimeout(async () => {
        const list = [...ready];
        for (const ask of asks) {
          // While the engine is going through this very game its answer comes with that work: no engine more for it.
          const known = ask.id === 'after' ? replyTo(id, at) : null;
          if (!known && coming) continue;
          const found = known ?? (await probe(ask.ask));
          if (!current) return;
          const aside = found ? asideOf(ask, sanLine(ask.ask, found.line, ASIDE_MOVES), looked, mover, mine) : null;
          if (aside) {
            list.push(aside);
            show(list, true);
          }
        }
        // Still waiting when the engine has more to say of this game: the rest comes with its work.
        show(list, coming && list.length === ready.length);
      }, LOOKED_FOR);
      return () => {
        current = false;
        clearTimeout(timer);
      };
    });
  });

  let lastSegments: { key: string; list: Segment[] } = { key: '', list: [] };
  const segments = $derived.by((): Segment[] => {
    const step = steps[ply];
    let list: Segment[] = [];
    if (trial) {
      const sans = trial.found && !trial.thinking ? sanLine(trial.fen, trial.found.line, 6) : [];
      if (sans.length > 0) list = [{ id: 'trial', name: 'Stockfish giocherebbe', fen: trial.fen, ply: trial.from + 1 + trial.sans.length, sans }];
    } else if (find) {
      const at = find.ply;
      if (find.outcome === 'better' && find.answer && !find.revealed) list = [{ id: 'answer', name: 'Come risponde Stockfish', fen: find.answer.fen, ply: at + 1, sans: find.answer.sans }];
    } else if (judgment && step && game) {
      // Beside an error: the better move and its line, nothing else. What the error costs is acted in the middle.
      list = [{ id: 'best', name: betterTitle(judgment, game.me), by: judgment.by, fen: step.fenBefore, ply, sans: judgment.line }];
    } else if (beside?.ply === ply) {
      list = beside.list.map((aside) => ({ ...aside }));
    }
    // The same lines are the same list: the second board does not start again while the engine goes on.
    const key = JSON.stringify(list);
    if (key !== lastSegments.key) lastSegments = { key, list };
    return lastSegments.list;
  });

  /* ---------- words ---------- */
  const percent = (value: number | null | undefined): string => (value === undefined || value === null ? '' : `${Math.round(value)}%`);
  /**
   * The one consequence that can be counted on the board: what the move
   * loses along the engine's answer, or what the better move won. It needs
   * that answer, so it comes a moment after the rest; nothing moves for it.
   */
  const consequence = $derived.by(() => {
    const step = steps[ply];
    if (!game || !judgment || !step || reply?.ply !== ply) return {};
    return consequenceOf(step.fenBefore, step.san, reply.sans, judgment.line, judgment.color, (game.sans[ply - 1] ?? '').includes('x'));
  });
  const sentence = $derived(judgment && game ? sentenceFor(judgment, game.me, consequence) : null);
  /**
   * What is acted in the middle: the engine's answer to the error, as far as
   * what it costs is counted (`sceneOf`). Its moves stand under the sentence.
   */
  const punish = $derived.by(() => {
    const step = steps[ply];
    if (!judgment || !step || reply?.ply !== ply || find || trial) return null;
    const acted = sceneOf(step.fenBefore, step.san, step.fen, reply.sans, judgment.color, consequence.loses !== undefined);
    return acted.steps.length > 0 ? acted : null;
  });
  // The answer of the engine came while it was awaited: the scene starts. And if the engine says it has none, nobody waits.
  $effect(() => {
    const ready = punish !== null;
    const none = silent === ply;
    const at = ply;
    untrack(() => {
      if (!awaited || reached !== at) return;
      if (ready && actsAlone(at)) playScene();
      else if (none) settle();
    });
  });
  /** The better move, as the title of the right side, and the one line under it. */
  const better = $derived.by(() => {
    const step = steps[ply];
    if (!judgment || !game || !step || find || trial) return undefined;
    return { title: betterTitle(judgment, game.me), note: insteadLine(judgment, game.me, step.fenBefore, reply?.ply === ply ? reply.sans : [], (game.sans[ply - 1] ?? '').includes('x')) };
  });
  /** What is said of a move that is not an error. */
  const words = $derived.by((): string => {
    if (!game || ply < 0 || judgment) return '';
    const before = standBefore(game, ply);
    const after = valueAt(game, ply);
    if (praise) return [praiseSentence(praise, game.sans[ply] ?? ''), wordsFor(null, myMove, game.me, before, after)].filter(Boolean).join(' ');
    // Ottima or Buona would be taken back if the engine finds more in the move: the numbers are said, the word waits.
    if (looking) return ['Stockfish sta ancora guardando questa mossa.', wordsFor(null, myMove, game.me, before, after)].filter(Boolean).join(' ');
    // A little better was there: said only when somebody named it.
    const better = told === 'good' ? betterAt(game, ply)?.line[0] : undefined;
    return wordsFor(told, myMove, game.me, before, after, { better, opening: game.opening?.name });
  });
  /** Who judged, said once and small: the analysis, and what beside it is the engine's. */
  const whose = $derived.by((): string => {
    if (!game?.analysis) return '';
    if (source === 'Stockfish') return 'Analisi di Stockfish, in questo browser.';
    const extra =
      judgment?.by === 'Stockfish'
        ? ' La mossa migliore è di Stockfish.'
        : praise
          ? ''
          : told === 'best'
            ? ' La prima scelta è quella di Stockfish.'
            : punish
              ? ' Il seguito è di Stockfish.'
              : '';
    // The lines beside a move that is no error are asked to the engine here: said, whoever analysed the game.
    const lines = beside?.ply === ply ? beside.list.filter((aside) => aside.by === 'Stockfish').length : 0;
    const besideIt = lines === 0 ? '' : lines === 1 ? ' La linea accanto è di Stockfish.' : ' Le linee accanto sono di Stockfish.';
    return `Analisi di Lichess.${extra}${besideIt}`;
  });
  const facts = $derived.by(() => {
    if (!game || ply < 0) return [];
    const list: string[] = [];
    const spent = timeSpent(game, ply);
    const left = clockAfter(game, ply);
    if (spent !== null && left !== null) list.push(`Pensata ${thinkText(spent)}, restavano ${clockText(left)}`);
    if (silent === ply && judgment) list.push('Stockfish non risponde: il seguito adesso non c’è.');
    return list;
  });
  /** Who is ahead on material in the position shown, in words: counted on the pieces, as in the game. */
  const lead = $derived(game && ply >= 0 && steps[ply] ? leadInWords(materialAt(steps[ply]!.fen), game.me) : '');
  let deciding = $state(false);

  /** How much of the bar on the edge of the board is mine, from 0 to 1: I am at the bottom, whatever my colour. */
  const share = $derived.by(() => {
    if (!game) return null;
    if (trial) return trialValue ? (chartHeight(seenBy(trialValue, game.me)) + 1) / 2 : null;
    if (ply < 0) return 0.5;
    const value = valueAt(game, ply);
    return value ? (chartHeight(seenBy(value, game.me)) + 1) / 2 : null;
  });
  /** Where a position tried stands for me, in words. */
  const trialWords = $derived.by((): string => {
    const now = game && trialValue ? standing(seenBy(trialValue, game.me)) : null;
    return now ? `${stays(null, now)}, secondo Stockfish.` : '';
  });

  /* ---------- the summary, phase by phase ---------- */
  const recap = $derived(game ? summaryOf(game) : null);
  /** The phase that holds my heaviest error: its exercise is the one that stands out. */
  const heaviest = $derived.by(() => {
    if (!game || !whole || !recap) return null;
    const worst = [...moments(game)].sort(heavier)[0];
    return worst ? (recap.phases.find((phase) => worst.ply >= phase.from && worst.ply < phase.to)?.id ?? null) : null;
  });
  /** For each phase: the one exercise it offers, or what was done of it. */
  const offers = $derived.by(() => {
    if (!game || !recap || !whole) return [];
    const current = game;
    return recap.phases.map((phase) => {
      const work = phaseErrors(current.id, phase, training.list, training.today);
      const exercise = exerciseOf(current, phase, { errors: work.all.length, trainable: work.todo.length, openings: allowed('openings'), puzzles: allowed('puzzles') });
      const solved = phase.id === 'middlegame' || phase.id === 'endgame' ? puzzlesDone(current.id, phase.id) : null;
      // Done: its errors all tried and none due, or its puzzles solved today.
      let done = '';
      if (exercise?.kind !== 'opening' && work.all.length > 0 && work.todo.length === 0) {
        const next = work.all.filter((found) => !found.learned).sort((a, b) => a.due - b.due)[0];
        const count = work.all.length === 1 ? 'Errore allenato' : `${work.all.length} errori allenati`;
        done = next ? `${count}: ${work.all.length === 1 ? 'torna' : 'tornano'} ${inDays(next.due, training.today)}.` : `${count}: ${work.all.length === 1 ? 'imparato' : 'imparati'}.`;
      } else if (exercise?.kind === 'puzzles' && solved?.day === training.today) {
        done = `Puzzle fatti: ${solved.right} su ${solved.total} al primo colpo.`;
      }
      return { exercise: done ? null : exercise, done };
    });
  });

  function onkeydown(e: KeyboardEvent): void {
    if (!game || document.querySelector('dialog[open]')) return;
    // Any key takes the rewind to its end, and does nothing else; before anything has moved it only calls it off.
    if (rewind !== 'no') {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      const begun = rewind !== 'wait';
      endRewind(true);
      if (begun) {
        if (navKey(e)) e.preventDefault();
        return;
      }
    }
    if (peek !== null && e.key === 'Escape') return showPeek(peek);
    if (scene && e.key === 'Escape') {
      stopScene();
      return place(ply);
    }
    if (find) {
      if (e.key === 'Escape') go(find.ply);
      return;
    }
    if (trial && e.key === 'Escape') return go(trial.from);
    // With Maiusc the same keys are the second board's (`Line.svelte`).
    const key = navKey(e);
    if (!key || key.second) return;
    e.preventDefault();
    if (key.step === 'toggle') togglePlay();
    else go(stepTo(key.step, ply, -1, last), false, key.held);
  }
</script>

<svelte:window {onkeydown} />

<section
  class={['zone left review', { hush: rewind === 'back' || rewind === 'fly' || rewind === 'here', word: rewind === 'here' }]}
  aria-label="La mossa"
  data-review={id}
  data-ply={ply}
  data-ready={load === 'ready'}
  data-rewind={rewind}
  data-shown={shownAt}
  data-centre={centre}
  in:zoneIn
  out:zoneOut
  onoutrostart={leaving}
  onintrostart={() => (left = false)}
>
  {#if rewind === 'here' && aim}
    <!-- The move the game turned on has just fallen on its square. -->
    <p class="here wide" role="status" transition:fade={{ duration: 240 }}><span aria-hidden="true">Qui.</span><span class="sr-only">Qui: {label(aim.ply)}.</span></p>
  {/if}
  <a class="quiet back" href={hrefFor('rivedi')}><Icon name="arrow-left" />Partite</a>

  {#if load === 'missing'}
    <h2 class="headline">Questa partita non c’è.</h2>
    <p class="say">Lichess non la trova, oppure non è una partita di scacchi normali giocata da te.</p>
  {:else if load === 'offline'}
    <h2 class="headline">{trouble.title}</h2>
    <p class="say">{trouble.why}</p>
    <Retry onclick={() => attempts++} />
  {:else if load === 'loading'}
    <!--
      A game already in this browser is there at once; one that is not is
      asked to Lichess, and that is said: at once after «Riprova», after a
      moment otherwise, so that a game read from here never shows it.
    -->
    <p class={['say soft asking', { now: attempts > 0 }]} role="status">Chiedo la partita a Lichess…</p>
    <Waiting purpose="review" what="la partita" onretry={() => attempts++} name="game" />
  {:else if game && said && mine && theirs}
    <div class="words" aria-live="polite" {@attach more}>
      {#if trial}
        <h2 class={['wide value', { dim: trial.thinking }]} data-trial={trial.sans.length}>{trial.over ? (trial.over.startsWith('Scacco') ? '#' : '0,0') : trialValue ? signedEval(seenBy(trialValue, game.me)) : '…'}</h2>
        <p class="say" role="status">
          {#if trial.over}
            {trial.over}
          {:else if trial.thinking}
            Stockfish guarda la posizione.
          {:else if trialValue}
            {trialWords}
          {:else}
            Il motore non risponde: la valutazione non c’è.
          {/if}
        </p>
        {#if trialMoves}<p class="move narrow alone tried">{trialMoves}</p>{:else}<p class="soft fact">Muovi i pezzi, per tutti e due: da {ply < 0 ? 'inizio partita' : label(ply)}.</p>{/if}
      {:else if find}
        {#if find.outcome === 'fine'}
          <h2 class="headline">Va bene anche questa</h2>
          <p class="say">Per Stockfish vale quanto la sua scelta, entro 2 punti di probabilità di vittoria. {finding?.by ?? source} giocava {toItalian(finding?.bestSan ?? '')}.</p>
        {:else if solved}
          <div class="judged"><KindGlyph kind={find.outcome === 'mate' ? 'mate' : 'best'} /><h2 class="wide">{find.outcome === 'mate' ? 'Scacco matto' : 'La migliore'}</h2></div>
          <p class="say">
            {#if find.outcome === 'best'}È la mossa di {finding?.by ?? source}: {toItalian(finding?.bestSan ?? '')}.{:else}{finding?.by ?? source} ne indicava un’altra, ma questo è matto: di meglio non c’è.{/if}
          </p>
        {:else if find.looking}
          <h2 class="headline">Trova la mossa</h2>
          <p class="say" role="status">Stockfish guarda la tua mossa.</p>
        {:else if find.outcome === 'better' && !find.revealed}
          <h2 class="headline">C’è di meglio</h2>
          <p class="say">Per Stockfish questa mossa perde più di 2 punti di probabilità di vittoria rispetto alla sua scelta. {find.answer ? 'Accanto, come risponde. ' : ''}Riprova, oppure fattela mostrare.</p>
        {:else}
          <h2 class="headline">Trova la mossa</h2>
          <p class="say">
            {#if find.revealed}
              {finding?.by ?? source} giocava {toItalian(finding?.bestSan ?? '')}.
            {:else if find.outcome === 'played'}
              È la mossa che hai giocato in partita. {finding?.by ?? source} ne preferisce un’altra.
            {:else if find.outcome === 'other'}
              {finding?.by ?? source} preferisce un’altra mossa. Riprova, oppure fattela mostrare.
            {:else}
              Muove il {colorAt(find.ply) === 'white' ? 'Bianco' : 'Nero'}. Qui {finding?.by ?? source} non giocava {label(find.ply)}: che cosa, allora?
            {/if}
          </p>
        {/if}
      {:else if ply < 0}
        <h2 class="headline wide">{said.headline}</h2>
        <p class="say">
          {said.detail}. Contro {#if theirs.id && !theirs.ai}<button type="button" class="who strong" title="Il profilo di {theirs.name}" onclick={() => openProfile(theirs.name, game.speed)}>{theirs.name}</button>{:else}<b>{theirs.name}</b>{/if}{#if theirs.rating}<span class="soft">{` (${theirs.rating})`}</span>{/if}, <span class="wide">{timeLabel(game.clock)}</span>, con il {game.me === 'white' ? 'Bianco' : 'Nero'}.
        </p>
        {#if game.opening}
          <p class="soft opening">
            {italianOf(game.opening.name)}
            {#if allowed('openings')}<a class="quiet" href={hrefFor('aperture', ...restOf(game.me, pathOf(game.sans, game.opening.ply)))}><Icon name="tree-structure" />Rivedi l’apertura</a>{/if}
          </p>
        {/if}
        {#if whole}
          {#if mine.accuracy !== undefined}
            <dl class="numbers">
              <div><dt title={game.by === 'stockfish' ? 'Con la formula di Lichess, sulle valutazioni di Stockfish' : 'Secondo Lichess'}>La tua precisione</dt><dd class="wide">{percent(mine.accuracy)}</dd></div>
              {#if theirs.accuracy !== undefined}<div><dt>La sua</dt><dd class="wide dim">{percent(theirs.accuracy)}</dd></div>{/if}
            </dl>
          {/if}
          <!-- One sentence for the whole game, by the rules of `review/summary.ts`. -->
          {#if recap?.headline}<p class="say after recap">{recap.headline}</p>{/if}
        {:else if analysing && work}
          <p class="say after" role="status">Stockfish analizza la partita, qui. Intanto puoi scorrerla.</p>
          <!-- The count changes many times a second: for the eyes only, not read aloud each time. -->
          <p class="soft progress" aria-hidden="true"><span class="wide">{work.done}</span> posizioni su <span class="wide">{work.total}</span></p>
        {:else if work?.stage === 'failed'}
          <p class="say after" role="status">Il motore non è partito: la prima volta va scaricato, e serve la rete.</p>
        {:else if base && needsAnalysis(base) && !allowed('engine')}
          <p class="say after" role="status">Con una partita per corrispondenza in corso il motore resta spento: l’analisi parte da sola quando è finita.</p>
        {:else if game.sans.length < 2}
          <p class="say after">Troppo breve per un’analisi.</p>
        {/if}
      {:else}
        {#if loud(kind)}
          <div class="judged"><KindGlyph {kind} /><h2 class="wide">{judgment ? SEVERITY_LABEL[judgment.severity] : KINDS[kind].label}</h2></div>
        {/if}
        <p class={['move narrow', { alone: !loud(kind) }]}>
          {label(ply)}{#if !myMove}<span class="soft whose">mossa di {theirs.name}</span>{/if}
        </p>
        {#if sentence}
          <p class="say" data-verdict={told}>{sentence.text}</p>
          {#if punish}
            <!-- The answer that is acted on the board: each move lights up as it is played, and shows its position when pressed. -->
            <div class="punish narrow" role="group" aria-label={myMove ? 'Come vieni punito, secondo Stockfish' : 'Come si punisce, secondo Stockfish'}>
              {#each punish.steps as move, k (k)}
                <button type="button" class={{ on: scene?.on === k + 1 || peek === k }} aria-pressed={peek === k} title="Mostra questa posizione sulla scacchiera" onclick={() => showPeek(k)}>{moveNumber(ply + 2 + k)}{toItalian(move.san)}</button>
              {/each}
            </div>
          {/if}
        {:else if words}
          <p class={['say', { best: told === 'best' }]} data-verdict={looking ? 'awaited' : told}>{#if told === 'best'}<KindGlyph kind="best" />{/if}<span>{words}</span></p>
        {/if}
        {#if facts.length > 0 || lead}
          <div class="facts">
            {#each facts as fact (fact)}<p class="soft fact">{fact}</p>{/each}
            <!-- Only where there is room: in a low zone the words of the move come first. -->
            {#if lead}<p class="soft fact spare" data-lead>{lead}.</p>{/if}
          </div>
        {/if}
        {#if whose}
          <p class="soft fact by">
            {whose}
            <button type="button" class="quiet how" onclick={() => (deciding = true)}><Icon name="question" />Come si decide?</button>
          </p>
        {/if}
      {/if}
    </div>

    <div class="actions">
      {#if trial}
        <button type="button" class="b primary main" onclick={() => trial && go(trial.from)}><Icon name="arrow-u-up-left" />Torna alla partita</button>
      {:else if find}
        {#if solved || find.revealed}
          {#if upcoming}
            <button type="button" class="b primary main" onclick={() => go(upcoming.ply)}>Prossimo momento</button>
          {:else}
            <button type="button" class="b primary main" onclick={() => find && go(find.ply)}>Torna alla partita</button>
          {/if}
        {:else}
          <button type="button" class="b main" disabled={find.looking} onclick={reveal}><Icon name="eye" />Mostrala</button>
        {/if}
        {#if upcoming || !(solved || find.revealed)}
          <button type="button" class="quiet" onclick={() => find && go(find.ply)}><Icon name="arrow-u-up-left" />Torna alla partita</button>
        {/if}
      {:else}
        {#if work?.stage === 'failed' && ply < 0}
          <Retry main name="engine" onclick={() => base && analyse(base)} />
        {:else if upcoming}
          <button type="button" class="b primary main" onclick={() => go(upcoming.ply)}>{ply < 0 ? 'Vai alla mossa decisiva' : 'Prossimo momento'}</button>
        {:else if ply < 0}
          <button type="button" class="b primary main" onclick={() => go(0)}>Scorri la partita</button>
        {:else if toTrain > 0 && allowed('puzzles')}
          <!-- The review is over: its errors are the next thing to do. -->
          <a class="b primary main" href={hrefFor('allenati', 'errori', game.id)} data-train={toTrain}>{toTrain === 1 ? 'Allena questo errore' : `Allena questi ${toTrain} errori`}</a>
        {:else}
          <a class="b primary main" href={hrefFor('rivedi')}>Altre partite</a>
        {/if}
        <div class={['row', { one: !judgment && !praise }]}>
          <Transport label="Le mosse della partita" canBack={ply >= 0} canForward={ply < last} onback={() => go(ply - 1)} onforward={() => go(ply + 1)} ontoggle={togglePlay} {playing} play="Fai scorrere la partita" />
          {#if judgment || allowed('engine')}
            <div class="more">
              {#if judgment && myMove}<button type="button" class="quiet" data-help="find" aria-describedby="help-find" onclick={startFind}><Icon name="crosshair" />Trova la mossa</button>{/if}
              {#if judgment}<button type="button" class="quiet" data-help="why" aria-describedby="help-why" disabled={!punish} onclick={playScene}><Icon name="eye" />Rivedi il perché</button>{/if}
              {#if praise}<button type="button" class="quiet" data-help="again" aria-describedby="help-again" onclick={again}><Icon name="arrow-counter-clockwise" />Rivedila</button>{/if}
              {#if allowed('engine')}<button type="button" class="quiet" data-help="trial" aria-describedby="help-trial" onclick={startTrial}><Icon name="hand-pointing" />Prova qui</button>{/if}
            </div>
          {/if}
        </div>
        {#if judgment || allowed('engine')}
          <!--
            What each of the three does, in a line of its own that is always
            there: it is read when the pointer is on the button or the
            keyboard is, and nothing moves to make room for it.
          -->
          <p class="help soft">
            {#if judgment && myMove}<span id="help-find" data-for="find">Torna a prima dell'errore e cerca tu la mossa giusta.</span>{/if}
            {#if judgment}<span id="help-why" data-for="why">{myMove ? 'Rifà sulla scacchiera come vieni punito, mossa per mossa.' : 'Rifà sulla scacchiera come si punisce, mossa per mossa.'}</span>{/if}
            {#if praise}<span id="help-again" data-for="again">Rigioca la mossa sulla scacchiera, con il suo effetto.</span>{/if}
            {#if allowed('engine')}<span id="help-trial" data-for="trial">Muovi liberamente: Stockfish valuta ogni posizione.</span>{/if}
          </p>
        {/if}
      {/if}
    </div>

    {#if (trial || (game.analysis && ply >= 0 && !find)) && share !== null}
      <div class="bar" aria-hidden="true"><i style:transform="scaleY({share})"></i></div>
    {/if}
  {/if}
</section>

<section class={['zone right review', { hush: rewind === 'back' || rewind === 'fly' || rewind === 'here' }]} aria-label={judgment ? 'Cosa c’era da giocare' : 'Il seguito'} in:zoneIn out:zoneOut>
  {#if game && load === 'ready'}
    {#if segments.length > 0}
      <Line {segments} orientation={game.me} {better} waits={centre !== 'quiet'} />
    {:else if trial}
      <p class="soft hidden-line">{trial.over ? 'La partita qui è finita.' : 'Qui compare la linea di Stockfish per ogni posizione che provi.'}</p>
    {:else if find && !(solved || find.revealed)}
      <p class="soft hidden-line">La linea di {finding?.by ?? source} resta nascosta finché cerchi la mossa.</p>
    {:else if ply >= 0 && !find}
      <!-- On a move the summary of the game is not what stands here: its lines are, or why there are none. -->
      <p class="soft hidden-line" role="status" data-beside={beside?.waiting ? 'waiting' : 'none'}>
        {#if endsHere}
          La partita finisce qui.
        {:else if !allowed('engine')}
          Il motore adesso è spento: il seguito di questa mossa non c’è.
        {:else if beside?.waiting ?? !judged}
          Stockfish guarda questa posizione…
        {:else}
          Stockfish non risponde: il seguito di questa mossa adesso non c’è.
        {/if}
      </p>
    {:else if recap}
      <!--
        How it went, phase by phase. The columns are there from the start,
        and fill when the analysis is whole: nothing moves when it does. An
        error of a column is a way to its move; they are the moments
        the main action walks through.
      -->
      <h3>Com’è andata, fase per fase</h3>
      <div class={['phases', { one: recap.phases.length === 1 }]} data-whole={whole} data-settled={settled} {@attach more}>
        {#each recap.phases as phase, i (phase.id)}
          <section class={['phase', { off: !phase.reached }]} aria-label={phase.name} data-phase={phase.id}>
            <h4>{phase.name}</h4>
            <p class="soft span">{phase.reached ? phase.moves : 'non ci siete arrivati'}</p>
            <p class={['wide pct', { dim: !whole || phase.accuracy === null }]}>{whole && phase.accuracy !== null ? percent(phase.accuracy) : '—'}</p>
            {#if phase.reached && settled}
              {#if phase.good.length > 0}
                <ul class="points good">
                  {#each phase.good as point (point.text)}
                    <li>
                      {#if point.ply !== undefined}
                        <button type="button" onclick={() => go(point.ply!)}><span class="sign">{#if point.kind}<KindGlyph kind={point.kind} />{:else}<i class="ok"><Icon name="check" /></i>{/if}</span><span>{point.text}</span></button>
                      {:else}
                        <span class="sign"><i class="ok"><Icon name="check" /></i></span><span>{point.text}</span>
                      {/if}
                    </li>
                  {/each}
                </ul>
              {/if}
              {#if phase.bad.length > 0}
                <!-- Where there is room, the whole line; where there is not, the move alone, and the line is its description. -->
                <ul class="points bad">
                  {#each phase.bad as point (point.ply)}
                    <li>
                      <button type="button" data-moment={point.ply} title={point.text} aria-label={point.text} onclick={() => go(point.ply!)}>
                        <span class="sign"><KindGlyph kind={point.kind ?? 'mistake'} /></span><span class="full">{point.text}</span><span class="brief narrow">{point.label}</span>
                      </button>
                    </li>
                  {/each}
                </ul>
              {/if}
              {#if phase.note}<p class="soft note">{phase.note}</p>{/if}
              {#if offers[i]?.done}
                <p class="soft done" data-done={phase.id}><Icon name="check" />{offers[i]?.done}</p>
              {:else if offers[i]?.exercise?.kind === 'opening' && game.opening}
                <a class="b" data-exercise="opening" href={hrefFor('aperture', ...learnRest(game.me, pathOf(game.sans, game.opening.ply)))}>Ripassa l’apertura</a>
              {:else if offers[i]?.exercise?.kind === 'errors'}
                <a class={['b', { primary: phase.id === heaviest }]} data-exercise="errors" href={hrefFor('allenati', 'errori', game.id, ...(phase.id === 'game' ? [] : [wordOf(phase.id)]))}>{offers[i].exercise.count === 1 ? 'Allena questo errore' : `Allena questi ${offers[i].exercise.count} errori`}</a>
              {:else if offers[i]?.exercise?.kind === 'puzzles'}
                <a class="b" data-exercise="puzzles" href={hrefFor('allenati', 'puzzle', wordOf(offers[i].exercise.theme), game.id)}>Puzzle sul {offers[i].exercise.theme === 'endgame' ? 'finale' : 'mediogioco'}</a>
              {/if}
            {/if}
          </section>
        {/each}
      </div>
      {#if settled}
        <p class="soft fact by">{source === 'Stockfish' ? 'Secondo l’analisi di Stockfish, in questo browser.' : 'Secondo l’analisi di Lichess.'} <button type="button" class="quiet how" onclick={() => (deciding = true)}><Icon name="question" />Come si decide?</button></p>
      {:else if whole}
        <!-- The engine is still at it: the points of each phase arrive together, when it has finished. -->
        <p class="soft fact by" role="status">Stockfish sta finendo di guardare la partita: tra poco i dettagli di ogni fase.</p>
      {/if}
    {/if}
  {/if}
</section>

<HowDecided bind:open={deciding} />

<div class="strip" in:zoneIn out:zoneOut>
  {#if game && line && load === 'ready'}
    <Timeline {line} ply={ply >= 0 ? ply : shownAt} {label} onpick={(at) => go(at)} veiled={find !== null && !(solved || find.revealed)} waiting={analysing} />
  {/if}
</div>

<style>
  /* Both zones stop where the line of the game begins. */
  .review,
  .strip {
    /* In a tall, narrow window the line keeps to its size and leaves the rest to the words. */
    --strip-top: max(var(--by) + var(--bs) + 1.6vh, 100vh - 24rem);
  }
  .review {
    bottom: calc(100vh - var(--strip-top) + 1.6vh);
    padding-top: 2.2vh;
    padding-bottom: 0;
    /* What stands here gives up air, then size, by the height there is: see the end of these styles. */
    container-type: size;
  }
  .zone.left.review {
    gap: var(--s3);
  }
  /* While the game goes back the words at the sides are gone: only the board and the line of the game speak. */
  .review > :global(*) {
    transition: opacity 300ms ease-out;
  }
  .review.hush > :global(*:not(.here)) {
    opacity: 0;
    /* What cannot be seen cannot be pressed by mistake: a click only ends the rewind. The main action still answers. */
    pointer-events: none;
  }
  .review.hush :global(.main) {
    pointer-events: auto;
  }
  /* «Qui.»: one word, as large as the zone allows, where the eye already is. */
  .here {
    position: absolute;
    top: 50%;
    left: clamp(0.7rem, var(--room) * 0.07, 2rem);
    margin: 0;
    transform: translateY(-58%);
    font-size: min(38cqw, 42cqh, 12.5rem);
    font-weight: 820;
    line-height: 1;
    letter-spacing: -0.03em;
    color: var(--ink);
    pointer-events: none;
  }
  /* The board comes towards the eye while its move falls: the word stays in front of it. */
  .review.word {
    z-index: 6;
  }
  /* The answer to the error, small under the sentence: its moves light up while they are acted. */
  .punish {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.2rem;
    /* Nothing of it sticks out of the words: they scroll, and what sticks out sideways would give them a bar along the bottom. */
    margin: -0.2rem 0 0;
    font-size: 1.12rem;
  }
  .punish button {
    min-height: 2.2rem;
    padding: 0 0.5rem 0 0;
    border-radius: 0.5rem;
    color: var(--soft);
    font-weight: 540;
  }
  .punish button:hover {
    color: var(--ink);
  }
  .punish button.on {
    color: var(--ink);
    font-weight: 780;
  }

  .back {
    align-self: flex-start;
    margin-top: -0.6rem;
  }
  .words {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    /*
     * The words never go under the controls. If a window is so low that even
     * the tight layout cannot hold them, they scroll in their own box.
     */
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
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
    overflow-wrap: anywhere;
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
  .progress {
    font-size: 0.95rem;
    font-variant-numeric: tabular-nums;
  }
  .facts {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
  }
  .fact {
    font-size: 1rem;
  }
  /* Try here: the evaluation is the large thing, and it dims while the engine looks again. */
  .value {
    font-size: clamp(3rem, 100cqw / 5, 5.6rem);
    font-weight: 700;
    line-height: 1;
  }
  .value.dim {
    opacity: 0.45;
  }
  /* The moves tried: a line to read, not the move of the game. */
  .move.tried {
    max-width: 34ch;
    max-height: 4.6em;
    overflow: hidden;
    font-size: 1.25rem;
    line-height: 1.5;
  }
  /* La migliore: its star beside the words, as quiet as its ring on the board. */
  .say.best {
    display: flex;
    align-items: flex-start;
    gap: var(--s3);
  }
  .say.best > :global(.glyph) {
    margin-top: 0.15em;
    font-size: 0.62em;
  }
  /* Who judged, once and small, with the way to how it is decided. */
  /* Who judges, once and small; «Come si decide?» follows it on the same line, as words do. */
  .by {
    text-wrap: pretty;
  }
  .how {
    display: inline;
    min-height: 0;
    margin-left: var(--s1);
    font-size: 1rem;
    white-space: nowrap;
  }
  .how :global(.icon) {
    display: inline-block;
    margin-right: 0.3rem;
    vertical-align: -0.22em;
  }
  .actions {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s3);
    flex: none;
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
  .more {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s4);
  }
  /* Asking Lichess for the game: said after a moment, or at once after «Riprova». Only opacity moves. */
  .asking {
    animation: asking 200ms 300ms both;
  }
  .asking.now {
    animation: none;
  }
  @keyframes asking {
    from {
      opacity: 0;
    }
  }
  /* The three lines share one place: the tallest gives the height, one at a time is seen. */
  .help {
    display: grid;
    margin-top: calc(var(--s2) * -1);
    font-size: var(--small);
    line-height: 1.35;
  }
  .help span {
    grid-area: 1 / 1;
    opacity: 0;
    visibility: hidden;
  }
  /* The pointer wins over the keyboard, so that two lines are never read one over the other. */
  .actions:has([data-help='find']:hover) .help [data-for='find'],
  .actions:has([data-help='why']:hover) .help [data-for='why'],
  .actions:has([data-help='trial']:hover) .help [data-for='trial'],
  .actions:has([data-help='again']:hover) .help [data-for='again'],
  .actions:not(:has([data-help]:hover)):has([data-help='again']:focus-visible) .help [data-for='again'],
  .actions:not(:has([data-help]:hover)):has([data-help='find']:focus-visible) .help [data-for='find'],
  .actions:not(:has([data-help]:hover)):has([data-help='why']:focus-visible) .help [data-for='why'],
  .actions:not(:has([data-help]:hover)):has([data-help='trial']:focus-visible) .help [data-for='trial'] {
    opacity: 1;
    visibility: visible;
    transition: opacity var(--quick, 150ms) var(--out);
  }
  /* The advantage, on the edge of the board: the light part is mine, from my side of the board up. */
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
  :global(.calm) .bar i {
    transition: none;
  }

  .zone.right.review {
    gap: var(--s3);
  }
  /* As tall as a control when it is one line; on two, in a very narrow zone, it keeps its own height. */
  h3 {
    flex: none;
    min-height: var(--hit);
    padding-block: calc((var(--hit) - 1.2em) / 2);
    font-size: 1.35rem;
    font-weight: 640;
    font-stretch: 108%;
    line-height: 1.2;
    text-wrap: balance;
  }
  .hidden-line {
    margin-top: var(--s7);
    max-width: 26ch;
    font-size: 1.15rem;
  }
  /* How it went: three columns that stand from the title to the line of the game. */
  .phases {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--s5);
    flex: 1 1 auto;
    min-height: 0;
    max-width: 62rem;
  }
  .phases.one {
    grid-template-columns: minmax(0, 26rem);
  }
  .phase {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding-top: var(--s3);
    border-top: 1px solid var(--line);
  }
  h4 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 640;
    font-stretch: 108%;
    line-height: 1.25;
  }
  .span {
    font-size: var(--small);
  }
  .pct {
    margin-block: var(--s2) var(--s4);
    font-size: clamp(1.9rem, 100cqw / 21, 3rem);
    font-weight: 700;
    line-height: 1.1;
  }
  .pct.dim {
    color: var(--soft);
  }
  .off h4 {
    color: var(--soft);
  }
  /* What went well and what went wrong: a sign and a line each. The lines scroll before a button is covered. */
  .points {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    gap: var(--s3);
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    list-style: none;
  }
  .points li,
  .points button {
    display: grid;
    grid-template-columns: 1.7rem minmax(0, 1fr);
    align-items: start;
    gap: var(--s3);
    font-size: 1rem;
    line-height: 1.4;
    text-align: left;
    text-wrap: pretty;
  }
  .points li:has(button) {
    display: block;
  }
  .good + .bad,
  .points + .note {
    margin-top: var(--s3);
  }
  .brief {
    display: none;
    font-size: 1.05rem;
    font-weight: 640;
    white-space: nowrap;
  }
  .points button {
    width: 100%;
    border-radius: 0.4rem;
  }
  .points button:hover > span:last-child {
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
  .sign {
    display: grid;
    place-items: center;
    width: 1.7rem;
    height: 1.7rem;
    margin-top: -0.1rem;
    font-size: 0.85rem;
  }
  .ok {
    display: grid;
    place-items: center;
    width: 2em;
    height: 2em;
    border-radius: 0.56em;
    background: #ffffff14;
    color: #8fd18a;
  }
  .phase > .b,
  .done {
    flex: none;
    align-self: flex-start;
    margin-top: auto;
  }
  .phase > .b {
    min-height: 3.2rem;
    margin-bottom: 1.6vh;
    padding-inline: 1.3rem;
  }
  .points + .b,
  .points + .done {
    /* Anchored to the bottom of the column, and never touching the lines above. */
    padding-top: 0;
  }
  .done {
    display: flex;
    align-items: center;
    gap: var(--s2);
    margin-bottom: 1.6vh;
    font-size: 1rem;
  }
  .note {
    font-size: 1rem;
  }

  .strip {
    position: fixed;
    z-index: 4;
    top: var(--strip-top);
    right: 1.6rem;
    bottom: 1.2vh;
    /* Its words begin where the words of the zone above begin (the same side padding as `.zone.left`). */
    left: calc(var(--rail) + clamp(0.7rem, (var(--bx) - var(--rail)) * 0.07, 2rem));
  }

  /*
   * A lower zone: first the air between things goes, then the size of the
   * words. A `rem` here is the app's own, so it follows the window.
   */
  @container (max-height: 47rem) {
    .words {
      gap: var(--s2);
    }
    .say.after,
    .numbers {
      margin-top: var(--s2);
    }
    .actions {
      gap: var(--s2);
      padding-bottom: 0;
    }
    .help {
      margin-top: 0;
    }
  }
  @container (max-height: 42.5rem) {
    .words,
    .facts {
      gap: var(--s1);
    }
    .spare {
      display: none;
    }
    /* The moves of the answer keep their width for the finger, and give their height. */
    .punish {
      margin-block: -0.4rem;
    }
    .punish button {
      min-height: 1.7rem;
    }
    .by {
      font-size: 0.875rem;
      line-height: 1.35;
    }
    .by .how {
      font-size: 0.875rem;
    }
    /* The mark no taller than its line, or it would open every line it stands on. */
    .by .how :global(.icon) {
      width: 1.05em;
      height: 1.05em;
      vertical-align: -0.18em;
    }
    .facts {
      margin-top: 0;
    }
    .headline {
      font-size: clamp(1.8rem, 100cqw / 10, 2.6rem);
    }
    .say {
      max-width: 38ch;
      font-size: 1.05rem;
      line-height: 1.35;
    }
    /* The two accuracies, each beside its name; where the zone is narrow too, each under its name, never cut. */
    .numbers {
      gap: var(--s1) var(--s4);
    }
    .numbers div {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0 var(--s2);
    }
    dt {
      white-space: nowrap;
    }
    dd {
      font-size: 1.4rem;
    }
    /* The way to the opening follows its name on the same line, as words do. */
    .opening {
      display: block;
    }
    /* Only the space between the words parts it from the name: a margin would become an indent when it begins a line. */
    .opening .quiet {
      display: inline;
      white-space: nowrap;
    }
    .opening .quiet :global(.icon) {
      display: inline-block;
      margin-right: 0.35rem;
      vertical-align: -0.2em;
    }
    .say.after,
    .numbers {
      margin-top: var(--s1);
    }
    /* One question only: it stands beside the arrows, and the speed goes below. */
    .row.one :global(.transport) {
      display: contents;
    }
    .row.one :global(.speed) {
      order: 1;
    }
    .move {
      font-size: 1.45rem;
    }
    .actions .main {
      min-height: 3rem;
    }
  }

  /*
   * A narrow zone: one phase under the other, each with its number beside
   * its name. The errors are their moves alone, in a row, each a way to its
   * move, where the whole line is said; the exercise stands beside them.
   */
  /* Low and narrow: the two numbers are short enough to stand under their names in one row. */
  @container (max-height: 42.5rem) and (max-width: 24rem) {
    .numbers div {
      display: block;
    }
    dt {
      font-size: 0.875rem;
    }
  }
  @container (max-width: 33rem) {
    .phases {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: max-content;
      align-content: start;
      gap: var(--s3);
      overflow-y: auto;
      scrollbar-width: thin;
    }
    .phase {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 0 var(--s4);
      min-height: auto;
      padding-top: var(--s2);
    }
    .pct {
      grid-area: 1 / 2 / span 2;
      justify-self: end;
      margin: 0;
      font-size: 1.7rem;
    }
    .good,
    .note {
      grid-column: 1 / -1;
      margin-top: var(--s2);
    }
    .points {
      gap: var(--s1);
      overflow: visible;
    }
    .bad {
      grid-column: 1;
      flex-flow: row wrap;
      gap: var(--s1) var(--s4);
      margin-top: var(--s2);
    }
    .bad button {
      display: flex;
      align-items: center;
      gap: var(--s2);
      min-height: 2.4rem;
    }
    .full {
      display: none;
    }
    .brief {
      display: inline;
    }
    .phase > .b,
    .done {
      grid-column: 2;
      justify-self: end;
      margin: var(--s2) 0 0;
    }
    .phase > .b {
      min-height: 2.6rem;
      padding-inline: 1rem;
    }
    .span {
      white-space: nowrap;
    }
    /* Nothing beside it: the exercise takes the row. */
    .phase:not(:has(.bad)) > .b,
    .phase:not(:has(.bad)) > .done {
      grid-column: 1 / -1;
      justify-self: start;
    }
  }

  /* Narrower still: the exercise goes under the moves it is about. */
  @container (max-width: 19rem) {
    .bad,
    .phase > .b,
    .done {
      grid-column: 1 / -1;
      justify-self: start;
    }
    .phase > .b {
      margin-top: var(--s1);
    }
  }

  :global(.narrow-layout) .review {
    bottom: auto;
    container-type: inline-size;
  }
  :global(.narrow-layout) .zone.left.review {
    order: 1;
  }
  :global(.narrow-layout) .words {
    overflow: visible;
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
  :global(.narrow-layout) .phases {
    overflow: visible;
  }
  /* Under a finger the question is as tall as any other control. */
  :global(.narrow-layout) .how {
    display: inline-flex;
    align-items: center;
    min-height: var(--hit);
  }
  /* In one column there is all the height the page wants: the whole lines again. */
  :global(.narrow-layout) .bad {
    grid-column: 1 / -1;
    flex-flow: column;
  }
  :global(.narrow-layout) .bad button {
    display: grid;
    align-items: start;
  }
  :global(.narrow-layout) .full {
    display: inline;
  }
  :global(.narrow-layout) .brief {
    display: none;
  }
  :global(.narrow-layout) .phase > .b,
  :global(.narrow-layout) .done {
    grid-column: 1 / -1;
    justify-self: start;
  }
</style>
