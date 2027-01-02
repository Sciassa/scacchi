<script lang="ts">
  /*
   * «Esplora»: the catalogue to look at. Boards, not rows of numbers: the
   * 149 families of Lichess, the most played first, each at the end of its
   * line and seen from the side that chooses it. A name, a code or moves
   * narrow them; so does the first move, «Solo per iniziare», and any move
   * made on the large board. What I keep (stars, how far I am, my groups)
   * is under «Le mie», and none of it shows on entering.
   *
   * Only the boards in view are drawn (`Small.svelte`).
   */
  import { more } from '../../ui/more';
  import type { NormalMove } from 'chessops/types';
  import { tick, untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { find, keysOfLine, linesText, movesText, rowText, type Family, type First, type Hit } from '../../openings/catalogue';
  import { courseOf, courseRest, isStarter, sideOf } from '../../openings/course';
  import { courses } from '../../openings/courses.svelte';
  import { browsing, library, openCatalogue } from '../../openings/library.svelte';
  import { lineOf } from '../../openings/lines';
  import { setOf } from '../../openings/plain';
  import { cardRest, positionAt, uciOf } from '../../openings/route';
  import { addGroup, GROUP_NAME_MAX, GROUPS_MAX, nameProblem, removeGroup, renameGroup, STATUS_NAME, STATUSES, withStatus } from '../../openings/shelf';
  import { change, shelves } from '../../openings/shelf.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { isTyping, navKey } from '../../ui/keys';
  import { showLight } from '../../ui/light.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Small from './Small.svelte';

  /** What the address asks to start from: the answers for one of my places, or what I keep. */
  let { only }: { only: string } = $props();
  $effect(() => {
    const asked = only;
    untrack(() => {
      if (asked === '') return;
      browsing.query = '';
      browsing.moves = [];
      browsing.beginners = false;
      browsing.first = asked === 'e4' || asked === 'd4' ? asked : null;
      browsing.mine = asked === 'mie';
      browsing.place = asked === 'bianco' ? 'white' : asked === 'e4' || asked === 'd4' ? asked : '';
    });
  });

  const book = $derived(courses.book);
  const ideas = $derived(courses.ideas);

  /* ---------- the large board: moves made by hand narrow the list; an opening I pass over is shown ---------- */
  let peek = $state.raw<string | null>(null);
  const boardKey = $derived(browsing.moves.join(' '));
  let shown: string | null = null;
  $effect(() => {
    const board = stage.board;
    const key = boardKey;
    const now = peek;
    if (!board) return;
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
      if (now) {
        const { fen, last } = positionAt(now.split('-'));
        board.setOrientation('white');
        board.setPosition(fen, last);
        shown = null;
      } else {
        const to = key === '' ? [] : key.split(' ');
        const { fen, last } = positionAt(to);
        board.setOrientation('white');
        if (shown !== key) board.setPosition(fen, last);
        shown = key;
      }
      showLight({ type: 'ambient' });
    });
  });
  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const { pos } = positionAt(browsing.moves);
    if (!board || peek || !pos.isLegal(move)) return;
    const next = [...browsing.moves, uciOf(pos, move)];
    shown = next.join(' ');
    void board.play(move, 'good', { ...meta, brief: true });
    browsing.moves = next;
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => (peek ? null : 'both'), onMove });
  });
  const takeBack = (): void => void (browsing.moves = browsing.moves.slice(0, -1));
  const clearBoard = (): void => void (browsing.moves = []);

  /* ---------- finding ---------- */
  let field = $state<HTMLInputElement | undefined>();
  const position = $derived(browsing.moves.length > 0 ? (keysOfLine(browsing.moves).at(-1) ?? null) : null);
  const handSans = $derived(lineOf(browsing.moves)?.sans ?? []);
  const typed = $derived(browsing.query.trim() !== '');
  /** The first move narrows the list while nothing more precise does: a search, a position, what I keep. */
  const first = $derived(typed || position !== null || browsing.mine ? null : browsing.first);

  const group = $derived(browsing.tab.startsWith('g:') ? (shelves.now.groups.find((entry) => `g:${entry.id}` === browsing.tab) ?? null) : null);
  // A group that is no longer there (deleted, or another account's): back to what I have begun.
  $effect(() => {
    if (browsing.tab.startsWith('g:') && shelves.ready && !group) browsing.tab = 'started';
  });
  /** What I have begun: an opening in one of my places, or with a step done. */
  const started = $derived(setOf([...Object.values(shelves.now.slots), ...Object.keys(shelves.now.paths)].filter((name): name is string => typeof name === 'string')));
  /** The families «Le mie» holds now; null when it is off. */
  const among = $derived.by((): ReadonlySet<string> | null => {
    if (!browsing.mine) return null;
    const now = shelves.now;
    if (browsing.tab === 'started') return started;
    if (browsing.tab === 'stars') return setOf(now.stars);
    if (group) return setOf(group.members);
    const status = STATUSES.find((entry) => entry === browsing.tab);
    return setOf(status ? withStatus(now, status) : []);
  });

  const side = (family: Family) => sideOf(family, ideas);
  const hits = $derived.by((): Hit[] => {
    if (!book) return [];
    let found = find(book, { query: browsing.query, first, position, among });
    if (browsing.beginners) found = found.filter((hit) => isStarter(hit.family.name));
    if (browsing.place === 'white') found = found.filter((hit) => side(hit.family) === 'white');
    else if (browsing.place !== '') found = found.filter((hit) => side(hit.family) === 'black');
    return found;
  });
  const foundLines = $derived(hits.reduce((sum, hit) => sum + hit.lines.length, 0));
  const narrowed = $derived(typed || position !== null || browsing.beginners || browsing.mine || browsing.place !== '');

  function reset(): void {
    browsing.query = '';
    browsing.beginners = false;
    browsing.mine = false;
    browsing.place = '';
    clearBoard();
    field?.focus();
  }

  const FIRSTS: readonly { id: First; name: string }[] = [
    { id: 'e4', name: '1. e4' },
    { id: 'd4', name: '1. d4' },
    { id: 'c4', name: '1. c4' },
    { id: 'Nf3', name: '1. Cf3' },
    { id: 'other', name: 'Altro' },
  ];
  const PLACE_NAME = { white: 'Solo col Bianco', e4: 'Solo le risposte del Nero', d4: 'Solo le risposte del Nero' } as const;
  function chooseFirst(id: First): void {
    browsing.first = browsing.first === id && first !== null ? null : id;
    // A first move chosen by hand is a new look at the catalogue: what was narrowing it more lets go.
    browsing.query = '';
    browsing.mine = false;
    if (browsing.place !== 'white') browsing.place = '';
    clearBoard();
  }

  /* ---------- what a tile shows ---------- */
  const tiles = $derived(
    hits.map((hit) => {
      const family = hit.family;
      const course = book && !hit.narrowed ? courseOf(book, ideas, family.name) : null;
      // A search that found some lines leads to the first of them; otherwise the opening is learned from its start.
      const line = hit.narrowed ? hit.lines[0]! : null;
      const word = ideas?.families[family.name]?.word ?? '';
      const tags = line ? rowText(hit) : [word, isStarter(family.name) ? 'per iniziare' : ''].filter(Boolean).join(', ');
      return {
        name: family.name,
        italian: family.italian,
        english: family.italian === family.name ? '' : family.name,
        ucis: (line?.ucis ?? course?.ucis ?? family.root.ucis).join('-'),
        href: line || !course ? hrefFor('aperture', ...cardRest((line ?? family.root).ucis)) : hrefFor('aperture', ...courseRest(course)),
        tags,
        starred: shelves.now.stars.includes(family.name),
        mine: started.has(family.name),
      };
    }),
  );
  /** Where a new opening of mine would go, said once above the list when it is narrowed to a place. */
  const placeHint = $derived(browsing.place === '' ? '' : browsing.place === 'white' ? 'Le aperture che scegli tu, col Bianco.' : first === 'e4' || first === 'd4' ? `Le risposte del Nero a 1. ${first}.` : 'Le risposte del Nero.');

  /* ---------- «Le mie», and my groups ---------- */
  const counts = $derived.by(() => {
    const now = shelves.now;
    return { started: started.size, stars: now.stars.length, todo: withStatus(now, 'todo').length, doing: withStatus(now, 'doing').length, known: withStatus(now, 'known').length };
  });
  const TABS = $derived([
    { id: 'started', name: 'Iniziate', n: counts.started },
    { id: 'stars', name: 'Preferite', n: counts.stars },
    ...STATUSES.map((status) => ({ id: status as string, name: STATUS_NAME[status], n: counts[status] })),
    ...shelves.now.groups.map((entry) => ({ id: `g:${entry.id}`, name: entry.name, n: entry.members.length })),
  ]);
  /** Naming a group: a new one, or the one being renamed. */
  let naming = $state<'new' | 'rename' | null>(null);
  let named = $state('');
  let nameField = $state<HTMLInputElement | undefined>();
  const problem = $derived(naming && named.trim() !== '' ? nameProblem(shelves.now, named, naming === 'rename' ? (group?.id ?? null) : null) : null);
  async function startNaming(what: 'new' | 'rename'): Promise<void> {
    naming = what;
    named = what === 'rename' ? (group?.name ?? '') : '';
    removing = false;
    await tick();
    nameField?.focus();
    nameField?.select();
  }
  function confirmName(): void {
    if (!naming || named.trim() === '' || problem) return;
    if (naming === 'new') {
      const newId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      change((shelf) => addGroup(shelf, named, newId));
      if (shelves.now.groups.some((entry) => entry.id === newId)) browsing.tab = `g:${newId}`;
    } else if (group) {
      const target = group.id;
      change((shelf) => renameGroup(shelf, target, named));
    }
    naming = null;
  }
  // Deleting takes two presses: the first one only asks.
  let removing = $state(false);
  function remove(): void {
    if (!group) return;
    if (!removing) {
      removing = true;
      return;
    }
    const target = group.id;
    change((shelf) => removeGroup(shelf, target));
    removing = false;
    browsing.tab = 'started';
  }
  function chooseTab(tab: string): void {
    browsing.tab = tab;
    naming = null;
    removing = false;
  }
  const onNameKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter') confirmName();
    else if (e.key === 'Escape') naming = null;
  };

  // A new search starts from the top.
  let grid = $state<HTMLElement | undefined>();
  $effect(() => {
    void [browsing.query, first, browsing.beginners, browsing.mine, browsing.tab, browsing.place, position];
    untrack(() => {
      if (grid) grid.scrollTop = 0;
    });
  });

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (isTyping(e.target)) {
      if (e.key === 'Escape' && e.target === field && browsing.query !== '') {
        e.preventDefault();
        browsing.query = '';
      }
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      field?.focus();
      field?.select();
      return;
    }
    // Moves made by hand can only be taken back: one, or all of them.
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('.grid')) return;
    const key = navKey(e);
    if (!key || key.second || browsing.moves.length === 0) return;
    if (key.step === 'back') {
      e.preventDefault();
      takeBack();
    } else if (key.step === 'start') {
      e.preventDefault();
      clearBoard();
    }
  }
