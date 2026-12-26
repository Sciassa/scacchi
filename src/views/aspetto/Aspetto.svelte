<script lang="ts">
  import type { Color, NormalMove } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import { tick } from 'svelte';

  import type { Board } from '../../board/Board';
  import BoardView from '../../board/BoardView.svelte';
  import { attachInput } from '../../board/input';
  import { KINDS, LABELLED_KINDS, type MoveKind } from '../../board/kinds';
  import type { MotionLevel } from '../../board/motion';
  import { PIECE_SET_IDS, PIECE_SETS, pieceUrl, type PieceSetId } from '../../board/pieces';
  import { playSound } from '../../board/sound';
  import { DEMO_GAME } from '../../demo/game';
  import { replay } from '../../demo/replay';
  import { BOARD_THEMES, cleanMusicUrl } from '../../store/prefs';
  import { prefs, resetPrefs, system } from '../../store/prefs.svelte';
  import { openMusic } from '../../ui/actions';
  import KindGlyph from '../../ui/KindGlyph.svelte';
  import { hrefFor } from '../../ui/route';

  const steps = replay(DEMO_GAME.moves.map((m) => m.san));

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
  const SWATCH = ['wn', 'wk', 'bq', 'bb'] as const;

  let board: Board | undefined = $state();
  let orientation: Color = $state('white');
  let musicDraft = $state(prefs.musicUrl);
  let musicError = $state('');

  // The preview starts on the brilliant move of the demo game, and can be played on.
  $effect(() => {
    if (!board) return;
    const b = board;
    const step = steps[START]!;
    b.setPosition(step.fen, step.move, 'good');
    return attachInput(b, {
      movable: () => 'both',
      onMove: (move, meta) => void b.play(move, resultOf(b, move), meta),
    });
  });

  function resultOf(b: Board, move: NormalMove): MoveKind {
    const after = b.position.clone();
    after.play(move);
    return after.isCheckmate() ? 'mate' : 'good';
  }

  function showEffect(kind: (typeof LABELLED_KINDS)[number]): void {
    if (!board) return;
    const i = SAMPLE[kind];
    const step = steps[i]!;
    board.setPosition(step.fenBefore, steps[i - 1]?.move);
    void board.play(step.move, kind);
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
    const move = board && anyMove(board);
    if (move) board?.wrong(move);
  }

  function showHint(): void {
    const move = board && anyMove(board);
    if (move) board?.nudge(move.from);
  }

  function setMotion(level: MotionLevel): void {
    prefs.motion = level;
    // After the preference has been applied to the board.
    void tick().then(() => showEffect('brilliant'));
  }

  function toggleSounds(): void {
    prefs.sounds = !prefs.sounds;
    if (prefs.sounds) void tick().then(() => playSound('good'));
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

  const isTheme = (light: string, dark: string): boolean => prefs.light === light && prefs.dark === dark;
</script>

{#snippet swatch(light: string, dark: string, set: PieceSetId)}
  <span class="quad" aria-hidden="true">
    {#each SWATCH as code, i (code)}
      <i style:background-color={i === 0 || i === 3 ? light : dark} style:background-image={`url("${pieceUrl(set, code)}")`}></i>
    {/each}
  </span>
{/snippet}

<section class="aspetto" aria-labelledby="aspetto-title">
  <div class="stage">
    <BoardView label="Anteprima della scacchiera: puoi muovere i pezzi" {orientation} bind:board />
  </div>

  <div class="settings">
    <h1 class="title" id="aspetto-title">Aspetto</h1>

    <div class="column">
      <fieldset>
        <legend>Scacchiera</legend>
        <div class="swatches">
          {#each BOARD_THEMES as theme (theme.id)}
            <button
              type="button"
              class="pick"
              aria-pressed={isTheme(theme.light, theme.dark)}
              onclick={() => {
                prefs.light = theme.light;
                prefs.dark = theme.dark;
              }}
            >
              {@render swatch(theme.light, theme.dark, prefs.pieces)}
              {theme.name}
            </button>
          {/each}
        </div>
        <div class="colors">
          <label><input type="color" bind:value={prefs.light} />Case chiare</label>
          <label><input type="color" bind:value={prefs.dark} />Case scure</label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Pezzi</legend>
        <div class="swatches">
          {#each PIECE_SET_IDS as id (id)}
            <button type="button" class="pick" aria-pressed={prefs.pieces === id} onclick={() => (prefs.pieces = id)}>
              {@render swatch(prefs.light, prefs.dark, id)}
              {PIECE_SETS[id].name}
            </button>
          {/each}
        </div>
        <p class="soft small">
          {PIECE_SETS[prefs.pieces].credit}
          <a href={hrefFor('crediti')}>Tutti i crediti</a>
        </p>
      </fieldset>

      <fieldset>
        <legend>Scacchiera di prova</legend>
        <p class="soft small">Muovi i pezzi sulla scacchiera, con un clic o trascinandoli, per sentire come risponde.</p>
        <div class="actions">
          <button type="button" onclick={() => board?.setPosition()}>Posizione iniziale</button>
          <button type="button" onclick={() => (orientation = opposite(orientation))}>Gira la scacchiera</button>
          <button type="button" aria-pressed={prefs.coords} onclick={() => (prefs.coords = !prefs.coords)}>Coordinate</button>
        </div>
      </fieldset>
    </div>

    <div class="column">
      <fieldset>
        <legend>Animazioni</legend>
        <div class="segment">
          {#each MOTION as level (level.id)}
            <button type="button" aria-pressed={prefs.motion === level.id} onclick={() => setMotion(level.id)}>
              {level.name}
            </button>
          {/each}
        </div>
        {#if system.reducedMotion}
          <p class="soft small">Il sistema chiede meno movimento: qui gli effetti restano spenti, qualunque scelta tu faccia.</p>
        {/if}
        <p class="sub">Rivedi una mossa con il suo effetto</p>
        <div class="effects">
          {#each LABELLED_KINDS as kind (kind)}
            <button type="button" onclick={() => showEffect(kind)}>
              <KindGlyph {kind} />
              {KINDS[kind].label}
            </button>
          {/each}
          <button type="button" class="plain" onclick={showWrong}>Risposta sbagliata</button>
          <button type="button" class="plain" onclick={showHint}>Suggerimento</button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Suoni</legend>
        <div class="sound">
          <button type="button" aria-pressed={prefs.sounds} onclick={toggleSounds}>Suoni delle mosse</button>
          <label class={{ off: !prefs.sounds }}>
            Volume
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              disabled={!prefs.sounds}
              bind:value={prefs.volume}
              onchange={() => playSound('tap')}
            />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>La mia musica</legend>
        <p class="soft small">
          Salva il link di una playlist: «Apri la mia musica» la apre in un’altra finestra, da affiancare all’app.
        </p>
        <form
          class="music"
          onsubmit={(e) => {
            e.preventDefault();
            saveMusic();
          }}
        >
          <input
            type="url"
            aria-label="Link della playlist"
            aria-invalid={musicError !== ''}
            aria-describedby={musicError ? 'music-error' : undefined}
            placeholder="https://…"
            autocomplete="off"
            spellcheck="false"
            bind:value={musicDraft}
          />
          <button type="submit">Salva</button>
          <button type="button" disabled={!prefs.musicUrl} onclick={() => openMusic(prefs.musicUrl)}>
            Apri la mia musica
          </button>
        </form>
        {#if musicError}<p class="error small" id="music-error" role="alert">{musicError}</p>{/if}
      </fieldset>

      <div class="actions">
        <button type="button" onclick={resetPrefs}>Torna ai valori iniziali</button>
      </div>
    </div>
  </div>
</section>

<style>
  .aspetto {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
  .settings {
    display: grid;
    align-content: start;
    gap: 26px;
    padding: 0 18px 24px;
  }
  .column {
    display: grid;
    align-content: start;
    gap: 26px;
  }
  fieldset {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 10px;
    font-size: 1.08em;
    font-weight: 600;
  }
  .small {
    max-width: 60ch;
    font-size: 0.9em;
    text-wrap: pretty;
  }
  .sub {
    margin-top: 8px;
    font-weight: 500;
  }
  .error {
    color: #f0a4a8;
  }

  /* board and piece pickers */
  .swatches {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
    gap: 10px;
  }
  .pick {
    display: block;
    padding: 8px;
    background: var(--panel);
    line-height: 1.3;
    text-align: left;
  }
  .pick:hover {
    background: var(--raised);
  }
  .pick[aria-pressed='true'] {
    background: var(--panel);
    color: var(--ink);
    box-shadow: 0 0 0 2px var(--ink);
  }
  .quad {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin-bottom: 8px;
    overflow: hidden;
    border-radius: 3px;
  }
  .quad i {
    aspect-ratio: 1;
    background: 50% / 92% no-repeat;
  }
  .colors {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 22px;
  }
  .colors label {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .colors input {
    width: 52px;
    height: var(--hit);
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  /* animations */
  .segment {
    display: flex;
    gap: 6px;
    max-width: 420px;
  }
  .segment button {
    flex: 1 1 0;
    padding: 0 10px;
  }
  .effects {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .effects button {
    padding: 0 14px 0 8px;
  }
  .effects .plain {
    padding: 0 14px;
  }

  /* sound and music */
  .sound {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 22px;
  }
  .sound label {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: var(--hit);
  }
  .sound label.off {
    color: var(--soft);
  }
  .sound input {
    width: 180px;
    accent-color: var(--ink);
  }
  .music {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .music input {
    flex: 1 1 220px;
  }

  @media (min-width: 760px) {
    .aspetto {
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0;
      height: 100dvh;
    }
    .stage {
      align-self: center;
      width: min(100dvh - 32px, 46vw);
      margin: 16px;
    }
    .settings {
      padding: 16px 24px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #3a414b transparent;
    }
  }
  @media (min-width: 1500px) and (min-aspect-ratio: 19/10) {
    .stage {
      width: min(100dvh - 3.6vh, 42vw);
      margin: 0 1.2vw 0 1.4vw;
    }
    .settings {
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
      align-content: center;
      gap: 3vh 3vw;
      padding: 2vh 2.4vw 2vh 1.2vw;
    }
    .settings h1 {
      grid-column: 1 / -1;
    }
    .column {
      gap: 3.2vh;
    }
    .swatches {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }
</style>
