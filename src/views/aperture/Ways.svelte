<script lang="ts">
  /*
   * Three ways through the same position: my games, the players of my level,
   * the masters. The same move stands on the same row, so the comparison is
   * one glance across. Everything is a count of games from the explorer of
   * Lichess; "Ti stacchi qui" compares two of those counts and says no more.
   */
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { moveNumber, toItalian } from '../../board/notation';
  import { LichessError } from '../../lichess/http.svelte';
  import { inDemo } from '../../lichess/who.svelte';
  import { again, findDetachment, gamesAt, look, myGroups, search, SEARCH_PLIES, ways, type Column } from '../../openings/ask.svelte';
  import { addLine, answer, books, createStudy, flushPending, linesOf, recreateStudy, refresh, studiesAllowed, studyUrl } from '../../openings/book.svelte';
  import { detachment, detachmentSentence, gamesText, percent, rowsOf, showsPercent, SOURCES, spanOf, total, type MoveStat, type RecentGame, type Row, type Source } from '../../openings/explorer';
  import { COLOR_NAME, continuations, holds, lineOf, movesText, type Color } from '../../openings/repertoire';
  import { positionAt, restOf, uciOf } from '../../openings/route';
  import { isTyping } from '../../ui/actions';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import Permission from '../../ui/Permission.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { go } from '../../ui/router.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  let { color, path }: { color: Color; path: readonly string[] } = $props();

  const place = $derived(positionAt(path));
  const sans = $derived(lineOf(path)?.sans ?? []);
  const myTurn = $derived((path.length % 2 === 0) === (color === 'white'));
  const hrefOf = (to: readonly string[], side: Color = color): string => hrefFor('aperture', ...restOf(side, to));
  const goTo = (to: readonly string[], side: Color = color): void => go('aperture', ...restOf(side, to));

  /* ---------- the board ---------- */
  /** The moves the board is showing: a move made on it is not played a second time. */
  let shown: readonly string[] | null = null;
  $effect(() => {
    const board = stage.board;
    const to = path;
    const side = color;
    const { fen, last } = place;
    if (!board) return;
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
      board.setOrientation(side);
      const same = shown !== null && shown.join(' ') === to.join(' ');
      const oneMore = shown !== null && to.length === shown.length + 1 && shown.every((uci, i) => to[i] === uci);
      if (oneMore && last) void board.play(last, 'good', { brief: true });
      else if (!same) board.setPosition(fen, last);
      shown = [...to];
      showLight({ type: 'ambient' });
    });
  });

  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const { pos } = place;
    if (!board || !pos.isLegal(move)) return;
    const next = [...path, uciOf(pos, move)];
    shown = next;
    void board.play(move, 'good', { ...meta, brief: true });
    goTo(next);
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => 'both', onMove });
  });

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector('dialog[open]')) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('[role=radiogroup], .cb')) return;
    if (e.key === 'ArrowLeft' && path.length > 0) {
      e.preventDefault();
      goTo(path.slice(0, -1));
    } else if (e.key === 'Home' && path.length > 0) {
      e.preventDefault();
      goTo([]);
    }
  }

  /* ---------- the three columns ---------- */
  $effect(() => {
    look(color, path);
  });
  const rows = $derived(rowsOf({ mine: ways.mine.answer, level: ways.level.answer, masters: ways.masters.answer }));
  const groups = $derived(myGroups());
  const COLUMN_NAME: Readonly<Record<Source, string>> = { mine: 'Io', level: 'Il mio livello', masters: 'I maestri' };

  function under(source: Source, column: Column): string {
    const games = column.answer ? total(column.answer) : 0;
    switch (column.state) {
      case 'loading':
        return 'Chiedo a Lichess…';
      case 'partial':
        return `${gamesText(games)}, sto ancora contando…`;
      case 'ready':
        return gamesText(games);
      case 'empty':
        return 'Nessuna partita qui';
      case 'rate':
        return 'Troppe richieste: riprovo tra un minuto';
      case 'offline':
        return 'Senza rete: riprovo da solo';
      case 'closed':
        return 'Chiuso finché giochi';
      default:
        return 'Lichess ha risposto con un errore';
    }
  }
  const failed = $derived(SOURCES.some((source) => ways[source].state === 'failed'));

  interface Cell {
    readonly source: Source;
    readonly stat: MoveStat | null;
    /** Games with this move, and games from the position, in this column. */
    readonly n: number;
    readonly whole: number;
    /** Lichess has answered for this column: an empty cell means "never played". */
    readonly answered: boolean;
  }
  const table = $derived(
    rows.map((row) => ({
      row,
      cells: SOURCES.map((source): Cell => {
        const column = ways[source];
        const stat = row[source];
        return { source, stat, n: stat ? total(stat) : 0, whole: column.answer ? total(column.answer) : 0, answered: column.state === 'ready' || column.state === 'empty' };
      }),
    })),
  );

  /** How a move ends, in whole percentages that add up to the bar. */
  function ends(stat: MoveStat): { white: number; draws: number; black: number } {
    const n = total(stat);
    return { white: percent(stat.white, n), draws: percent(stat.draws, n), black: percent(stat.black, n) };
  }
  /** How much a move is played: a percentage from five games on, and never "0%" for a move that was played. */
  function shareText(n: number, whole: number): string {
    if (!showsPercent(whole)) return String(n);
    const share = percent(n, whole);
    return share === 0 && n > 0 ? '<1%' : `${share}%`;
  }
  const endsShort = (stat: MoveStat): string => {
    const e = ends(stat);
    return `${e.white} · ${e.draws} · ${e.black}`;
  };
  const endsText = (stat: MoveStat): string => {
    const e = ends(stat);
    return `Vince il Bianco ${e.white}%, patta ${e.draws}%, vince il Nero ${e.black}%`;
  };

  /* ---------- where I leave the masters ---------- */
  $effect(() => {
    const side = color;
    // Started by the colour alone. Were it to follow its own outcome, a search that fails
    // (no network, a pause) would start again at once, and ask the same thing without end.
    untrack(() => void findDetachment(side));
  });
  /** The move of this very position that I play often and the masters almost never. */
  const here = $derived(myTurn && ways.mine.state === 'ready' && ways.masters.state === 'ready' ? detachment(ways.mine.answer, ways.masters.answer) : null);
  const first = $derived(search.state === 'found' ? search.found : null);
  const atFirst = $derived(first !== null && first.path.join(' ') === path.join(' '));

  /* ---------- the repertoire ---------- */
  const book = $derived(books[color]);
  $effect(() => {
    void refresh(color);
  });
  const lines = $derived(linesOf(color));
  const inBook = $derived(path.length > 0 && holds(lines, path));
  const bookMoves = $derived(path.length === 0 || inBook ? continuations(lines, path) : []);
  const openingName = $derived(ways.opening?.name ?? '');
  const add = (): void => void addLine(color, path, openingName || movesText(sans.slice(0, 6)));

  /* ---------- the games behind a move of mine ---------- */
  let opened = $state.raw<{ uci: string; san: string; at: string } | null>(null);
  let behind = $state.raw<readonly RecentGame[] | 'asking' | 'rate' | 'failed'>('asking');
  const behindOpen = $derived(opened !== null && opened.at === path.join(' ') ? opened : null);
  function openGames(row: Row): void {
    const at = path.join(' ');
    if (opened?.uci === row.uci && opened.at === at) {
      opened = null;
      return;
    }
    opened = { uci: row.uci, san: row.san, at };
    behind = 'asking';
    const mine = opened;
    gamesAt(color, [...path, row.uci]).then(
      (found) => {
        if (opened === mine) behind = found?.recent ?? [];
      },
      (error: unknown) => {
        if (opened === mine) behind = error instanceof LichessError && error.kind === 'rate' ? 'rate' : 'failed';
      },
    );
  }
  const MONTH = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  function when(month: string | null): string {
    const m = /^(\d{4})-(\d{2})$/.exec(month ?? '');
    return m ? `${MONTH[Number(m[2]) - 1] ?? ''} ${m[1]}` : '';
  }
  const outcome = (game: RecentGame): string => (game.winner === null ? 'Patta' : game.winner === color ? 'Vinta' : 'Persa');
  const other = (game: RecentGame): { name: string; rating: number | null } => (color === 'white' ? game.black : game.white);