</script>

<svelte:window {onkeydown} />

<section class="zone right explore" aria-label="Esplora le aperture" data-catalogue={book ? 'ready' : library.failed ? 'failed' : 'loading'} data-tiles={hits.length} data-board={browsing.moves.join('-')} in:zoneIn out:zoneOut>
  <div class="head">
    <a class="quiet back" href={hrefFor('aperture')}><Icon name="caret-left" />Le tue aperture</a>
    <p class="soft said" aria-live="polite">
      {#if position !== null}
        <span>Dalla posizione sulla scacchiera: <b class="narrow">{movesText(handSans)}</b></span>
        <button type="button" class="quiet" onclick={takeBack}><Icon name="arrow-u-up-left" />Togli l’ultima</button>
        <button type="button" class="quiet" onclick={clearBoard}><Icon name="x" />Azzera la scacchiera</button>
      {:else if !book}
        {#if library.failed}
          Non riesco a caricare il catalogo: la rete non risponde. <Retry inline name="catalogue" onclick={() => void openCatalogue().catch(() => {})} />
        {:else}
          Apro il catalogo…
        {/if}
      {:else if hits.length === 0}
        Nessuna apertura.
      {:else if typed}
        {hits.length === 1 ? '1 apertura' : `${hits.length} aperture`}, {linesText(foundLines)}.
      {:else}
        {hits.length === 1 ? '1 apertura' : `${hits.length} aperture`}, le più giocate dai maestri per prime. {placeHint} Muovi un pezzo sulla scacchiera per vedere solo quelle che&nbsp;passano&nbsp;di&nbsp;lì.
      {/if}
    </p>
  </div>

  <div class="top">
    <h2 class="big">Esplora</h2>
    <div class="search">
      <Icon name="magnifying-glass" />
      <input type="search" bind:this={field} bind:value={browsing.query} placeholder="Cerca un nome, per esempio Siciliana" aria-label="Cerca un’apertura: un nome, un codice ECO o le mosse" autocomplete="off" spellcheck="false" />
      {#if narrowed}<button type="button" class="quiet" onclick={reset}>Azzera</button>{/if}
    </div>
  </div>

  <div class="filters">
    <div class="firsts" role="group" aria-label="La partita comincia con">
      <span class="label" aria-hidden="true">La partita comincia con</span>
      {#each FIRSTS as option (option.id)}
        <button type="button" class="narrow" aria-pressed={first === option.id} onclick={() => chooseFirst(option.id)}>{option.name}</button>
      {/each}
    </div>
    <div class="toggles" role="group" aria-label="Quali aperture">
      {#if browsing.place !== ''}
        <button type="button" class="chip" aria-pressed="true" onclick={() => (browsing.place = '')} data-place={browsing.place}>{PLACE_NAME[browsing.place]}<Icon name="x" /></button>
      {/if}
      <button type="button" class="chip" aria-pressed={browsing.beginners} onclick={() => (browsing.beginners = !browsing.beginners)} data-beginners>Solo per iniziare</button>
      <button type="button" class="chip" aria-pressed={browsing.mine} onclick={() => (browsing.mine = !browsing.mine)} data-mine>Le mie</button>
    </div>
  </div>

  {#if browsing.mine}
    <div class="tabs" role="group" aria-label="Le mie">
      {#each TABS as tab (tab.id)}
        <button type="button" class="tab" aria-pressed={browsing.tab === tab.id} title={tab.name.length > 18 ? tab.name : undefined} onclick={() => chooseTab(tab.id)}><span class="tabname">{tab.name}</span><small>{tab.n}</small></button>
      {/each}
      {#if naming === 'new'}
        <input class="naming" bind:this={nameField} bind:value={named} maxlength={GROUP_NAME_MAX} aria-label="Nome del gruppo" placeholder="Nome, poi Invio" onkeydown={onNameKey} onblur={() => (named.trim() === '' ? (naming = null) : undefined)} />
      {:else if shelves.now.groups.length < GROUPS_MAX}
        <button type="button" class="tab add" onclick={() => void startNaming('new')}><Icon name="plus" />Gruppo</button>
      {/if}
    </div>
    {#if naming && problem}<p class="soft problem" role="status">{problem}</p>{/if}
    {#if group}
      <div class="grp">
        {#if naming === 'rename'}
          <input class="naming" bind:this={nameField} bind:value={named} maxlength={GROUP_NAME_MAX} aria-label="Nuovo nome del gruppo" onkeydown={onNameKey} />
          <button type="button" class="quiet" disabled={named.trim() === '' || problem !== null} onclick={confirmName}><Icon name="check" />Salva</button>
          <button type="button" class="quiet" onclick={() => (naming = null)}>Annulla</button>
        {:else if removing}
          <span>Elimino «{group.name}»? Le aperture restano nel catalogo.</span>
          <button type="button" class="quiet danger" onclick={remove}><Icon name="trash" />Elimina davvero</button>
          <button type="button" class="quiet" onclick={() => (removing = false)}>Annulla</button>
        {:else}
          <button type="button" class="quiet" onclick={() => void startNaming('rename')}>Rinomina il gruppo</button>
          <button type="button" class="quiet" onclick={remove}><Icon name="trash" />Elimina il gruppo</button>
        {/if}
      </div>
    {/if}
  {/if}

  {#if book && hits.length === 0}
    <div class="none">
      {#if browsing.mine && !typed && position === null}
        {#if browsing.tab === 'started'}
          <p>Non ne hai ancora iniziata nessuna. Scegline una e fai il primo passo: la ritrovi qui.</p>
        {:else if browsing.tab === 'stars'}
          <p>Nessuna preferita: la stella sulla scheda di un’apertura la mette qui.</p>
        {:else if group}
          <p>«{group.name}» è vuoto. Apri la scheda di un’apertura e mettila in questo gruppo.</p>
        {:else}
          <p>Nessuna apertura qui: dalla scheda di un’apertura scegli «{STATUS_NAME[STATUSES.find((entry) => entry === browsing.tab) ?? 'todo']}».</p>
        {/if}
      {:else}
        <p>{position !== null ? 'Nessuna apertura con un nome passa da questa posizione.' : typed ? `Nessuna apertura per «${browsing.query.trim()}».` : 'Nessuna apertura con questi filtri.'}</p>
      {/if}
      <!-- Said by what it does: beside the field there is already an «Azzera». -->
      <button type="button" class="b" onclick={reset}>{browsing.mine && !typed && position === null ? 'Vedi tutte le aperture' : 'Togli i filtri'}</button>
    </div>
  {:else if book}
    <nav class="grid" aria-label="Aperture" bind:this={grid} {@attach more}>
      {#each tiles as tile (tile.name)}
        <a class="tile" href={tile.href} data-family={tile.name} onpointerenter={() => (peek = tile.ucis)} onpointerleave={() => (peek = null)} onfocus={() => (peek = tile.ucis)} onblur={() => (peek = null)}>
          <Small line={tile.ucis} side="white" />
          <b class="nm" title={tile.english || undefined}>{tile.italian}{#if tile.starred}<Icon name="star" active />{/if}</b>
          {#if tile.tags}<span class="soft tags" title={tile.tags}>{tile.tags}</span>{/if}
        </a>
      {/each}
    </nav>
  {/if}
</section>

<style>
  .explore {
    gap: var(--s3);
  }
  /* The way back and, beside it, what the list is showing: one row, so that two rows of boards fit below. */
  .head {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--s5);
  }
  .back {
    flex: none;
    min-height: 2rem;
  }
  .top {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--s5);
  }
  .big {
    /* The title keeps its width: in a tight row it is the search that gives way. */
    flex: none;
    font-size: clamp(1.7rem, 1.5vw, 2.2rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
  }
  .search {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--s3);
    min-width: 0;
    min-height: 3.5rem;
    padding: 0 1.2rem;
    border-radius: var(--r-control);
    background: var(--fill);
  }
  .search :global(.icon) {
    flex: none;
    color: var(--soft);
  }
  .search input {
    flex: 1 1 auto;
    min-width: 0;
    height: 3.5rem;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: 1.1rem;
  }
  .search input::placeholder {
    color: var(--soft);
  }
  .search input:focus {
    outline: none;
  }
  .search:focus-within {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
  .filters {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s3) var(--s5);
  }
  .firsts,
  .toggles,
  .tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2);
  }
  .label {
    margin-right: var(--s3);
    font-weight: 620;
  }
  .firsts button,
  .chip,
  .tab {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: var(--hit);
    padding: 0 1.1rem;
    border-radius: var(--r-control);
    background: var(--fill);
    color: var(--soft);
    font-weight: 600;
  }
  .firsts button:hover,
  .chip:hover,
  .tab:hover {
    color: var(--ink);
  }
  .firsts button[aria-pressed='true'],
  .chip[aria-pressed='true'],
  .tab[aria-pressed='true'] {
    background: var(--board-light);
    color: var(--on-light);
  }
  .chip :global(.icon) {
    width: 1rem;
    height: 1rem;
  }
  .tabname {
    overflow: hidden;
    max-width: 18ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tab small {
    font-size: max(13px, 0.85rem);
    opacity: 0.8;
  }
  .naming {
    min-height: var(--hit);
    width: 14rem;
    padding: 0 0.9rem;
    border: 0;
    border-radius: var(--r-control);
    background: var(--fill);
    color: var(--ink);
    font: inherit;
  }
  .grp {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s4);
  }
  .danger {
    color: var(--k-blunder);
  }
  .problem {
    font-size: max(13px, 0.95rem);
  }
  .said {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--s4);
    min-width: 0;
    min-height: var(--hit);
    font-size: max(13px, 0.98rem);
    text-wrap: balance;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .said b {
    color: var(--ink);
  }
  .none {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s4);
    max-width: 46ch;
    font-size: 1.15rem;
    line-height: 1.45;
    text-wrap: pretty;
  }
  .grid {
    display: grid;
    flex: 1 1 auto;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 14.5rem), 1fr));
    align-content: start;
    gap: var(--s5) clamp(1rem, 2.2cqw, 1.9rem);
    min-height: 0;
    padding: 2px 2px var(--s5);
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
    border-radius: var(--r-board);
    text-decoration: none;
  }
  .tile :global(.small) {
    margin-bottom: var(--s2);
  }
  .nm {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    font-size: 1.15rem;
    font-weight: 660;
    line-height: 1.2;
    text-wrap: balance;
  }
  .nm :global(.icon) {
    flex: none;
    width: 0.95rem;
    height: 0.95rem;
    align-self: center;
  }
  .tile:hover .nm {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .tags {
    overflow: hidden;
    font-size: max(13px, 0.9rem);
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /*
   * A laptop: the zone is narrow and low. More boards, smaller, and what
   * stands over them on fewer lines: the two rows of filters become one, and
   * the name of the first is not written: its choices say it by themselves,
   * and who does not see hears it from the group.
   */
  @container (max-width: 48rem) {
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.6rem), 1fr));
      gap: var(--s4) var(--s3);
    }
    .label {
      display: none;
    }
    .filters {
      gap: var(--s2) var(--s3);
    }
    .firsts,
    .toggles {
      gap: 0.35rem;
    }
    .firsts button,
    .chip {
      padding: 0 0.8rem;
    }
    .search,
    .search input {
      min-height: 3rem;
      height: 3rem;
    }
    .nm {
      font-size: 1rem;
    }
  }
  /* A phone, or beside another window: the title over the search. */
  @container (max-width: 30rem) {
    .top {
      flex-direction: column;
      align-items: stretch;
      gap: var(--s2);
    }
  }
</style>
