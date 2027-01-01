<script lang="ts">
  /*
   * Which game to look at again. The list stands beside the board, and the
   * board shows how the game under the pointer ended; further away, in
   * large shapes, how it went. One click on a row opens the game.
   */
  import { more } from '../../ui/more';
  import { INITIAL_FEN } from 'chessops/fen';
  import { tick } from 'svelte';

  import { replay } from '../../board/replay';
  import { inDemo } from '../../lichess/who.svelte';
  import { endingOf, verdict } from '../../play/outcome';
  import { archive, gameById, setFast, shown, syncGames } from '../../review/archive.svelte';
  import { opponentOf, mySide, type GameSummary, type StoredGame } from '../../review/game';
  import { timelineOf } from '../../review/timeline';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { italianOf } from '../../openings/italian';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import Switch from '../../ui/Switch.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  const games = $derived(shown());
  let chosen = $state<string | null>(null);
  let detail = $state.raw<StoredGame | null>(null);
  let rows = $state<HTMLElement | undefined>();
  let scrolled = $state(0);
  let tall = $state(0);

  // Up to date whenever the list is opened; a second call joins the first.
  $effect(() => void syncGames());

  // A pause asked by Lichess ends by itself: try again a little after it does.
  $effect(() => {
    if (archive.problem !== 'rate') return;
    const timer = setTimeout(() => void syncGames(), 62_000);
    return () => clearTimeout(timer);
  });

  // Something is always chosen: the newest game, until the player points at another.
  $effect(() => {
    if (games.length === 0) chosen = null;
    else if (!games.some((game) => game.id === chosen)) chosen = games[0]!.id;
  });

  /** The last games looked at, whole: pointing at one again costs nothing. */
  let cache: StoredGame[] = [];
  $effect(() => {
    const id = chosen;
    // An analysis that has just arrived changes the summary: read the game again.
    const analysed = games.find((game) => game.id === id)?.analysed;
    if (!id) {
      detail = null;
      return;
    }
    const known = cache.find((game) => game.id === id);
    if (known && (known.analysis !== undefined) === analysed) {
      detail = known;
      return;
    }
    let current = true;
    void gameById(id).then(
      (game) => {
        if (!current || !game) return;
        cache = [game, ...cache.filter((other) => other.id !== id)].slice(0, 80);
        detail = game;
      },
      () => {},
    );
    return () => (current = false);
  });

  // The board shows where the chosen game ended, from the player's side.
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    showLight({ type: 'ambient' });
    board.host.setAttribute('aria-label', 'Posizione finale della partita scelta');
    if (!detail) {
      board.setPosition(INITIAL_FEN);
      return;
    }
    let last;
    try {
      last = replay(detail.sans).at(-1);
    } catch {
      last = undefined;
    }
    board.setOrientation(detail.me);
    board.setPosition(last?.fen ?? INITIAL_FEN, last?.move, 'good');
  });

  /* ---------- only the rows in view are drawn ---------- */
  /** Width of the list: when it is narrow each row takes three lines instead of two. */
  let wide = $state(600);
  const rem = $derived(stage.frame?.rem ?? 16);
  // Under this width an opening with a long name would not fit beside the time and the day: each gets its own line.
  const tight = $derived(wide < rem * 30.5);
  const rowHeight = $derived(rem * (tight ? 5.9 : 4.4));
  const first = $derived(Math.max(0, Math.floor(scrolled / rowHeight) - 4));
  const count = $derived(Math.ceil((tall || 900) / rowHeight) + 8);
  const visible = $derived(games.slice(first, first + count));

  $effect(() => {
    const el = rows;
    if (!el) return;
    const observer = new ResizeObserver(() => (tall = el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  });

  async function step(delta: number): Promise<void> {
    const at = games.findIndex((game) => game.id === chosen);
    const next = games[Math.max(0, Math.min(games.length - 1, at + delta))];
    if (!next || !rows) return;
    chosen = next.id;
    const index = games.indexOf(next);
    const top = index * rowHeight;
    if (top < rows.scrollTop) rows.scrollTop = top;
    else if (top + rowHeight > rows.scrollTop + rows.clientHeight) rows.scrollTop = top + rowHeight - rows.clientHeight;
    await tick();
    rows.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus({ preventScroll: true });
  }
  function onkeydown(e: KeyboardEvent): void {
    const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'PageDown' ? 8 : e.key === 'PageUp' ? -8 : e.key === 'Home' ? -games.length : e.key === 'End' ? games.length : 0;
    if (delta === 0) return;
    e.preventDefault();
    void step(delta);
  }

  /* ---------- words ---------- */
  const RESULT: Readonly<Record<GameSummary['result'], string>> = { win: 'Vinta', loss: 'Persa', draw: 'Patta', none: 'Annullata' };
  const day = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
  const dayWithYear = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
  function when(at: number): string {
    const now = new Date();
    const then = new Date(at);
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / 86_400_000);
    if (days === 0) return 'oggi';
    if (days === 1) return 'ieri';
    return then.getFullYear() === now.getFullYear() ? day.format(then) : dayWithYear.format(then);
  }

  const said = $derived(detail ? verdict(endingOf(detail.status, detail.winner) ?? { winner: null, reason: 'closed' }, detail.me) : null);
  const sketch = $derived(detail ? timelineOf(detail) : null);
  const mine = $derived(detail ? mySide(detail) : null);
  const theirs = $derived(detail ? opponentOf(detail) : null);
  const percent = (value: number | undefined): string => (value === undefined ? '' : `${Math.round(value)}%`);
</script>

<section class="zone right games" aria-labelledby="games-title" in:zoneIn out:zoneOut>
  <div class="list" bind:clientWidth={wide}>
    <header>
      <h2 class="ask" id="games-title">Quale partita rivedi?</h2>
      <Switch checked={archive.fast} onchange={setFast}>Anche le più veloci</Switch>
    </header>

    <p class="status soft" role="status">
      {#if archive.problem === 'offline'}
        Lichess non risponde: qui sotto ci sono le partite già scaricate.
      {:else if archive.problem === 'rate'}
        Troppe richieste: Lichess chiede una pausa di un minuto. Riprendo da solo.
      {:else if archive.problem === 'refused'}
        Lichess ha risposto con un errore alla richiesta delle partite: non dipende dalla tua rete. Riprova tra poco.
      {:else if archive.importing && games.length === 0}
        Scarico le tue partite da Lichess…
      {:else if archive.importing}
        {games.length} partite, e ne arrivano altre.
      {:else if inDemo() && games.length > 0}
        Demo: {games.length} partite d’esempio, giocate davvero su Lichess.
      {:else if games.length > 0}
        {games.length} partite, la più recente in cima.
      {/if}
      {#if archive.problem !== ''}
        <Retry quiet onclick={() => void syncGames()} />
      {/if}
    </p>

    {#if games.length > 0}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <nav class="rows" aria-label="Partite" bind:this={rows} onscroll={() => (scrolled = rows?.scrollTop ?? 0)} {onkeydown} {@attach more}>
        <div class="window" style:height="{games.length * rowHeight}px">
          {#each visible as game, i (game.id)}
            <a
              class={['row', game.result, { on: game.id === chosen, tight }]}
              href={hrefFor('rivedi', game.id)}
              data-id={game.id}
              tabindex={game.id === chosen ? 0 : -1}
              style:transform="translateY({(first + i) * rowHeight}px)"
              onpointerenter={() => (chosen = game.id)}
              onfocus={() => (chosen = game.id)}
            >
              <span class="who"><b data-name title={game.opponent}>{game.opponent}</b>{#if game.opponentRating}<span class="soft">{game.opponentRating}</span>{/if}</span>
              <span class="res">{RESULT[game.result]}</span>
              <span class="open soft" title={game.opening ? italianOf(game.opening) : undefined}>{game.opening ? italianOf(game.opening) : 'Apertura non indicata'}</span>
              <span class="meta soft">
                <span class="wide">{game.time}</span> · {when(game.at)} ·
                {#if game.accuracy !== undefined}<span title={game.by === 'stockfish' ? 'Precisione: la formula di Lichess sulle valutazioni di Stockfish' : 'Precisione secondo Lichess'}>{percent(game.accuracy)}</span>{:else if game.analysed}analizzata{:else}da analizzare{/if}
              </span>
            </a>
          {/each}
        </div>
      </nav>
    {:else if archive.ready && !archive.importing && archive.problem === ''}
      <div class="empty">
        <p class="big">Ancora nessuna partita {archive.fast ? '' : 'Rapid o Classical'}.</p>
        <p class="soft">Quelle che giochi compaiono qui da sole, appena finite.{archive.fast ? '' : ' Se giochi solo partite più veloci, accendi l’interruttore qui sopra.'}</p>
        <a class="b primary" href={hrefFor('gioca')}><Icon name="sword" />Gioca</a>
      </div>
    {:else}
      <div class="rows" aria-hidden="true"></div>
    {/if}
  </div>

  <div class="detail" aria-live="polite">
    {#if detail && said && mine && theirs}
      <p class="result wide">{said.headline}</p>
      <p class="how">
        {said.detail}. Contro <b>{theirs.name}</b>{#if theirs.rating}<span class="soft">{` (${theirs.rating})`}</span>{/if}, con il {detail.me === 'white' ? 'Bianco' : 'Nero'}.
      </p>
      {#if detail.analysis && mine.accuracy !== undefined}
        <dl class="numbers">
          <div><dt>La tua precisione</dt><dd class="wide">{percent(mine.accuracy)}</dd></div>
          {#if theirs.accuracy !== undefined}<div><dt>La sua</dt><dd class="wide dim">{percent(theirs.accuracy)}</dd></div>{/if}
        </dl>
      {:else if !detail.analysis}
        <p class="soft pending">Non ancora analizzata: l’analisi parte da sola quando la apri.</p>
      {/if}
      {#if sketch?.line}
        <figure>
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="area" d={sketch.area} />
            <path class="edge" d={sketch.line} />
          </svg>
          <i class="level"></i>
          <figcaption class="soft">Il vantaggio del Bianco lungo la partita, secondo {detail.by === 'stockfish' ? 'Stockfish' : 'Lichess'}.</figcaption>
        </figure>
      {/if}
      <a class="b primary main" href={hrefFor('rivedi', detail.id)} tabindex="-1">Rivedi</a>
    {/if}
  </div>
</section>

<style>
  .games {
    flex-direction: row;
    gap: clamp(1.5rem, 6cqw, 5rem);
    padding-top: 2.4vh;
    padding-bottom: 2.4vh;
  }
  /* The list is read all the time: it stands right beside the board. */
  .list {
    display: flex;
    flex: 0 1 31rem;
    flex-direction: column;
    min-width: min(100%, 19rem);
    min-height: 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--s4);
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--s3);
    min-height: var(--hit);
  }
  .rows {
    position: relative;
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .window {
    position: relative;
  }
  .row {
    position: absolute;
    inset: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-content: center;
    gap: 0 var(--s4);
    height: 4.4rem;
    padding: 0 var(--s3);
    border-top: 1px solid var(--line);
    border-radius: 0;
    line-height: 1.35;
    text-decoration: none;
  }
  /* A narrow list: name and result, then the opening, then the rest, each on its line. */
  .row.tight {
    grid-template-columns: minmax(0, 1fr) auto;
    height: 5.9rem;
  }
  .row.tight .open,
  .row.tight .meta {
    grid-column: 1 / -1;
    text-align: left;
  }
  .row.on {
    border-radius: var(--r-control);
    border-top-color: transparent;
    background: var(--fill);
  }
  .row.on + .row {
    border-top-color: transparent;
  }
  .who {
    display: flex;
    gap: var(--s2);
    overflow: hidden;
    font-size: 1.12rem;
    white-space: nowrap;
  }
  .who .soft {
    flex: none;
  }
  .who b {
    overflow: hidden;
    font-weight: 640;
    text-overflow: ellipsis;
  }
  .res {
    font-weight: 640;
    text-align: right;
  }
  .loss .res,
  .draw .res,
  .none .res {
    color: var(--soft);
    font-weight: 540;
  }
  /*
   * The name of an opening is ours to show whole: it goes on a second line, never behind three dots.
   * Half the names of Lichess are longer than 45 letters, and a date of another year («30 dic 2026»)
   * leaves them even less room. The row is tall enough for two lines in both its forms.
   */
  .open {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-size: var(--small);
    text-wrap: balance;
  }
  .meta {
    font-size: var(--small);
    text-align: right;
    white-space: nowrap;
  }
  .meta .wide {
    letter-spacing: -0.02em;
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s3);
    margin-top: var(--s5);
  }
  .empty .big {
    font-size: 1.6rem;
    font-weight: 640;
    line-height: 1.2;
    text-wrap: balance;
  }
  .empty .b {
    margin-top: var(--s3);
  }

  /* Further from the board only large shapes: the result, two numbers, the line of the game. */
  /* It keeps a width in which its words can be read: where the two do not fit, the list gives way first. */
  .detail {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    justify-content: safe center;
    gap: var(--s4);
    max-width: 44rem;
    min-width: 14rem;
    min-height: 0;
    container-type: inline-size;
  }
  .result {
    font-size: clamp(2.4rem, 100cqw / 6.4, 6rem);
    font-weight: 760;
    line-height: 0.95;
  }
  .how {
    max-width: 34ch;
    font-size: 1.3rem;
    text-wrap: pretty;
  }
  /* A name is someone else's and can be twenty wide letters: it breaks, it never leaves the zone. */
  .how b {
    font-weight: 640;
    overflow-wrap: anywhere;
  }
  .numbers {
    display: flex;
    gap: min(var(--s7), 8cqw);
    margin-top: var(--s3);
  }
  dt {
    color: var(--soft);
  }
  dd {
    font-size: clamp(1.6rem, 15cqw, 3.6rem);
    font-weight: 700;
    line-height: 1.1;
  }
  dd.dim {
    color: var(--soft);
  }
  .pending {
    max-width: 34ch;
  }
  figure {
    position: relative;
    margin: var(--s3) 0 0;
  }
  figure svg {
    display: block;
    width: 100%;
    height: clamp(4rem, 13vh, 9rem);
  }
  .area {
    fill: #f5f5ec14;
  }
  .edge {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .level {
    position: absolute;
    inset: calc(clamp(4rem, 13vh, 9rem) / 2) 0 auto;
    height: 1px;
    background: var(--line);
  }
  figcaption {
    margin-top: var(--s2);
    font-size: var(--small);
  }
  .detail .main {
    max-width: 22rem;
    margin-top: var(--s4);
  }
  /* A docked window: the list keeps its place, the large shapes give way. */
  @container (max-width: 48rem) {
    .detail {
      display: none;
    }
    .list {
      flex-basis: 100%;
    }
  }
  :global(.narrow-layout) .games {
    flex-direction: column;
  }
  :global(.narrow-layout) .rows {
    flex: none;
    height: 60vh;
  }
  :global(.narrow-layout) .detail {
    display: none;
  }
</style>
