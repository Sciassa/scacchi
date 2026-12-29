<script lang="ts">
  /*
   * Where my time goes: three questions, each with a simple chart and a
   * sentence that only restates the counts. Every number opens the moves it
   * was counted from, further to the right, and the board shows the one
   * under the pointer. Counted in the worker, on analysed games only.
   */
  import { INITIAL_FEN } from 'chessops/fen';
  import { untrack } from 'svelte';

  import { moveNumber, toItalian } from '../../board/notation';
  import { replay, type Step } from '../../board/replay';
  import { allGames, archive } from '../../review/archive.svelte';
  import { opponentOf, type StoredGame } from '../../review/game';
  import { judgmentAt } from '../../review/reading';
  import { ENOUGH_GAMES, PHASE_NAME, timeSentences, type Ref, type TimeReport } from '../../train/time';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { more } from '../../ui/more';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import { work } from '../../work/client';

  let report = $state.raw<TimeReport | null>(null);
  let games: Record<string, StoredGame> = {};
  $effect(() => {
    void archive.list.length;
    let current = true;
    void allGames()
      .then((all) => {
        const byId: Record<string, StoredGame> = {};
        for (const game of all) byId[game.id] = game;
        return work('time', { games: all }).then((counted) => {
          if (!current) return;
          games = byId;
          report = counted;
        });
      })
      .catch(() => {});
    return () => (current = false);
  });

  const said = $derived(report && report.missing === 0 ? timeSentences(report) : null);
  const spent = $derived(report?.phases.reduce((sum, phase) => sum + phase.spent, 0) ?? 0);
  const mostErrors = $derived(Math.max(1, ...(report?.phases.map((phase) => phase.errors.length) ?? [])));
  const percent = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

  /* ---------- a number, opened ---------- */
  let chosen = $state.raw<{ title: string; refs: readonly Ref[] } | null>(null);
  let pointed = $state.raw<Ref | null>(null);
  const pick = (title: string, refs: readonly Ref[]): void => {
    chosen = { title, refs };
    pointed = refs[0] ?? null;
  };

  let steps: Record<string, Step[]> = {};
  function stepsOf(game: StoredGame): Step[] {
    if (!steps[game.id]) {
      try {
        steps[game.id] = replay(game.sans);
      } catch {
        steps[game.id] = [];
      }
    }
    return steps[game.id]!;
  }
  const when = (at: number): string => new Date(at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  const rows = $derived(
    (chosen?.refs ?? []).flatMap((ref) => {
      const game = games[ref.gameId];
      if (!game) return [];
      const move = ref.ply !== undefined ? `${moveNumber(ref.ply + 1)}${toItalian(game.sans[ref.ply] ?? '')}` : '';
      return [{ ref, game, move, opponent: opponentOf(game).name, href: ref.ply !== undefined ? hrefFor('rivedi', game.id, ref.ply + 1) : hrefFor('rivedi', game.id) }];
    }),
  );

  // The board shows the move under the pointer: the position it left, with the judgment of Lichess.
  $effect(() => {
    const board = stage.board;
    const ref = pointed;
    if (!board) return;
    untrack(() => {
      const game = ref ? games[ref.gameId] : undefined;
      board.host.setAttribute('aria-label', 'Scacchiera: la mossa scelta');
      if (!game) {
        board.setOrientation('white');
        board.setPosition(INITIAL_FEN);
        showLight({ type: 'ambient' });
        return;
      }
      const all = stepsOf(game);
      const step = all[ref?.ply ?? all.length - 1];
      board.setOrientation(game.me);
      if (!step) return board.setPosition(INITIAL_FEN);
      const kind = ref?.ply !== undefined ? (judgmentAt(game, ref.ply)?.severity ?? 'good') : 'good';
      board.setPosition(step.fen, step.move, kind);
      showLight(kind === 'good' ? { type: 'ambient' } : { type: 'judgement', kind, level: 'rest' });
    });
  });
</script>

<section class="zone right time" aria-label="Dove perdo tempo" data-time={report ? (report.missing > 0 ? 'few' : 'ready') : 'loading'} in:zoneIn out:zoneOut>
  <div class={['cols', { picked: chosen !== null }]}>
  <div class="questions" {@attach more}>
    <a class="quiet back" href={hrefFor('allenati')}><Icon name="arrow-left" />Allenati</a>
    {#if !report}
      <p class="soft">Conto i tempi delle tue partite…</p>
    {:else if report.missing > 0}
      <h2 class="big">Servono {ENOUGH_GAMES} partite analizzate.</h2>
      <p class="then">
        {#if report.games === 0}Per ora non ce n’è nessuna.{:else}{report.games === 1 ? 'Per ora ce n’è una' : `Per ora ce ne sono ${report.games}`}: ne {report.missing === 1 ? 'manca 1' : `mancano ${report.missing}`}.{/if} Con meno partite i conti direbbero poco.
      </p>
      <a class="b primary" href={hrefFor('rivedi')}><Icon name="binoculars" />Apri le partite in Rivedi</a>
    {:else if said}
      <p class="soft over">Su {report.games} partite analizzate.</p>

      <figure>
        <figcaption class="ask">In quale fase spendi il tempo, e in quale sbagli?</figcaption>
        <table>
          <thead>
            <tr><th scope="col"><span class="sr-only">Fase</span></th><th scope="col">Tempo</th><th scope="col">Errori</th></tr>
          </thead>
          <tbody>
            {#each report.phases as phase (phase.phase)}
              <tr>
                <th scope="row">{PHASE_NAME[phase.phase]}</th>
                <td>
                  <span class="bar"><i style:transform="scaleX({spent > 0 ? phase.spent / spent : 0})"></i></span>
                  <span class="wide val">{percent(phase.spent, spent)}%</span>
                </td>
                <td>
                  <span class="bar"><i class="err" style:transform="scaleX({phase.errors.length / mostErrors})"></i></span>
                  <button type="button" class="wide val num" disabled={phase.errors.length === 0} onclick={() => pick(`Errori: ${PHASE_NAME[phase.phase].toLowerCase()}`, phase.errors)}>{phase.errors.length}</button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="then">{said.phases}</p>
      </figure>

      <figure>
        <figcaption class="ask">Gli errori arrivano in fretta o dopo aver pensato?</figcaption>
        <div class="split">
          <button type="button" style:flex-grow={Math.max(1, report.quick.length)} disabled={report.quick.length === 0} onclick={() => pick('Errori giocati in fretta', report!.quick)}>
            <b class="wide">{report.quick.length}</b><span>in fretta</span>
          </button>
          <button type="button" class="second" style:flex-grow={Math.max(1, report.slow.length)} disabled={report.slow.length === 0} onclick={() => pick('Errori dopo aver pensato', report!.slow)}>
            <b class="wide">{report.slow.length}</b><span>dopo aver pensato</span>
          </button>
        </div>
        <p class="then">{said.pace}</p>
        <p class="soft note">«In fretta»: meno tempo della tua mossa mediana in quella partita.</p>
      </figure>

      <figure>
        <figcaption class="ask">Quante partite perdi per il tempo?</figcaption>
        <div class="split">
          <button type="button" style:flex-grow={Math.max(1, report.lostOnTime.length)} disabled={report.lostOnTime.length === 0} onclick={() => pick('Sconfitte per il tempo', report!.lostOnTime)}>
            <b class="wide">{report.lostOnTime.length}</b><span>per il tempo</span>
          </button>
          <button type="button" class="second" style:flex-grow={Math.max(1, report.lost.length - report.lostOnTime.length)} disabled={report.lost.length === 0} onclick={() => pick('Tutte le sconfitte', report!.lost)}>
            <b class="wide">{report.lost.length}</b><span>sconfitte in tutto</span>
          </button>
        </div>
        <p class="then">{said.flag}</p>
      </figure>
    {/if}
  </div>

  {#if report && report.missing === 0}
    <div class="from" aria-live="polite">
      {#if chosen}
        <button type="button" class="quiet back three" onclick={() => (chosen = null)}><Icon name="arrow-left" />Le tre domande</button>
        <h3 class="ask">{chosen.title}</h3>
        <p class="soft">{rows.length === 1 ? 'Una voce' : `${rows.length} voci`}: aprine una per rivederla.</p>
        <nav aria-label={chosen.title} {@attach more}>
          {#each rows as row (row.ref.gameId + ':' + (row.ref.ply ?? ''))}
            <a href={row.href} class={{ on: row.ref === pointed }} onpointerenter={() => (pointed = row.ref)} onfocus={() => (pointed = row.ref)}>
              <span class="who" data-name title={row.opponent}>{row.opponent}</span>
              {#if row.move}<span class="narrow">{row.move}</span>{/if}
              <span class="soft">{when(row.game.at)}</span>
            </a>
          {/each}
        </nav>
      {:else}
        <p class="soft hint">Ogni numero si apre: qui compaiono le mosse e le partite da cui nasce.</p>
      {/if}
    </div>
  {/if}
  </div>
</section>

<style>
  .cols {
    display: flex;
    flex: 1 1 auto;
    gap: clamp(1.5rem, 6cqw, 5rem);
    min-width: 0;
    min-height: 0;
  }
  /*
   * The way back stays at the top, where the other screens of Allenati have it; the rest sits in
   * the middle of what is left when it fits, and in a low window starts from the top and scrolls
   * (auto margins give way to the content: never centred and cut).
   */
  .questions {
    display: flex;
    flex: 0 1 31rem;
    flex-direction: column;
    gap: clamp(0.9rem, 2.6vh, 2rem);
    min-width: min(100%, 19rem);
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .questions > :global(*) {
    flex: none;
  }
  .back {
    align-self: flex-start;
  }
  .questions > :global(.back + *) {
    margin-top: auto;
  }
  .questions > :global(:last-child) {
    margin-bottom: auto;
  }
  /* An action is as wide as its words, not as the column. */
  .questions > a.b {
    align-self: flex-start;
  }
  .over {
    font-size: 1.05rem;
  }
  .big {
    font-size: clamp(2rem, 11cqw, 3.4rem);
    font-weight: 720;
    line-height: 1.04;
    text-wrap: balance;
  }
  figure {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    margin: 0;
  }
  .then {
    max-width: 44ch;
    font-size: 1.08rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .note {
    font-size: max(13px, 0.9rem);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    padding: 0.15rem 0.8rem 0.15rem 0;
    color: var(--soft);
    font-size: max(13px, 0.95rem);
    font-weight: 540;
    text-align: left;
    white-space: nowrap;
  }
  tbody th {
    color: var(--ink);
    font-weight: 600;
  }
  td {
    width: 42%;
    padding: 0.15rem 0.8rem 0.15rem 0;
  }
  td:last-child {
    padding-right: 0;
  }
  td {
    display: table-cell;
  }
  .bar {
    display: inline-block;
    width: calc(100% - 3.6rem);
    height: 0.75rem;
    overflow: hidden;
    border-radius: 0.3rem;
    background: var(--fill);
    vertical-align: middle;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--board-light);
    transform-origin: left;
  }
  .bar i.err {
    background: var(--k-mistake);
  }
  .val {
    display: inline-block;
    min-width: 3rem;
    font-size: 1.05rem;
    font-weight: 660;
    text-align: right;
    vertical-align: middle;
  }
  .num {
    min-height: 2rem;
    border-radius: 0.5rem;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.22em;
  }
  .num:disabled {
    text-decoration: none;
    cursor: default;
  }
  .split {
    display: flex;
    gap: 3px;
    min-height: 4.2rem;
  }
  .split button {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    justify-content: center;
    min-width: 7.5rem;
    padding: 0.4rem 0.9rem;
    border-radius: var(--r-control);
    background: var(--board-light);
    color: var(--on-light);
    line-height: 1.1;
  }
  .split button.second {
    background: var(--fill-2);
    color: var(--ink);
  }
  .split button:disabled {
    cursor: default;
  }
  .split b {
    font-size: 1.7rem;
    font-weight: 740;
  }
  .split span {
    font-size: max(13px, 0.92rem);
    font-weight: 560;
  }

  /* Far from the board: where a number comes from. */
  .from {
    display: flex;
    flex: 1 1 18rem;
    flex-direction: column;
    justify-content: center;
    gap: var(--s2);
    min-width: 0;
    max-width: 30rem;
    min-height: 0;
  }
  .hint {
    max-width: 24ch;
    font-size: 1.3rem;
    line-height: 1.3;
    text-wrap: balance;
  }
  .from nav {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
  }
  .from a {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: var(--s3);
    align-items: baseline;
    min-height: var(--hit);
    padding: 0.6rem 0.8rem;
    margin-inline: -0.8rem;
    border-radius: var(--r-control);
    text-decoration: none;
  }
  .from a.on,
  .from a:hover {
    background: var(--fill);
  }
  .who {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .from .narrow {
    font-size: 1.1rem;
  }
  .three {
    display: none;
  }
  /* A zone too narrow for both: the questions, or the moves behind one number. */
  @container (max-width: 54rem) {
    .cols.picked .questions,
    .cols:not(.picked) .from {
      display: none;
    }
    .questions,
    .from {
      flex: 1 1 auto;
      max-width: none;
    }
    .from {
      justify-content: flex-start;
    }
    .three {
      display: inline-flex;
    }
  }
</style>