</script>

<svelte:window {onkeydown} />

<section
  class="zone right ways"
  aria-label="La stessa posizione, tre vie"
  data-key={ways.key}
  data-mine={ways.mine.state}
  data-level={ways.level.state}
  data-masters={ways.masters.state}
  data-search={search.state}
  data-book={book.state}
  in:zoneIn
  out:zoneOut
>
  <div class="cols">
    <div class="near">
      <Segmented
        label="Con quale colore giochi"
        options={[
          { id: 'white', name: 'Col Bianco' },
          { id: 'black', name: 'Col Nero' },
        ]}
        value={color}
        onchange={(side) => goTo(path, side)}
      />

      <div class="title">
        <h2 class="name" title={openingName || undefined}>{openingName || (path.length === 0 ? 'Posizione iniziale' : 'Apertura senza nome')}</h2>
        <nav class="path narrow" aria-label="Le mosse fin qui">
          {#if path.length === 0}
            <span class="soft">{myTurn ? 'Tocca a te: scegli una mossa, o giocala sulla scacchiera.' : 'Scegli una mossa, o giocala sulla scacchiera.'}</span>
          {:else}
            <a href={hrefOf([])}>Inizio</a>
            {#each sans as san, i (i)}
              <a href={hrefOf(path.slice(0, i + 1))} aria-current={i === path.length - 1 ? 'step' : undefined}>{i % 2 === 0 ? moveNumber(i + 1) : ''}{toItalian(san)}</a>
            {/each}
          {/if}
        </nav>
      </div>

      <div class="detach" aria-live="polite">
        {#if here}
          <p class="said"><b>Ti stacchi qui.</b> {detachmentSentence(here, toItalian(here.san))}</p>
        {:else if first && !atFirst}
          <a class="b" href={hrefOf(first.path)}><Icon name="git-fork" />Ti stacchi qui</a>
          <p class="soft">Alla mossa {Math.floor(first.path.length / 2) + 1}: la prima che giochi spesso e i maestri quasi mai.</p>
        {:else if search.state === 'looking'}
          <p class="soft">Cerco la prima mossa che giochi spesso e i maestri quasi mai…</p>
        {:else if search.state === 'none'}
          <p class="soft">Nelle prime {SEARCH_PLIES / 2} mosse della linea che giochi di più non c’è una mossa che i maestri giocano quasi mai.</p>
        {/if}
      </div>

      {#if behindOpen}
        <div class="behind" aria-live="polite">
          <p class="head">
            <b>Le tue partite con <span class="narrow">{moveNumber(path.length + 1)}{toItalian(behindOpen.san)}</span></b>
            <button type="button" class="quiet" onclick={() => (opened = null)}><Icon name="x" />Chiudi</button>
          </p>
          {#if behind === 'asking'}
            <p class="soft">Chiedo a Lichess…</p>
          {:else if behind === 'rate'}
            <p class="soft">Troppe richieste: Lichess chiede una pausa di un minuto.</p>
          {:else if behind === 'failed'}
            <p class="soft">Lichess non ha risposto.</p>
          {:else if behind.length === 0}
            <p class="soft">Lichess non ne elenca.</p>
          {:else}
            <ul>
              {#each behind as game (game.id)}
                <li>
                  <a href={hrefFor('rivedi', game.id, path.length + 1)}>
                    <b>{other(game).name}</b>
                    <span class="soft">{outcome(game)}{when(game.month) ? ` · ${when(game.month)}` : ''}</span>
                  </a>
                </li>
              {/each}
            </ul>
            <p class="soft small">Le più recenti, come le elenca Lichess.</p>
          {/if}
        </div>
      {:else}
        <div class="book" aria-live="polite">
          {#if !studiesAllowed()}
            <Permission>Il repertorio vive nei tuoi Studi su Lichess: serve il permesso di leggerli e scriverli.</Permission>
          {:else if book.state === 'loading'}
            <p class="soft">Leggo il repertorio…</p>
          {:else if book.question}
            <p class="said"><b>Lo Studio è cambiato su Lichess.</b></p>
            {#if book.question.change.added.length > 0}
              <p class="soft">Là c’è in più:</p>
              <ul class="lines narrow">
                {#each book.question.change.added.slice(0, 4) as line (line.id)}<li>{movesText(line.sans)}</li>{/each}
              </ul>
            {/if}
            {#if book.question.change.gone.length > 0}
              <p class="soft">Là non c’è più:</p>
              <ul class="lines narrow">
                {#each book.question.change.gone.slice(0, 4) as line (line.id)}<li>{movesText(line.sans)}</li>{/each}
              </ul>
            {/if}
            <p class="soft">Lo Studio è la verità: prendo quello che c’è su Lichess e aggiungo la tua linea. Non cancello niente.</p>
            <div class="acts">
              <button type="button" class="b primary" onclick={() => void answer(color, true)}>Prendi da Lichess e aggiungi</button>
              <button type="button" class="b" onclick={() => void answer(color, false)}>Lascia stare</button>
            </div>
          {:else if book.state === 'none'}
            <p class="soft">Il repertorio del {COLOR_NAME[color]} vive in uno Studio privato su Lichess. Lo creo solo se lo dici tu.</p>
            <div class="acts">
              <button type="button" class="b" disabled={book.busy} onclick={() => void createStudy(color)}><Icon name="plus" />{book.doing === 'creating' ? 'Creo lo Studio…' : `Crea lo Studio del ${COLOR_NAME[color]}`}</button>
            </div>
          {:else}
            <div class="acts">
              {#if inBook}
                <p class="in"><Icon name="bookmark-simple-fill" />Questa linea è nel repertorio.</p>
              {:else}
                <button type="button" class="b" disabled={book.busy || path.length === 0} onclick={add}><Icon name="bookmark-simple" />{book.doing === 'writing' ? 'Scrivo su Lichess…' : 'Aggiungi al repertorio'}</button>
              {/if}
              {#if lines.length > 0}
                <a class="b primary" href={hrefFor('aperture', 'repertorio', color === 'white' ? 'bianco' : 'nero')}>Allena il repertorio</a>
              {/if}
            </div>
            <p class="soft">
              {lines.length === 0 ? `Il repertorio del ${COLOR_NAME[color]} è vuoto: gioca una linea e aggiungila.` : lines.length === 1 ? `1 linea nel repertorio del ${COLOR_NAME[color]}.` : `${lines.length} linee nel repertorio del ${COLOR_NAME[color]}.`}
              {#if studyUrl(color)}<a class="out" href={studyUrl(color)} target="_blank" rel="noopener noreferrer">Apri lo Studio su Lichess</a>{/if}
            </p>
            {#if book.pending.length > 0}
              <p class="soft">
                {book.pending.length === 1 ? '1 linea aspetta di essere scritta su Lichess.' : `${book.pending.length} linee aspettano di essere scritte su Lichess.`}
                <Retry inline name="lines" busy={book.busy} onclick={() => void flushPending(color)} />
              </p>
            {/if}
          {/if}
          <!-- What is being asked to Lichess is said while it is asked: a dimmed button alone says nothing. -->
          {#if book.doing === 'reading'}
            <p class="soft doing">Leggo lo Studio su Lichess…</p>
          {:else if book.doing === 'creating'}
            <p class="soft doing">Creo lo Studio su Lichess…</p>
          {:else if book.doing === 'writing'}
            <p class="soft doing">Scrivo sullo Studio, su Lichess…</p>
          {/if}
          {#if book.said}<p class="said">{book.said}</p>{/if}
          {#if book.problem === 'gone'}
            <p class="said">Lo Studio non c’è più su Lichess. Le linee restano qui.</p>
            <div class="acts">
              <button type="button" class="b" disabled={book.busy} onclick={() => void recreateStudy(color)}><Icon name="plus" />Crea di nuovo lo Studio</button>
            </div>
          {:else if book.problem === 'closed'}
            <p class="soft">Il repertorio torna disponibile a fine partita.</p>
          {:else if book.why && !book.said}
            <!-- Why it did not happen and what to do: in every state, also before the Study exists. -->
            <p class="said why">{book.why}{book.state === 'ready' && lines.length > 0 ? ' Intanto uso la copia che ho qui.' : ''}</p>
          {/if}
        </div>
      {/if}
    </div>

    <div class="table" role="table" aria-label="Le mosse da questa posizione">
      <div class="head" role="row">
        <span role="columnheader" class="sr-only">Mossa</span>
        {#each SOURCES as source (source)}
          <div class="col" role="columnheader" data-source={source}>
            <b>{COLUMN_NAME[source]}</b>
            <span class="soft">{under(source, ways[source])}</span>
          </div>
        {/each}
      </div>
      <div class="rows" role="rowgroup">
        {#each table as { row, cells } (row.uci)}
          <div class={['row', { off: here?.uci === row.uci }]} role="row" data-uci={row.uci}>
            <a class="move narrow" role="rowheader" href={hrefOf([...path, row.uci])}>
              <b>{toItalian(row.san)}</b>
              {#if bookMoves.includes(row.uci)}<span class="mark"><Icon name="bookmark-simple-fill" /><span class="sr-only">nel repertorio</span></span>{/if}
              {#if here?.uci === row.uci}<span class="tag">ti stacchi</span>{/if}
            </a>
            {#each cells as cell (cell.source)}
              <div class="cell" role="cell" data-source={cell.source}>
                {#if cell.stat}
                  <div class="top">
                    <b class="wide">{shareText(cell.n, cell.whole)}</b>
                    <span class="share" aria-hidden="true"><i style:transform={`scaleX(${cell.whole > 0 ? cell.n / cell.whole : 0})`}></i></span>
                  </div>
                  <div class="how" title={endsText(cell.stat)}>
                    <span class="ends" role="img" aria-label={endsText(cell.stat)}>
                      <i class="w" style:flex-grow={cell.stat.white}></i><i class="d" style:flex-grow={cell.stat.draws}></i><i class="l" style:flex-grow={cell.stat.black}></i>
                    </span>
                    {#if cell.source === 'mine'}
                      <button type="button" class="count" aria-expanded={behindOpen?.uci === row.uci} onclick={() => openGames(row)}>{gamesText(cell.n)}</button>
                    {:else}
                      <span class="soft count">{showsPercent(cell.n) ? endsShort(cell.stat) : gamesText(cell.n)}</span>
                    {/if}
                  </div>
                {:else if cell.answered}
                  <span class="soft none" aria-label="nessuna partita">–</span>
                {/if}
              </div>
            {/each}
          </div>
        {/each}
        {#if rows.length === 0 && SOURCES.every((source) => ways[source].state === 'empty')}
          <p class="soft nothing">Da qui Lichess non ha partite: né tue, né del tuo livello, né dei maestri.</p>
        {/if}
      </div>
      <p class="soft legend">
        <span class="ends" aria-hidden="true"><i class="w"></i><i class="d"></i><i class="l"></i></span>
        Come finisce: vince il Bianco · patta · vince il Nero. Io e il mio livello{groups.length > 0 ? ` (${spanOf(groups)})` : ''}: Rapid e Classical.{inDemo() ? ' Nella demo i numeri del mio livello sono d’esempio.' : ''}
        {#if failed}<Retry inline onclick={again} />{/if}
      </p>
    </div>
  </div>
</section>

<style>
  .cols {
    display: flex;
    flex: 1 1 auto;
    gap: clamp(1.2rem, 4cqw, 4rem);
    min-width: 0;
    min-height: 0;
  }

  /* ----- beside the board: where I am, and what I can do ----- */
  .near {
    display: flex;
    flex: 0 1 25rem;
    flex-direction: column;
    gap: var(--s5);
    min-width: min(100%, 17rem);
    padding-top: var(--s2);
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
  }
  .name {
    display: -webkit-box;
    overflow: hidden;
    font-size: clamp(1.7rem, 9cqw, 3.1rem);
    font-weight: 730;
    font-stretch: 108%;
    line-height: 1.04;
    text-wrap: balance;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }
  .path {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.55rem;
    font-size: 1.15rem;
    line-height: 1.5;
  }
  .path a {
    color: var(--soft);
    text-decoration: none;
  }
  .path a:hover {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .path a[aria-current] {
    color: var(--ink);
    font-weight: 700;
  }
  .path span {
    font-stretch: 100%;
    font-size: 1rem;
  }
  .detach,
  .book,
  .behind {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s2);
    max-width: 36ch;
    text-wrap: pretty;
  }
  .detach {
    min-height: 5.2rem;
  }
  .said {
    font-size: 1.08rem;
    line-height: 1.35;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2);
  }
  .in {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: var(--hit);
    font-weight: 560;
  }
  .in :global(.icon),
  .mark :global(.icon) {
    width: 1.1rem;
    height: 1.1rem;
    color: var(--board-light);
  }
  .out {
    margin-left: 0.3em;
    color: var(--ink);
    text-underline-offset: 0.2em;
  }
  .lines {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 1.05rem;
  }
  .behind {
    width: 100%;
  }
  .behind .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--s3);
    width: 100%;
    font-size: 1.08rem;
  }
  .behind ul {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .behind li a {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s3);
    min-height: var(--hit);
    padding: 0.5rem 0;
    border-top: 1px solid var(--line);
    text-decoration: none;
  }
  .behind li a:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .small {
    font-size: max(13px, 0.85rem);
  }

  /* ----- the three columns ----- */
  .table {
    --move: clamp(4.2rem, 9cqw, 6.5rem);
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .head,
  .row {
    display: grid;
    grid-template-columns: var(--move) repeat(3, minmax(0, 1fr));
    gap: 0 clamp(0.8rem, 2.4cqw, 2.4rem);
  }
  .head {
    align-items: start;
    min-height: 4.4rem;
    padding: var(--s2) 0 var(--s3);
  }
  .head .col:first-of-type {
    grid-column: 2;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
  }
  .col b {
    font-size: clamp(1.2rem, 2.6cqw, 1.75rem);
    font-weight: 700;
    font-stretch: 108%;
    line-height: 1.1;
  }
  .col span {
    font-size: max(13px, 0.9rem);
    line-height: 1.25;
  }
  .rows {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
  }
  .row {
    align-items: center;
    min-height: 4.1rem;
    padding: 0.5rem 0;
    border-top: 1px solid var(--line);
  }
  .row.off {
    border-top-color: var(--board-light);
    box-shadow: inset 0 -1px 0 var(--board-light);
  }
  .move {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.1rem 0.4rem;
    min-height: var(--hit);
    text-decoration: none;
  }
  .move b {
    font-size: clamp(1.35rem, 3cqw, 1.9rem);
    font-weight: 700;
  }
  .move:hover b {
    text-decoration: underline;
    text-underline-offset: 0.18em;
  }
  .tag {
    flex-basis: 100%;
    font-size: max(13px, 0.8rem);
    font-stretch: 100%;
    font-weight: 600;
    line-height: 1;
  }
  .cell {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
    padding-right: 2px;
  }
  .how {
    flex-wrap: wrap;
    row-gap: 0.15rem;
  }
  .top,
  .how {
    display: flex;
    align-items: center;
    gap: 0.7rem;
  }
  .top b {
    flex: none;
    min-width: 3.1em;
    font-size: clamp(1.05rem, 2.1cqw, 1.5rem);
    font-weight: 680;
    line-height: 1;
  }
  .share {
    flex: 1 1 auto;
    max-width: 9rem;
    height: 0.5rem;
    overflow: hidden;
    border-radius: 0.25rem;
    background: var(--fill);
  }
  .share i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--board-light);
    transform-origin: 0 50%;
  }
  .ends {
    display: flex;
    flex: 1 1 2rem;
    max-width: 7.5rem;
    min-width: 1.5rem;
    height: 0.5rem;
    overflow: hidden;
    border-radius: 0.25rem;
    box-shadow: 0 0 0 1px var(--line);
  }
  .ends i {
    flex: 0 0 0;
    min-width: 0;
  }
  .ends .w {
    background: #f5f5ec;
  }
  .ends .d {
    background: #8b8e85;
  }
  .ends .l {
    background: #1c1d1b;
  }
  .count {
    font-size: max(13px, 0.86rem);
    line-height: 1.2;
    white-space: nowrap;
  }
  button.count {
    min-height: 1.6rem;
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--soft);
    text-underline-offset: 0.2em;
  }
  button.count[aria-expanded='true'] {
    font-weight: 700;
  }
  .none {
    font-size: 1.1rem;
  }
  .nothing {
    max-width: 40ch;
    padding: var(--s5) 0;
    font-size: 1.1rem;
    text-wrap: pretty;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 0.7rem;
    padding-top: var(--s3);
    border-top: 1px solid var(--line);
    font-size: max(13px, 0.86rem);
  }
  .legend .ends {
    flex: none;
    width: 3.6rem;
  }
  .legend .ends i {
    flex: 1 1 0;
  }

  /* A narrow zone: what I can do first, the table below it. */
  @container (max-width: 52rem) {
    .cols {
      flex-direction: column;
      overflow-y: auto;
    }
    .near {
      flex: none;
      gap: var(--s4);
    }
    .detach {
      min-height: 0;
    }
    .table {
      flex: none;
    }
    .col b {
      font-size: 1rem;
      font-stretch: 100%;
    }
    .rows {
      flex: none;
      overflow: visible;
    }
    .name {
      font-size: clamp(1.5rem, 7cqw, 2.4rem);
    }
  }
</style>
