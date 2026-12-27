<script lang="ts">
  /*
   * How the board looks and moves. Two strips of large samples (boards,
   * pieces), the effects to try with a click, and one row of controls.
   * Everything changes the board beside it at once. What is used rarely
   * (own colours, music, turning the board, defaults) stays in the margins,
   * as quiet text.
   */
  import type { Color, NormalMove } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import { tick } from 'svelte';

  import { allowed } from '../../play/assistance.svelte';

  import type { Board } from '../../board/Board';
  import { attachInput } from '../../board/input';
  import { KINDS, LABELLED_KINDS, type MoveKind } from '../../board/kinds';
  import { motion, type MotionLevel } from '../../board/motion';
  import { PIECE_SET_IDS, PIECE_SETS, pieceUrl, type PieceSetId } from '../../board/pieces';
  import { playSound } from '../../board/sound';
  import { DEMO_GAME } from '../../demo/game';
  import { replay } from '../../board/replay';
  import { LAST, old, setOld } from '../../engine/old.svelte';
  import { BOARD_THEMES, cleanMusicUrl } from '../../store/prefs';
  import { DEMO_OWNER, deleteMine, exportMine, importMine } from '../../store/mine.svelte';
  import { prefs, resetPrefs, system } from '../../store/prefs.svelte';
  import { inDemo, who } from '../../lichess/who.svelte';
  import { notify } from '../../ui/notice.svelte';
  import { openMusic } from '../../ui/actions';
  import Icon from '../../ui/Icon.svelte';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { lightCues, playLight } from '../../ui/moveLight';
  import { hrefFor } from '../../ui/route';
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

  const board = $derived(stage.board);
  /** False during a live game: no trial effects, and the preview cannot be played on. */
  const free = $derived(allowed('effects'));
  let orientation: Color = $state('white');
  let musicDraft = $state(prefs.musicUrl);
  let musicError = $state('');
  // The field follows the saved link when it changes elsewhere: defaults, another tab.
  $effect(() => {
    musicDraft = prefs.musicUrl;
    musicError = '';
  });
  let stopLight = (): void => {};

  // Side by side the samples read as a strip of board: light and dark alternate.
  const boards = $derived(
    BOARD_THEMES.map((theme, i): Sample<string> => {
      const [top, bottom] = i % 2 === 0 ? ([theme.light, theme.dark] as const) : ([theme.dark, theme.light] as const);
      return {
        id: theme.id,
        name: theme.name,
        top: { color: top, piece: pieceUrl(prefs.pieces, i % 2 === 0 ? 'wk' : 'bn') },
        bottom: { color: bottom, piece: pieceUrl(prefs.pieces, i % 2 === 0 ? 'bb' : 'wq') },
      };
    }),
  );
  const sets = $derived(
    PIECE_SET_IDS.map((id, i): Sample<PieceSetId> => {
      const [top, bottom] = i % 2 === 0 ? ([prefs.light, prefs.dark] as const) : ([prefs.dark, prefs.light] as const);
      return {
        id,
        name: PIECE_SETS[id].name,
        top: { color: top, piece: pieceUrl(id, i % 2 === 0 ? 'wn' : 'bk') },
        bottom: { color: bottom, piece: pieceUrl(id, i % 2 === 0 ? 'bn' : 'wq') },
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
    stopLight = playLight(lightCues(kind, motion.calm, 'ambient'));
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

  function saveMusic(): void {
    const clean = cleanMusicUrl(musicDraft);
    if (musicDraft.trim() !== '' && clean === '') {
      musicError = 'Il link non è valido. Deve cominciare con https://';
      return;
    }
    musicError = '';
    prefs.musicUrl = clean;
    musicDraft = clean;
  }
  /* ---------- my data ---------- */
  let picker = $state<HTMLInputElement | undefined>();
  // Deleting takes two presses, like resigning: the first one only asks.
  let deleting = $state(false);
  let deletingTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(deletingTimer));
  const count = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`);

  async function saveData(): Promise<void> {
    const { exercises, lines } = await exportMine();
    notify(exercises + lines === 0 ? 'File salvato. Per ora è vuoto: non c’è ancora nessun esercizio.' : `File salvato: ${count(exercises, 'esercizio', 'esercizi')}, ${count(lines, 'linea', 'linee')} del repertorio.`);
  }

  async function loadData(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // The same file can be chosen again.
    input.value = '';
    if (!file) return;
    const result = await importMine(await file.text().catch(() => ''));
    if (!result.ok) {
      const here = inDemo() ? 'qui c’è la demo' : `qui ci sono i dati di ${who().username}`;
      notify(result.why === 'unreadable' ? 'Questo file non contiene dati di Scacchi.' : result.owner === DEMO_OWNER ? `Questo file viene dalla demo: ${here}.` : `Questo file è di ${result.owner}: ${here}.`, 7000);
    } else if (result.exercises + result.lines === 0) {
      notify('Niente di nuovo: quello che c’è nel file è già qui.');
    } else {
      notify(`Presi dal file: ${count(result.exercises, 'esercizio', 'esercizi')}, ${count(result.lines, 'linea', 'linee')} del repertorio.`);
    }
  }

  async function askDelete(): Promise<void> {
    clearTimeout(deletingTimer);
    if (!deleting) {
      deleting = true;
      deletingTimer = setTimeout(() => (deleting = false), 4000);
      return;
    }
    deleting = false;
    await deleteMine();
    notify('Cancellato da questo browser: partite scaricate, esercizi e progressi. Su Lichess non è cambiato nulla.', 7000);
  }
</script>

<section class="zone right aspetto" aria-label="Aspetto" in:zoneIn out:zoneOut>
  <div class="block grow">
    <header>
      <h2>Scacchiera</h2>
      <div class={['own', { on: theme === null }]}>
        <span>Colori tuoi</span>
        <label title="Case chiare"><input type="color" aria-label="Case chiare" bind:value={prefs.light} /></label>
        <label title="Case scure"><input type="color" aria-label="Case scure" bind:value={prefs.dark} /></label>
      </div>
    </header>
    <Strip label="Scacchiera" items={boards} value={theme} onpick={pickBoard} />
  </div>

  <div class="block grow">
    <header>
      <h2>Pezzi</h2>
      <p class="aside soft">
        <span class="credit">{PIECE_SETS[prefs.pieces].credit}</span>
        <a href={hrefFor('crediti')}>Tutti i crediti</a>
      </p>
    </header>
    <Strip label="Pezzi" items={sets} value={prefs.pieces} onpick={(id) => (prefs.pieces = id)} />
  </div>

  <div class="block">
    <header>
      <h2>Effetti delle mosse</h2>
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

  <div class="row">
    <Segmented label="Intensità delle animazioni" options={MOTION} value={prefs.motion} onchange={setMotion} />
    <Switch checked={prefs.coords} onchange={(on) => (prefs.coords = on)}>Coordinate</Switch>
    <span title="Quando l’app è ferma Stockfish analizza qui, una alla volta, le ultime {LAST} partite che nessuno ha analizzato. Mai durante una partita."><Switch checked={old.on} onchange={setOld}>Analizza le partite vecchie</Switch></span>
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
    {#if system.reducedMotion}
      <p class="soft note">Il sistema chiede meno movimento: qui gli effetti restano spenti.</p>
    {/if}
  </div>

  <div class="row last">
    <form
      class="music"
      onsubmit={(e) => {
        e.preventDefault();
        saveMusic();
      }}
    >
      <Icon name="music-notes" />
      <input
        type="url"
        aria-label="Link della tua musica"
        aria-invalid={musicError !== ''}
        aria-describedby={musicError ? 'music-error' : undefined}
        placeholder="Link della tua playlist, https://…"
        autocomplete="off"
        spellcheck="false"
        bind:value={musicDraft}
      />
      <!-- There is something to save only when the field differs from the saved link. -->
      {#if musicDraft.trim() !== prefs.musicUrl}
        <button type="submit" class="b">Salva</button>
      {/if}
      {#if prefs.musicUrl}
        <button type="button" class="quiet" onclick={() => openMusic(prefs.musicUrl)}>
          <Icon name="arrow-up-right" />Apri la mia musica
        </button>
      {/if}
      {#if musicError}<p class="error" id="music-error" role="alert">{musicError}</p>{/if}
    </form>
    <button type="button" class="quiet" onclick={resetPrefs}>
      <Icon name="arrow-counter-clockwise" />Torna ai valori iniziali
    </button>
  </div>

  <!-- My data: what this browser remembers of my training. Used rarely, said plainly. -->
  <div class="row last data" role="group" aria-labelledby="data-title">
    <p id="data-title" class="about">Esercizi e progressi stanno solo in questo browser.</p>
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
    <button type="button" class={['quiet', { sure: deleting }]} onclick={() => void askDelete()}>
      <Icon name="trash" />{deleting ? 'Confermi? Cancella tutto' : 'Cancella tutto'}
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
  /* The form lays its parts out in the row itself, beside the last action. */
  .music {
    display: contents;
  }
  .music input {
    flex: 0 1 19rem;
    min-width: 12rem;
  }
  .row.last {
    column-gap: 1.6rem;
  }
  .row.data {
    margin-top: -1.1rem;
  }
  /* In a narrow window the sentence takes a line of its own and may go on two. */
  .about {
    flex: 0 1 auto;
    min-width: 0;
  }
  .sure {
    color: var(--ink);
  }
  /* Only the note beside the field: the icons of the buttons keep their own space. */
  .music > :global(.icon) {
    margin-right: -0.7rem;
  }
  .error {
    order: 1;
    flex-basis: 100%;
    color: var(--danger-text);
    font-size: var(--small);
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
  }
  /* Beside another window: the essential, closer together. */
  @container (max-width: 34rem) {
    .credit {
      display: none;
    }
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
    .music input {
      flex: 1 1 12rem;
    }
    .row.last {
      margin-top: -0.3rem;
    }
  }
</style>
