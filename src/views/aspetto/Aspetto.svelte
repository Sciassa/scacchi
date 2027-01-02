<script lang="ts">
  /*
   * How the board looks and moves. Two strips of large samples (boards,
   * pieces), the effects to try with a click, and one row of controls.
   * Everything changes the board beside it at once. What is used rarely
   * (own colours, turning the board, defaults) stays in the margins,
   * as quiet text.
   */
  import { more } from '../../ui/more';
  import type { Color, NormalMove } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import { tick } from 'svelte';

  import { allowed } from '../../play/assistance.svelte';

  import type { Board } from '../../board/Board';
  import { DROP_STYLES, type DropStyle } from '../../board/drop';
  import { attachInput } from '../../board/input';
  import { KINDS, LABELLED_KINDS, type MoveKind } from '../../board/kinds';
  import { motion, type MotionLevel } from '../../board/motion';
  import { PIECE_SET_IDS, PIECE_SETS, pieceUrl, type PieceSetId } from '../../board/pieces';
  import { CLASSIC, PIECE_PAIRS, pairOf, tintOf, type PiecePair } from '../../board/tint';
  import { playSound } from '../../board/sound';
  import { DEMO_GAME } from '../../demo/game';
  import { replay } from '../../board/replay';
  import { chooseEdition, editionNow, fetchFull, full, FULL_MB, lookForFull } from '../../engine/full.svelte';
  import { LAST, old, setOld } from '../../engine/old.svelte';
  import type { Edition } from '../../engine/record';
  import { BOARD_THEMES, lookOf, tintIn } from '../../store/prefs';
  import { DEMO_OWNER, deleteMine, exportMine, importMine } from '../../store/mine.svelte';
  import { prefs, resetPrefs, system } from '../../store/prefs.svelte';
  import { roveRadio } from '../../ui/radio';
  import { inDemo, who } from '../../lichess/who.svelte';
  import { notify } from '../../ui/notice.svelte';
  import { pace, setSpeed, SPEEDS } from '../../ui/pace.svelte';
  import Icon from '../../ui/Icon.svelte';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { lightCues, playLight } from '../../ui/moveLight';
  import { hrefFor } from '../../ui/route';
  import Retry from '../../ui/Retry.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';
  import Strip, { type Sample } from '../../ui/Strip.svelte';
  import Switch from '../../ui/Switch.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  const steps = replay(DEMO_GAME.moves);

  /** The move of the demo game that shows each effect best. Index into the game. */
  const SAMPLE: Readonly<Record<(typeof LABELLED_KINDS)[number], number>> = {
    brilliant: 18, // 10. Cxb5
    great: 24, // 13. Txd7
    best: 8, // 5. Dxf3
    inacc: 7, // 4… Axf3
    mistake: 11, // 6… Cf6
    blunder: 17, // 9… b5
    mate: 32, // 17. Td8#
  };
  const START = SAMPLE.brilliant;

  const MOTION: readonly { id: MotionLevel; name: string }[] = [
    { id: 'piena', name: 'Piene' },
    { id: 'sobria', name: 'Sobrie' },
    { id: 'spente', name: 'Spente' },
  ];

  /** What a dragged piece does when it is let go: the name and what one sees. */
  const DROPS: Readonly<Record<DropStyle, { name: string; what: string }>> = {
    appoggio: { name: 'Appoggio', what: 'Scende, preme appena la casa e si ferma.' },
    oscillazione: { name: 'Oscillazione', what: 'Si inclina mentre lo porti, poi dondola e si raddrizza.' },
    rimbalzo: { name: 'Rimbalzo', what: 'Cade, si schiaccia un attimo e rimbalza.' },
  };

  const board = $derived(stage.board);
  /** False during a live game: no trial effects, and the preview cannot be played on. */
  const free = $derived(allowed('effects'));
  let orientation: Color = $state('white');
  let stopLight = (): void => {};

  /** The pieces as they are shown now: their colours, and a line around those the squares would hide. */
  const look = $derived(lookOf(prefs));
  /** The colours of the pieces: none for «Classico». What is shown is what is used, a tone put right included. */
  const tint = $derived(tintIn(prefs));
  const pair = $derived(pairOf(tint)?.id ?? null);
  const pairAt = $derived(Math.max(0, PIECE_PAIRS.findIndex((p) => p.id === pair)));

  /** The pieces turn over one after another and show the new colours. */
  function wear(light: string, dark: string, turning: boolean): void {
    const change = (): void => {
      prefs.pieceLight = light;
      prefs.pieceDark = dark;
    };
    if (turning && board && (light !== prefs.pieceLight || dark !== prefs.pieceDark)) board.turn(change);
    else change();
  }
  const pickPair = (picked: PiecePair): void => wear(picked.tint?.light ?? '', picked.tint?.dark ?? '', true);
  /** A colour of my own: it stays a light one, or a dark one, whatever I pick; the other is the one in use. */
  function pickOwn(side: 'light' | 'dark', value: string): void {
    const now = tint ?? CLASSIC;
    const next = side === 'light' ? tintOf(value, now.dark) : tintOf(now.light, value);
    wear(next.light, next.dark, false);
  }

  // Side by side the samples read as a strip of board: light and dark alternate.
  const boards = $derived(
    BOARD_THEMES.map((theme, i): Sample<string> => {
      const [top, bottom] = i % 2 === 0 ? ([theme.light, theme.dark] as const) : ([theme.dark, theme.light] as const);
      return {
        id: theme.id,
        name: theme.name,
        top: { color: top, piece: pieceUrl(prefs.pieces, i % 2 === 0 ? 'wk' : 'bn', look) },
        bottom: { color: bottom, piece: pieceUrl(prefs.pieces, i % 2 === 0 ? 'bb' : 'wq', look) },
      };
    }),
  );
  const sets = $derived(
    PIECE_SET_IDS.map((id, i): Sample<PieceSetId> => {
      const [top, bottom] = i % 2 === 0 ? ([prefs.light, prefs.dark] as const) : ([prefs.dark, prefs.light] as const);
      return {
        id,
        name: PIECE_SETS[id].name,
        top: { color: top, piece: pieceUrl(id, i % 2 === 0 ? 'wn' : 'bk', look) },
        bottom: { color: bottom, piece: pieceUrl(id, i % 2 === 0 ? 'bn' : 'wq', look) },
      };
    }),
  );
  /** The sample the board looks like now. None, with colours of one's own. */
  const theme = $derived(BOARD_THEMES.find((t) => t.light === prefs.light && t.dark === prefs.dark)?.id ?? null);

  // The preview starts on the brilliant move of the demo game, and can be played on.
  $effect(() => {
    if (!board) return;
    const b = board;
    const step = steps[START]!;
    b.host.setAttribute('aria-label', 'Anteprima della scacchiera: puoi muovere i pezzi');
    b.setPosition(step.fen, step.move, 'good');
    showLight({ type: 'ambient' });
    const detach = attachInput(b, {
      // During a live game this would be a second board to try moves on: it stays still.
      movable: () => (allowed('effects') ? 'both' : null),
      onMove: (move, meta) => void b.play(move, resultOf(b, move), meta),
    });
    // Whatever interrupts an effect also puts the room back in its ambient light.
    const forget = b.onStop(() => {
      stopLight();
      showLight({ type: 'ambient' });
    });
    return () => {
      detach();
      forget();
      stopLight();
    };
  });

  $effect(() => {
    board?.setOrientation(orientation);
  });

  function resultOf(b: Board, move: NormalMove): MoveKind {
    const after = b.position.clone();
    after.play(move);
    return after.isCheckmate() ? 'mate' : 'good';
  }

  function showEffect(kind: (typeof LABELLED_KINDS)[number]): void {
    if (!board || !allowed('effects')) return;
    const i = SAMPLE[kind];
    const step = steps[i]!;
    board.setPosition(step.fenBefore, steps[i - 1]?.move);
    void board.play(step.move, kind);
    // The room follows the move: dark while a brilliant piece hangs, lit when it lands.
    stopLight = playLight(lightCues(kind, motion.calm, 'ambient', board.impact));
  }

  /** The first legal move of the position on the board: enough to show a refusal or a hint. */
  function anyMove(b: Board): { from: number; to: number } | undefined {
    for (let from = 0; from < 64; from++) {
      const target = b.targetsFrom(from)[0];
      if (target) return { from, to: target.square };
    }
    return undefined;
  }

  function showWrong(): void {
    if (!allowed('effects')) return;
    const move = board && anyMove(board);
    if (move) board?.wrong(move);
  }

  function showHint(): void {
    if (!allowed('effects')) return;
    const move = board && anyMove(board);
    if (move) board?.nudge(move.from);
  }

  function setMotion(level: MotionLevel): void {
    prefs.motion = level;
    // After the preference has been applied to the board.
    void tick().then(() => showEffect('brilliant'));
  }

  /** Chooses how a piece lands, and shows it: the piece that moved last is let go from a little above. */
  function pickDrop(style: DropStyle): void {
    prefs.drop = style;
    void tick().then(() => {
      const b = board;
      if (!b || !allowed('effects')) return;
      let el: HTMLElement | undefined;
      for (const square of [steps[START]!.move.to, ...Array.from({ length: 64 }, (_, i) => i)]) {
        el = b.pieceElement(square);
        if (el) break;
      }
      if (!el) return;
      const cell = b.host.clientWidth / 8;
      b.cancelAnimations(el);
      b.land(el, { x: cell * 0.45, y: -cell * 0.6, tilt: 12, cell, fresh: false });
    });
  }

  function setSounds(on: boolean): void {
    prefs.sounds = on;
    if (on) void tick().then(() => playSound('good'));
  }

  function pickBoard(id: string): void {
    const picked = BOARD_THEMES.find((t) => t.id === id);
    if (!picked) return;
    prefs.light = picked.light;
    prefs.dark = picked.dark;
  }

  /* ---------- my data ---------- */
  let picker = $state<HTMLInputElement | undefined>();
  // Deleting takes two presses, like resigning: the first one only asks.
  let deleting = $state(false);
  let deletingTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(deletingTimer));
  const count = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`);

  /** A fault while reading or writing what this browser keeps: said, with what to do. */
  const storageTrouble = (what: string): void => notify(`Non riesco a ${what}: l’archivio di questo browser non risponde. Ricarica la pagina e riprova.`, 7000);

  async function saveData(): Promise<void> {
    const made = await exportMine().catch(() => null);
    if (!made) return storageTrouble('preparare il file');
    const { exercises, openings, clocks, colours } = made;
    // What else travels in the file, beside exercises and openings.
    const extras = [...(clocks > 0 ? [count(clocks, 'tempo preferito', 'tempi preferiti')] : []), ...(colours ? ['i colori dei pezzi'] : [])];
    const also = extras.length > 0 ? ` e ${extras.join(' e ')}` : '';
    const inside = extras.length > 0 ? `: dentro ${clocks === 1 || (clocks === 0 && !colours) ? 'c’è' : 'ci sono'} ${extras.join(' e ')}` : ': per ora è vuoto';
    notify(exercises + openings === 0 ? `File salvato. Non c’è ancora nessun esercizio${inside}.` : `File salvato: ${count(exercises, 'esercizio', 'esercizi')}, ${count(openings, 'voce', 'voci')} delle aperture${also}.`);
  }

  async function loadData(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // The same file can be chosen again.
    input.value = '';
    if (!file) return;
    const result = await importMine(await file.text().catch(() => '')).catch(() => null);
    if (!result) return storageTrouble('prendere i dati dal file');
    if (!result.ok) {
      const here = inDemo() ? 'qui c’è la demo' : `qui ci sono i dati di ${who().username}`;
      notify(result.why === 'unreadable' ? 'Questo file non contiene dati di Scacchi.' : result.owner === DEMO_OWNER ? `Questo file viene dalla demo: ${here}.` : `Questo file è di ${result.owner}: ${here}.`, 7000);
    } else if (result.exercises + result.openings + result.clocks === 0 && !result.colours) {
      notify('Niente di nuovo: quello che c’è nel file è già qui.');
    } else {
      const extras = [...(result.clocks > 0 ? [count(result.clocks, 'tempo preferito', 'tempi preferiti')] : []), ...(result.colours ? ['i colori dei pezzi'] : [])];
      notify(`Presi dal file: ${count(result.exercises, 'esercizio', 'esercizi')}, ${count(result.openings, 'voce', 'voci')} delle aperture${extras.length > 0 ? ` e ${extras.join(' e ')}` : ''}.`);
    }
  }

  let clearing = $state(false);

  /* ---------- the engine ---------- */
  const EDITIONS: readonly { id: Edition; name: string }[] = [
    { id: 'full', name: 'Completo' },
    { id: 'lite', name: 'Leggero' },
  ];
  $effect(() => void lookForFull());
  const megabytes = (bytes: number): number => Math.floor(bytes / 1e6);
  /** Which engine analyses now, and what is happening to the complete one. */
  const engineState = $derived(
    full.phone ? 'phone' : full.choice === 'lite' ? 'lite' : full.fell !== '' ? 'fell' : full.kept ? (editionNow() === 'full' ? 'full' : 'reload') : full.loading ? 'loading' : full.problem !== '' ? 'problem' : allowed('engine') ? 'coming' : 'held',
  );
  const engineSays = $derived.by(() => {
    switch (engineState) {
      case 'phone':
        return 'Sul telefono analizza Stockfish 19 leggero.';
      case 'lite':
        return 'In uso: Stockfish 19 leggero.';
      case 'fell':
        return full.fell;
      case 'full':
        return 'In uso: Stockfish 19 completo.';
      case 'reload':
        return 'Il completo è qui, ma dopo una ricarica forzata analizza il leggero: ricarica la pagina normalmente.';
      case 'loading':
        return `Scarico il completo: ${megabytes(full.got)} di ${FULL_MB} MB. Intanto analizza il leggero.`;
      case 'problem':
        return full.problem;
      case 'held':
        return 'Il completo si scarica a partita finita, mai durante. Intanto: leggero.';
      default:
        return `Il completo (${FULL_MB} MB) si scarica una volta sola. Intanto analizza il leggero.`;
    }
  });
  async function askDelete(): Promise<void> {
    clearTimeout(deletingTimer);
    if (!deleting) {
      deleting = true;
      deletingTimer = setTimeout(() => (deleting = false), 4000);
      return;
    }
    deleting = false;
    // A result of a puzzle may still be on its way to Lichess: until that is settled the button says it is working.
    clearing = true;
    const done = await deleteMine().catch(() => null);
    clearing = false;
    if (!done) return storageTrouble('cancellare');
    const lost = done.unsent === 0 ? '' : done.unsent === 1 ? ' Un risultato di un puzzle non era ancora arrivato a Lichess: è andato perso.' : ` ${done.unsent} risultati di puzzle non erano ancora arrivati a Lichess: sono andati persi.`;
    notify(`Cancellato da questo browser: partite scaricate, esercizi e progressi. Su Lichess non è cambiato nulla.${lost}`, lost ? 10_000 : 7000);
  }
</script>

<section class="zone right aspetto" aria-label="Aspetto" in:zoneIn out:zoneOut {@attach more}>
  <div class="block grow">
    <header>
      <h2>Scacchiera</h2>
      <div class={['own', { on: theme === null }]}>
        <span>Colori tuoi</span>
        <label title="Case chiare"><input type="color" aria-label="Case chiare" bind:value={prefs.light} /></label>
        <label title="Case scure"><input type="color" aria-label="Case scure" bind:value={prefs.dark} /></label>
      </div>
      <!-- Of the board, like its colours: beside them. -->
      <Switch checked={prefs.coords} onchange={(on) => (prefs.coords = on)}>Coordinate</Switch>
    </header>
    <Strip label="Scacchiera" items={boards} value={theme} onpick={pickBoard} />
  </div>

  <div class="block grow">
    <header>
      <h2>Pezzi</h2>
      <!-- Their colours: six pairs, a light and a dark one each, and a pair of one's own. -->
      <div class="pairs" role="radiogroup" aria-label="Colori dei pezzi">
        {#each PIECE_PAIRS as option, i (option.id)}
          <button
            type="button"
            role="radio"
            class="pair"
            aria-checked={option.id === pair}
            aria-label={option.name}
            title={option.name}
            tabindex={i === pairAt ? 0 : -1}
            style:--l={(option.tint ?? CLASSIC).light}
            style:--d={(option.tint ?? CLASSIC).dark}
            onclick={() => pickPair(option)}
            onkeydown={(e) => roveRadio(e, i, PIECE_PAIRS.length, (n) => pickPair(PIECE_PAIRS[n]!))}
          ></button>
        {/each}
      </div>
      <div class={['own', { on: pair === null }]}>
        <span>Colori tuoi</span>
        <label title="Pezzi chiari"><input type="color" aria-label="Pezzi chiari" value={(tint ?? CLASSIC).light} oninput={(e) => pickOwn('light', e.currentTarget.value)} /></label>
        <label title="Pezzi scuri"><input type="color" aria-label="Pezzi scuri" value={(tint ?? CLASSIC).dark} oninput={(e) => pickOwn('dark', e.currentTarget.value)} /></label>
      </div>
      <a class="quiet-link soft" href={hrefFor('crediti')}>Tutti i crediti</a>
    </header>
    <Strip label="Pezzi" items={sets} value={prefs.pieces} onpick={(id) => (prefs.pieces = id)} />
  </div>

  <div class="block">
    <header>
      <h2 id="drop-title">Quando lasci un pezzo</h2>
      {#if system.reducedMotion || prefs.motion === 'spente'}
        <p class="aside soft">Con le animazioni spente il pezzo si posa e basta.</p>
      {:else}
        <p class="aside soft hint">Trascina un pezzo sulla scacchiera per provare.</p>
        <!-- Where the three sentences do not fit side by side, only the one of the choice made is shown. -->
        <p class="aside soft chosen">{DROPS[prefs.drop].what}</p>
      {/if}
    </header>
    <div class="drops" role="radiogroup" aria-labelledby="drop-title">
      {#each DROP_STYLES as style, i (style)}
        <button
          type="button"
          role="radio"
          aria-checked={prefs.drop === style}
          tabindex={prefs.drop === style ? 0 : -1}
          title={DROPS[style].what}
          onclick={() => pickDrop(style)}
          onkeydown={(e) => roveRadio(e, i, DROP_STYLES.length, (n) => pickDrop(DROP_STYLES[n]!))}
        >
          <b>{DROPS[style].name}</b>
          <span>{DROPS[style].what}</span>
        </button>
      {/each}
    </div>
  </div>

  <div class="block">
    <header>
      <h2>Effetti delle mosse</h2>
      <!-- The sounds are of the moves: with them. -->
      <div class="sound">
        <Switch checked={prefs.sounds} onchange={setSounds}>Suoni</Switch>
        <input
        class="volume"
        type="range"
        aria-label="Volume"
        min="0"
        max="1"
        step="0.05"
        disabled={!prefs.sounds}
        bind:value={prefs.volume}
        onchange={() => playSound('tap')}
      />
      </div>
      {#if !free}
        <p class="aside soft" role="status">Spenti durante la partita: tornano quando finisce.</p>
      {/if}
      <div class="aside">
        <button type="button" class="quiet" onclick={() => board?.setPosition()}>
          <Icon name="skip-back" />Posizione iniziale
        </button>
        <button type="button" class="quiet" onclick={() => (orientation = opposite(orientation))}>
          <Icon name="arrows-down-up" />Gira la scacchiera
        </button>
      </div>
    </header>
    <div class="effects">
      {#each LABELLED_KINDS as kind (kind)}
        <button type="button" disabled={!free} onclick={() => showEffect(kind)}>
          <KindGlyph {kind} />
          <span>{KINDS[kind].label}</span>
          <Icon name="play-fill" />
        </button>
      {/each}
      <button type="button" disabled={!free} onclick={showWrong}>
        <span class="tile"><Icon name="x" /></span>
        <span>Risposta sbagliata</span>
        <Icon name="play-fill" />
      </button>
      <button type="button" disabled={!free} onclick={showHint}>
        <span class="tile"><Icon name="lightbulb" /></span>
        <span>Suggerimento</span>
        <Icon name="play-fill" />
      </button>
    </div>
  </div>

  <!--
    Three choices on one line, each with its name over it: how much things move, how fast what
    goes by itself goes, and which Stockfish analyses here (its name is the sentence that says
    what the engine is doing).
  -->
  <div class="row choices">
    <div class="named">
      <span aria-hidden="true">Animazioni</span>
      <Segmented label="Intensità delle animazioni" options={MOTION} value={prefs.motion} onchange={setMotion} />
    </div>
    <div class="named" title="Il ritmo di ciò che scorre da solo: le mosse di una linea, una partita che si rivede, il perché di un errore.">
      <span aria-hidden="true">Scorrimento delle mosse</span>
      <Segmented label="Scorrimento delle mosse" options={SPEEDS} value={pace.speed} onchange={setSpeed} />
    </div>
    <div class="named edition">
      <p class="using motor" role="status" data-engine={engineState}>
        {engineSays}
        {#if engineState === 'problem'}<Retry inline name="full" busy={full.loading} onclick={() => void fetchFull()} />{/if}
      </p>
      {#if !full.phone}
        <Segmented label="Edizione di Stockfish" options={EDITIONS} value={full.choice} onchange={chooseEdition} />
      {/if}
    </div>
    <span class="old" title="Quando l’app è ferma Stockfish analizza qui, una alla volta, le ultime {LAST} partite che nessuno ha analizzato. Mai durante una partita."><Switch checked={old.on} onchange={setOld}>Analizza le partite vecchie</Switch></span>
    {#if system.reducedMotion}
      <p class="soft note">Il sistema chiede meno movimento: qui gli effetti restano spenti.</p>
    {/if}
  </div>

  <!-- My data: what this browser remembers of my training. Used rarely, said plainly. -->
  <div class="row last data" role="group" aria-labelledby="data-title">
    <p id="data-title" class="about">Esercizi e progressi stanno solo in questo browser.</p>
    <!-- The three of my data go together: on the sentence's line, or all three on the next. -->
    <span class="trio">
    <button type="button" class="quiet" onclick={() => void saveData()}><Icon name="download-simple" />Esporta</button>
    <button type="button" class="quiet" onclick={() => picker?.click()}><Icon name="upload-simple" />Importa</button>
    <input
      bind:this={picker}
      class="sr-only"
      type="file"
      accept="application/json,.json"
      tabindex="-1"
      aria-hidden="true"
      onchange={(e) => void loadData(e.currentTarget)}
    />
    <button type="button" class={['quiet', { sure: deleting }]} disabled={clearing} onclick={() => void askDelete()}>
      <Icon name="trash" />{clearing ? 'Cancello…' : deleting ? 'Confermi? Cancella tutto' : 'Cancella tutto'}
    </button>
    </span>
    <!-- The look, not the data: apart from the three before it. -->
    <button type="button" class="quiet reset" onclick={resetPrefs}>
      <Icon name="arrow-counter-clockwise" />Torna ai valori iniziali
    </button>
  </div>
</section>

<style>
  /*
   * At 21:9 everything fits the height of the window: the two strips take
   * what the rest leaves. In a smaller zone the content scrolls.
   */
  .aspetto {
    justify-content: space-between;
    /* Closer together when the zone is small (a container cannot query itself). */
    gap: clamp(0.9rem, var(--room) * 0.03 - 0.1rem, 1.5rem);
    padding-left: calc(var(--gutter-right) * 1.3);
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .block {
    display: flex;
    flex: none;
    flex-direction: column;
  }
  .block.grow {
    flex: 1 1 14rem;
    max-height: 18rem;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    /* What goes with a heading stands beside it, near the board: not at the far edge. */
    align-items: center;
    gap: 0 2.2rem;
    min-height: 2.6rem;
    margin-bottom: 0.5rem;
  }
  h2 {
    font-size: 1.35rem;
    font-weight: 640;
    font-stretch: 108%;
  }
  .aside {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s5);
    font-size: var(--small);
  }
  p.aside {
    display: block;
  }

  /* The colours of the pieces: six round samples, half light and half dark, the chosen one inside a ring. */
  .pairs {
    display: flex;
    align-items: center;
  }
  .pair {
    display: grid;
    place-items: center;
    width: 2.6rem;
    min-height: var(--hit);
  }
  .pair::before {
    content: '';
    width: 1.7rem;
    height: 1.7rem;
    border-radius: 50%;
    background: linear-gradient(115deg, var(--l) 50%, var(--d) 50%);
    box-shadow: 0 0 0 2px var(--line);
  }
  .pair[aria-checked='true']::before {
    box-shadow:
      0 0 0 2px var(--floor),
      0 0 0 4px var(--ink);
  }
  .quiet-link {
    font-size: var(--small);
    white-space: nowrap;
  }

  /* Colours of one's own: two small wells beside the heading. */
  .own {
    display: flex;
    align-items: center;
    color: var(--soft);
    font-size: var(--small);
  }
  .own.on {
    color: var(--ink);
    font-weight: 660;
  }
  .own span {
    margin-right: 0.3rem;
  }
  .own label {
    display: grid;
    place-items: center;
    width: 2.6rem;
    min-height: var(--hit);
    cursor: pointer;
  }
  input[type='color'] {
    width: 1.7rem;
    height: 1.7rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    box-shadow: 0 0 0 2px var(--line);
    cursor: pointer;
    appearance: none;
  }
  input[type='color']::-webkit-color-swatch-wrapper {
    padding: 0;
  }
  input[type='color']::-webkit-color-swatch {
    border: 0;
    border-radius: 50%;
  }
  input[type='color']::-moz-color-swatch {
    border: 0;
    border-radius: 50%;
  }

  /* How a piece lands: three choices on a line each, the chosen one under a bright line. */
  .drops {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 1.4rem;
  }
  .drops button {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.1rem;
    min-height: var(--hit);
    padding: 0.55rem 0 0.2rem;
    border-top: 1px solid var(--line);
    color: var(--soft);
    text-align: left;
  }
  .drops b {
    font-size: 1.12rem;
    font-weight: 640;
    font-stretch: 108%;
  }
  .drops span {
    font-size: var(--small);
    line-height: 1.3;
  }
  /* Only where the three sentences are not shown under the names (see below). */
  p.chosen {
    display: none;
  }
  .drops button[aria-checked='true'] {
    border-top-color: var(--ink);
    color: var(--ink);
    box-shadow: inset 0 1px 0 var(--ink);
  }

  /* Effects: a list on thin lines. A click plays the move on the board. */
  .effects {
    display: grid;
    /* Wide enough for the longest name on one line. */
    grid-template-columns: repeat(auto-fit, minmax(13.2rem, 1fr));
    gap: 0 1.4rem;
  }
  .effects button {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.9rem;
    min-height: 3.5rem;
    border-top: 1px solid var(--line);
    font-size: 1.12rem;
    font-weight: 560;
    white-space: nowrap;
  }
  .effects button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .effects button:disabled :global(.glyph),
  .effects button:disabled .tile {
    transform: none;
  }
  .effects button:disabled > :global(.icon) {
    opacity: 0;
  }
  .effects :global(.glyph),
  .tile {
    font-size: 1.1rem;
    transition: transform 300ms var(--out);
  }
  .tile {
    display: grid;
    flex: none;
    place-items: center;
    width: 2em;
    height: 2em;
    border-radius: 0.56em;
    background: var(--fill-2);
  }
  .tile :global(.icon) {
    width: 1.25em;
    height: 1.25em;
  }
  .effects button > :global(.icon) {
    position: absolute;
    right: 0;
    width: 1.1rem;
    height: 1.1rem;
    opacity: 0;
    transition: opacity var(--quick);
  }
  .effects button:hover :global(.glyph),
  .effects button:hover .tile {
    transform: scale(1.14);
  }
  .effects button:hover > :global(.icon),
  .effects button:focus-visible > :global(.icon) {
    opacity: 0.8;
  }

  .row {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 2.4rem;
  }
  /* The choices stand on one line, their controls level at the bottom whatever their names take. */
  .row.choices {
    align-items: end;
    gap: 0.6rem 1.6rem;
  }
  /* A choice with its name over it. */
  .named {
    display: grid;
    gap: 0.3rem;
    min-width: 0;
  }
  .named > span,
  .using {
    color: var(--soft);
    font-size: var(--small);
    line-height: 1.25;
  }
  .choices :global(.seg) {
    width: 17.5rem;
  }
  /* The engine: its choice, and over it the sentence that says what it is doing, which is also its label. */
  .edition {
    flex: 1 1 13rem;
  }
  .edition :global(.seg) {
    width: 13rem;
  }
  .using {
    margin: 0;
    font-variant-numeric: tabular-nums;
    text-wrap: balance;
  }
  /* The switch is as tall as the controls beside it. */
  .old {
    display: flex;
    align-items: center;
    min-height: max(44px, 2.6rem);
    margin-bottom: 0.25rem;
  }
  /* A switch beside a heading keeps its hit area without making the heading taller. */
  header :global(.switch) {
    margin-block: -0.4rem;
  }
  .row.last {
    gap: 0 0.9rem;
    margin-top: -0.7rem;
    color: var(--soft);
  }
  .sound {
    display: flex;
    align-items: center;
    gap: 1.2rem;
  }
  .volume {
    width: clamp(6rem, 12cqw, 9rem);
  }
  .note {
    flex: 1 1 14rem;
    font-size: var(--small);
  }
  .row.last {
    column-gap: 1.6rem;
  }
  .row.data {
    margin-top: -0.5rem;
  }
  /* The three go to the next line together; only where even that line is too short for them do they part. */
  .trio {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 1.6rem;
    min-width: 0;
  }
  /* The last action stands at the far end of the row when there is room for that. */
  .reset {
    margin-left: auto;
  }
  /* In a narrow window the sentence takes a line of its own and may go on two. */
  .about {
    flex: 0 1 auto;
    min-width: 0;
  }
  .sure {
    color: var(--ink);
  }

  /* One column: fixed heights, in the flow of the page. */
  :global(.narrow-layout) .aspetto {
    overflow: visible;
    padding-left: 1.1rem;
  }
  :global(.narrow-layout) .block.grow {
    flex: none;
    max-height: none;
  }
  :global(.narrow-layout) .row.last {
    margin-top: 0;
    row-gap: var(--s2);
  }
  /*
   * A zone that is not the whole side of a 21:9 screen: how a piece lands
   * is three names on one line, with the sentence of the chosen one beside
   * the heading, and the samples are lower.
   */
  @container (max-width: 64rem) {
    .drops span,
    p.hint {
      display: none;
    }
    p.chosen {
      display: block;
    }
    .drops button {
      padding-top: 0.35rem;
    }
    .aspetto :global(.strip .tiles) {
      min-height: 4.7rem;
    }
    .effects button {
      min-height: var(--hit);
    }
    header {
      min-height: 2.2rem;
      margin-bottom: 0.3rem;
    }
    /* The three choices share a line, each control a little narrower; the switch goes right under them. */
    .row.choices {
      gap: 0 1.1rem;
    }
    .old {
      margin-bottom: 0;
    }
    .row.data {
      margin-top: -0.9rem;
    }
    /* The colours of the pieces keep their hit area without making their heading taller than the board's. */
    .pairs,
    header .own {
      margin-block: -0.35rem;
    }
    .choices :global(.seg) {
      width: 14rem;
    }
    .edition {
      flex-basis: 11rem;
    }
    .edition :global(.seg) {
      width: 11rem;
    }
  }
  /* A zone of middle width: the list of effects in smaller type, so that three columns stay. */
  @container (max-width: 48rem) {
    .effects {
      grid-template-columns: repeat(auto-fit, minmax(11.6rem, 1fr));
      gap: 0 1rem;
    }
    .effects button {
      gap: 0.6rem;
      min-height: var(--hit);
      font-size: 1rem;
    }
    .effects :global(.glyph),
    .tile {
      font-size: 1rem;
    }
    .row {
      gap: 0.5rem 1.6rem;
    }
    /* The names say enough: the sentence of each is in its tooltip. */
    p.chosen {
      display: none;
    }
    /* Two choices to a line here, each as wide as its half. */
    .row.choices {
      row-gap: 0.5rem;
    }
    .named {
      flex: 1 1 14rem;
    }
    .choices :global(.seg) {
      width: 100%;
    }
    .sound {
      gap: 0.9rem;
    }
    .volume {
      width: 5rem;
    }
  }
  /* Beside another window: the essential, closer together. */
  @container (max-width: 34rem) {
    /* Two columns while there is room, then one; a long name may take two lines. */
    .effects {
      grid-template-columns: repeat(auto-fit, minmax(10.6rem, 1fr));
    }
    .effects button {
      line-height: 1.15;
      white-space: normal;
    }
    header {
      min-height: 0;
    }
    .reset {
      margin-left: 0;
    }
    .row.last {
      margin-top: -0.3rem;
    }
    /* The choices share a line while two fit, each as wide as its part of it. */
    .row {
      column-gap: 0.8rem;
    }
    .named {
      flex: 1 1 12rem;
    }
    .choices :global(.seg) {
      width: 100%;
    }
    /* A long sentence of the engine takes its lines from the samples, not from the screen. */
    .aspetto :global(.strip .tiles) {
      min-height: 3.6rem;
    }
  }
</style>
