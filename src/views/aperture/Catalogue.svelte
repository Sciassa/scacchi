<script lang="ts">
  /*
   * The catalogue of the openings: the 3,865 named lines of Lichess in their
   * 149 families, to search, filter, keep and study. The board on the left
   * shows the line of the open card, or the moves made on it by hand, which
   * narrow the list to what passes through that position.
   *
   * Nothing here is an opinion of ours: how much an opening is played is a
   * count of games from the explorer of Lichess, "Per te" are counts of my
   * own games, and the ideas on a card are fixed texts with their sources.
   */
  import type { NormalMove } from 'chessops/types';
  import { tick, untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { inDemo } from '../../lichess/who.svelte';
  import { deepest, find, keysOfLine, linesText, movesText, openingById, rowText, type Family, type First, type Hit, type Side } from '../../openings/catalogue';
  import { barShare, shortCount } from '../../openings/explorer';
  import { askLevel, askNear, browsing, countMine, familyBy, library, openCatalogue, picks, sideFor, type Popularity } from '../../openings/library.svelte';
  import { lineOf, type Color } from '../../openings/lines';
  import { cardRest, positionAt, uciOf } from '../../openings/route';
  import { addGroup, GROUP_NAME_MAX, GROUPS_MAX, nameProblem, removeGroup, renameGroup, STATUS_NAME, STATUSES, toggleStar, withStatus } from '../../openings/shelf';
  import { bringRepertoire, change, linesDue, openShelf, shelves } from '../../openings/shelf.svelte';
  import { isTyping, navKey } from '../../ui/keys';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { notify } from '../../ui/notice.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { remember } from '../../ui/router.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Card from './Card.svelte';

  let { id }: { id: string } = $props();

  /* ---------- what is needed: the catalogue, my shelf, my games ---------- */
  $effect(() => {
    void openCatalogue().catch(() => {});
    void openShelf();
    void countMine().catch(() => {});
  });
  const book = $derived(library.catalogue);
  // The lines of the repertoire that lived in a Study come here once, when the catalogue can name them.
  $effect(() => {
    if (!book || !shelves.ready || !shelves.waiting) return;
    untrack(() => {
      const lines = bringRepertoire(book);
      if (lines > 0) notify(lines === 1 ? 'La linea del tuo repertorio è qui, tra quelle «In corso».' : `Le ${lines} linee del tuo repertorio sono qui, tra quelle «In corso».`, 7000);
    });
  });
  // What my level plays from the places I reach most: a few questions, behind everything else.
  $effect(() => {
    if (!library.counted || library.games === 0) return;
    const cut = new AbortController();
    untrack(() => void askNear(cut.signal).catch(() => {}));
    return () => cut.abort();
  });

  /* ---------- the open card ---------- */
  const selected = $derived.by(() => {
    if (!book || id === '') return null;
    return openingById(book, id) ?? deepest(book, keysOfLine(id.split('-')));
  });
  const family = $derived(selected ? familyBy(selected.family) : null);
  /* «Per te»: the openings my games point at, each with its reason and the side of mine the reason is about. */
  const chosen = $derived(picks());
  const reasons = $derived(new Map(chosen.map((pick) => [pick.family, pick.text])));
  const reasonSides = $derived(new Map(chosen.map((pick) => [pick.family, pick.color])));
  // The side I chose, or the one the reason on the card speaks of, or the one I play the opening with most.
  const side = $derived<Color>(browsing.as ?? (family ? (reasonSides.get(family.name) ?? sideFor(family)) : 'white'));
  /** How many moves of the card's line are on the board. */
  const step = $derived(selected ? (browsing.stepOf === selected.id ? Math.min(browsing.step, selected.ucis.length) : selected.ucis.length) : 0);

  /** A card is opened by choosing it: the board shows its line, from the side its rules choose. */
  function pick(): void {
    browsing.board = 'card';
    browsing.stepOf = '';
    browsing.as = null;
  }
  function stepTo(n: number): void {
    if (!selected) return;
    browsing.board = 'card';
    browsing.stepOf = selected.id;
    browsing.step = Math.max(0, Math.min(selected.ucis.length, n));
  }

  /* ---------- the board ---------- */
  const boardPath = $derived(browsing.board === 'hand' ? browsing.moves : selected ? selected.ucis.slice(0, step) : []);
  const boardKey = $derived(boardPath.join(' '));
  /** The moves the board is showing: a move made on it is not played a second time. */
  let shown: string | null = null;
  $effect(() => {
    const board = stage.board;
    const key = boardKey;
    const as = side;
    if (!board) return;
    untrack(() => {
      const to = key === '' ? [] : key.split(' ');
      const { fen, last } = positionAt(to);
      board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
      board.setOrientation(as);
      const before = shown === null ? null : shown === '' ? [] : shown.split(' ');
      const oneMore = before !== null && to.length === before.length + 1 && before.every((uci, i) => to[i] === uci);
      if (oneMore && last) void board.play(last, 'good', { brief: true });
      else if (shown !== key) board.setPosition(fen, last);
      shown = key;
      showLight({ type: 'ambient' });
    });
  });

  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    const { pos } = positionAt(boardPath);
    if (!board || !pos.isLegal(move)) return;
    const next = [...boardPath, uciOf(pos, move)];
    shown = next.join(' ');
    void board.play(move, 'good', { ...meta, brief: true });
    browsing.moves = next;
    browsing.board = 'hand';
    // The card follows the board: the named opening these moves have reached.
    const found = book ? deepest(book, keysOfLine(next)) : null;
    if (found && found.id !== selected?.id) {
      browsing.as = null;
      remember('aperture', ...cardRest(found.ucis));
    }
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => 'both', onMove });
  });

  function clearBoard(): void {
    browsing.moves = [];
    browsing.board = 'card';
  }
  function takeBack(): void {
    browsing.moves = browsing.moves.slice(0, -1);
    if (browsing.moves.length === 0) browsing.board = 'card';
  }

  /* ---------- finding ---------- */
  let field = $state<HTMLInputElement | undefined>();
  const position = $derived(browsing.moves.length > 0 ? (keysOfLine(browsing.moves).at(-1) ?? null) : null);
  const fromBoard = $derived(position !== null);
  const handSans = $derived(lineOf(browsing.moves)?.sans ?? []);
  const searching = $derived(browsing.query.trim() !== '' || fromBoard);

  const group = $derived(browsing.tab.startsWith('g:') ? (shelves.now.groups.find((entry) => `g:${entry.id}` === browsing.tab) ?? null) : null);
  // A group that is no longer there (deleted, or another account's): back to the whole list.
  $effect(() => {
    if (browsing.tab.startsWith('g:') && shelves.ready && !group) browsing.tab = 'all';
  });
  /** The families a tab holds; null for all of them. A search looks through the whole catalogue. */
  const among = $derived.by((): ReadonlySet<string> | null => {
    if (searching || browsing.tab === 'all') return null;
    const now = shelves.now;
    if (browsing.tab === 'foryou') return new Set(chosen.map((pick) => pick.family));
    if (browsing.tab === 'stars') return new Set(now.stars);
    if (group) return new Set(group.members);
    const status = STATUSES.find((entry) => entry === browsing.tab);
    return new Set(status ? withStatus(now, status) : []);
  });
  const reasoned = $derived(browsing.tab === 'foryou' && !searching);

  const hits = $derived.by((): Hit[] => {
    if (!book) return [];
    const found = find(book, { query: browsing.query, side: browsing.side, first: browsing.first, gambits: browsing.gambits, position, among });
    if (reasoned) {
      const order = new Map(chosen.map((pick, at) => [pick.family, at]));
      return found.sort((a, b) => (order.get(a.family.name) ?? 0) - (order.get(b.family.name) ?? 0));
    }
    if (browsing.popularity === 'level' && library.level.size > 0) {
      const level = library.level;
      return found.sort((a, b) => (level.get(b.family.name) ?? -1) - (level.get(a.family.name) ?? -1));
    }
    return found;
  });
  const foundLines = $derived(hits.reduce((sum, hit) => sum + hit.lines.length, 0));
  const filtered = $derived(browsing.side !== 'both' || browsing.first !== null || browsing.gambits);

  function reset(): void {
    browsing.query = '';
    browsing.side = 'both';
    browsing.first = null;
    browsing.gambits = false;
    clearBoard();
    field?.focus();
  }

  const SIDES: readonly { id: Side; name: string }[] = [
    { id: 'both', name: 'Bianco e Nero' },
    { id: 'white', name: 'Col Bianco' },
    { id: 'black', name: 'Col Nero' },
  ];
  const FIRSTS: readonly { id: First; name: string }[] = [
    { id: 'e4', name: '1. e4' },
    { id: 'd4', name: '1. d4' },
    { id: 'c4', name: '1. c4' },
    { id: 'Nf3', name: '1. Cf3' },
    { id: 'other', name: 'Altre' },
  ];

  /* ---------- how much each one is played ---------- */
  const POPULARITY: readonly { id: Popularity; name: string }[] = [
    { id: 'masters', name: 'Maestri' },
    { id: 'level', name: 'Il mio livello' },
  ];
  $effect(() => {
    if (browsing.popularity !== 'level') return;
    untrack(() => void askLevel());
  });
  const most = $derived.by(() => {
    if (!book) return 1;
    if (browsing.popularity === 'level') return Math.max(1, ...library.level.values());
    return Math.max(1, ...book.families.map((entry) => entry.masters ?? 0));
  });
  const gamesOfFamily = (entry: Family): number | null => (browsing.popularity === 'level' ? (library.level.get(entry.name) ?? null) : entry.masters);
  const countedOn = $derived.by(() => {
    const [year, month, day] = (book?.counted ?? '').split('-').map(Number);
    return year && month && day ? new Date(year, month - 1, day).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  });
  const barText = (games: number): string => `${games.toLocaleString('it-IT')} ${games === 1 ? 'partita' : 'partite'} ${browsing.popularity === 'level' ? 'al tuo livello' : 'dei maestri'}`;

  /* ---------- the tabs, and my groups ---------- */
  const counts = $derived.by(() => {
    const now = shelves.now;
    return { foryou: chosen.length, all: book?.families.length ?? 0, stars: now.stars.length, todo: withStatus(now, 'todo').length, doing: withStatus(now, 'doing').length, known: withStatus(now, 'known').length };
  });
  const TABS = $derived([
    { id: 'foryou', name: 'Per te', n: counts.foryou },
    { id: 'all', name: 'Tutte', n: counts.all },
    { id: 'stars', name: 'Preferite', n: counts.stars },
    ...STATUSES.map((status) => ({ id: status as string, name: STATUS_NAME[status], n: counts[status] })),
    ...shelves.now.groups.map((entry) => ({ id: `g:${entry.id}`, name: entry.name, n: entry.members.length })),
  ]);

  /** Naming a group: a new one, or the one being renamed. */
  let naming = $state<'new' | 'rename' | null>(null);
  let typed = $state('');
  let nameField = $state<HTMLInputElement | undefined>();
  const problem = $derived(naming && typed.trim() !== '' ? nameProblem(shelves.now, typed, naming === 'rename' ? (group?.id ?? null) : null) : null);
  async function startNaming(what: 'new' | 'rename'): Promise<void> {
    naming = what;
    typed = what === 'rename' ? (group?.name ?? '') : '';
    removing = false;
    await tick();
    nameField?.focus();
    nameField?.select();
  }
  function confirmName(): void {
    if (!naming || typed.trim() === '' || problem) return;
    if (naming === 'new') {
      const newId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      change((shelf) => addGroup(shelf, typed, newId));
      if (shelves.now.groups.some((entry) => entry.id === newId)) browsing.tab = `g:${newId}`;
    } else if (group) {
      const target = group.id;
      change((shelf) => renameGroup(shelf, target, typed));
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
    browsing.tab = 'all';
  }
  function chooseTab(tab: string): void {
    browsing.tab = tab;
    naming = null;
    removing = false;
  }

  /* ---------- only the rows in view are drawn ---------- */
  let rows = $state<HTMLElement | undefined>();
  let scrolled = $state(0);
  let tall = $state(0);
  const rem = $derived(stage.frame?.rem ?? 16);
  const rowHeight = $derived(rem * 4.5);
  const first = $derived(reasoned ? 0 : Math.max(0, Math.floor(scrolled / rowHeight) - 4));
  const count = $derived(reasoned ? hits.length : Math.ceil((tall || 900) / rowHeight) + 8);
  /** The line a row opens: the first that answered the search, or the one that stands for the family. */
  const lineOfHit = (hit: Hit) => (hit.narrowed ? hit.lines[0]! : hit.family.root);
  const visible = $derived(
    hits.slice(first, first + count).map((hit) => ({
      hit,
      line: lineOfHit(hit),
      mine: library.mine.get(hit.family.name),
      games: gamesOfFamily(hit.family),
      second: reasoned ? (reasons.get(hit.family.name) ?? '') : rowText(hit),
      starred: shelves.now.stars.includes(hit.family.name),
    })),
  );
  $effect(() => {
    const el = rows;
    if (!el) return;
    const observer = new ResizeObserver(() => (tall = el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  });
  // A new search starts from the top.
  $effect(() => {
    void [browsing.query, browsing.side, browsing.first, browsing.gambits, browsing.tab, position, browsing.popularity];
    untrack(() => {
      if (rows) rows.scrollTop = 0;
      scrolled = 0;
    });
  });

  /** The row the arrows start from: the family of the open card, or the first. */
  let focused = $state('');
  const current = $derived(hits.some((hit) => hit.family.name === focused) ? focused : hits.some((hit) => hit.family.name === family?.name) ? (family?.name ?? '') : (hits[0]?.family.name ?? ''));
  async function moveRow(delta: number): Promise<void> {
    const at = hits.findIndex((hit) => hit.family.name === current);
    const index = Math.max(0, Math.min(hits.length - 1, at + delta));
    const next = hits[index];
    if (!next || !rows) return;
    focused = next.family.name;
    if (!reasoned) {
      const top = index * rowHeight;
      if (top < rows.scrollTop) rows.scrollTop = top;
      else if (top + rowHeight > rows.scrollTop + rows.clientHeight) rows.scrollTop = top + rowHeight - rows.clientHeight;
      scrolled = rows.scrollTop;
    }
    await tick();
    rows.querySelector<HTMLElement>(`[data-family="${CSS.escape(next.family.name)}"] .open`)?.focus({ preventScroll: reasoned ? false : true });
  }
  function onRowsKey(e: KeyboardEvent): void {
    const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'PageDown' ? 8 : e.key === 'PageUp' ? -8 : e.key === 'Home' ? -hits.length : e.key === 'End' ? hits.length : 0;
    if (delta === 0) return;
    e.preventDefault();
    void moveRow(delta);
  }

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (isTyping(e.target)) {
      if (e.key === 'Escape' && e.target === field && browsing.query !== '') {
        e.preventDefault();
        browsing.query = '';
      } else if (e.key === 'ArrowDown' && e.target === field && hits.length > 0) {
        e.preventDefault();
        void moveRow(0);
      }
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      field?.focus();
      field?.select();
      return;
    }
    // The same keys as everywhere moves are gone through; in the lists the arrows are the lists'.
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('.rows, .vars')) return;
    const key = navKey(e);
    if (!key || key.second || key.step === 'toggle') return;
    if (browsing.board === 'hand') {
      // Moves made by hand can only be taken back: one, or all of them.
      if (key.step === 'forward' || key.step === 'end') return;
      e.preventDefault();
      if (key.step === 'back') takeBack();
      else {
        browsing.moves = [];
        browsing.board = 'card';
      }
      return;
    }
    if (!selected) return;
    e.preventDefault();
    stepTo(key.step === 'back' ? step - 1 : key.step === 'forward' ? step + 1 : key.step === 'start' ? 0 : selected.ucis.length);
  }

  const due = $derived(linesDue().length);
</script>

<svelte:window {onkeydown} />

<section
  class={['zone', 'right', 'catalogue', { picked: selected !== null }]}
  aria-label="Catalogo delle aperture"
  data-catalogue={book ? 'ready' : library.failed ? 'failed' : 'loading'}
  data-rows={hits.length}
  data-card={selected?.id ?? ''}
  data-counted={library.counted}
  data-level={library.levelState}
  data-board={boardPath.join('-')}
  in:zoneIn
  out:zoneOut
>
  <div class="cols">
    <div class="list">
      <div class="search">
        <Icon name="magnifying-glass" />
        <input
          type="search"
          bind:this={field}
          bind:value={browsing.query}
          placeholder={book ? `Cerca fra ${book.openings.length.toLocaleString('it-IT')} aperture: un nome o le mosse` : 'Cerca: un nome o le mosse'}
          aria-label="Cerca un’apertura: un nome, un codice ECO o le mosse"
          autocomplete="off"
          spellcheck="false"
        />
        {#if searching || filtered}<button type="button" class="quiet" onclick={reset}>Azzera</button>{/if}
      </div>

      <div class="chips" role="group" aria-label="Filtri">
        {#each SIDES as option (option.id)}
          <button type="button" aria-pressed={browsing.side === option.id} onclick={() => (browsing.side = option.id)}>{option.name}</button>
        {/each}
        <i aria-hidden="true"></i>
        {#each FIRSTS as option (option.id)}
          <button type="button" class="narrow" aria-pressed={browsing.first === option.id} onclick={() => (browsing.first = browsing.first === option.id ? null : option.id)}>{option.name}</button>
        {/each}
        <i aria-hidden="true"></i>
        <button type="button" aria-pressed={browsing.gambits} onclick={() => (browsing.gambits = !browsing.gambits)}>Gambetti</button>
      </div>

      <div class="tabs">
        {#if fromBoard}
          <p class="from">
            <span>Dalla posizione sulla scacchiera: <b class="narrow">{movesText(handSans)}</b></span>
            <button type="button" class="quiet" onclick={clearBoard}><Icon name="x" />Togli</button>
          </p>
        {:else if searching}
          <p class="from" aria-live="polite">
            {#if hits.length === 0}Nessuna apertura.{:else}{hits.length === 1 ? '1 apertura' : `${hits.length} aperture`}, {linesText(foundLines)}.{/if}
          </p>
        {:else}
          {#each TABS as tab (tab.id)}
            <button type="button" class="tab" aria-pressed={browsing.tab === tab.id} title={tab.name.length > 18 ? tab.name : undefined} onclick={() => chooseTab(tab.id)}><span class="tabname">{tab.name}</span><small class="wide">{tab.n}</small></button>
          {/each}
          {#if naming === 'new'}
            <input class="naming" bind:this={nameField} bind:value={typed} maxlength={GROUP_NAME_MAX} aria-label="Nome del gruppo" placeholder="Nome, poi Invio" onkeydown={(e) => (e.key === 'Enter' ? confirmName() : e.key === 'Escape' ? (naming = null) : undefined)} onblur={() => (typed.trim() === '' ? (naming = null) : undefined)} />
          {:else if shelves.now.groups.length < GROUPS_MAX}
            <button type="button" class="tab add" onclick={() => void startNaming('new')}><Icon name="plus" />Gruppo</button>
          {/if}
        {/if}
      </div>
      {#if naming && problem}<p class="soft problem" role="status">{problem}</p>{/if}

      {#if !book}
        <p class="soft none" role="status">
          {#if library.failed}
            Non riesco a caricare il catalogo: la rete non risponde. <Retry inline name="catalogue" onclick={() => void openCatalogue().catch(() => {})} />
          {:else}
            Apro il catalogo…
          {/if}
        </p>
      {:else if hits.length === 0}
        <div class="none">
          {#if searching || filtered}
            <p>{fromBoard ? 'Nessuna apertura con un nome passa da questa posizione.' : browsing.query.trim() !== '' ? `Nessuna apertura per «${browsing.query.trim()}».` : 'Nessuna apertura con questi filtri.'}</p>
            <button type="button" class="b" onclick={reset}>Azzera</button>
          {:else if browsing.tab === 'foryou'}
            {#if !library.counted}
              <p class="soft">Conto le tue partite…</p>
            {:else if library.games === 0}
              <p>Qui arrivano le aperture che vale la pena guardare, scelte contando le tue partite. Per ora non ce ne sono.</p>
              <button type="button" class="b" onclick={() => chooseTab('all')}>Sfoglia tutte</button>
            {:else}
              <p>Dalle tue {library.games} partite non esce ancora niente da segnalare: servono almeno tre partite con la stessa apertura.</p>
              <button type="button" class="b" onclick={() => chooseTab('all')}>Sfoglia tutte</button>
            {/if}
          {:else if browsing.tab === 'stars'}
            <p>Nessuna preferita: la stella accanto a un’apertura la mette qui.</p>
          {:else if group}
            <p>«{group.name}» è vuoto. Apri un’apertura e mettila in questo gruppo dalla sua scheda.</p>
          {:else}
            <p>Nessuna apertura qui: dalla scheda di un’apertura scegli «{STATUS_NAME[STATUSES.find((entry) => entry === browsing.tab) ?? 'todo']}».</p>
          {/if}
        </div>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <nav class={['rows', { free: reasoned }]} aria-label="Aperture" bind:this={rows} onscroll={() => (scrolled = rows?.scrollTop ?? 0)} onkeydown={onRowsKey}>
          <div class="window" style:height={reasoned ? undefined : `${hits.length * rowHeight}px`}>
            {#each visible as { hit, line, mine, games, second, starred }, i (hit.family.name)}
              <div class={['row', { on: hit.family.name === family?.name }]} data-family={hit.family.name} style:transform={reasoned ? undefined : `translateY(${(first + i) * rowHeight}px)`}>
                <a class="open" href={hrefFor('aperture', ...cardRest(line.ucis))} tabindex={hit.family.name === current ? 0 : -1} onclick={pick} onfocus={() => (focused = hit.family.name)}>
                  <span class="text">
                    <b class="nm" title={hit.family.italian}>{hit.family.italian}</b>
                    <span class={['soft', 'second', { one: !reasoned }]} title={reasoned ? undefined : second}>{second}</span>
                  </span>
                  <span class="pop">
                    {#if games !== null && games > 0}
                      <span class="bar" role="img" aria-label={barText(games)} title={barText(games)}><i style:transform={`scaleX(${Math.max(0.02, barShare(games, most))})`}></i></span>
                      <span class="soft count" aria-hidden="true">{shortCount(games)}</span>
                    {/if}
                  </span>
                  <span class="soft you" title={mine ? `Nelle tue partite: ${mine.wins} ${mine.wins === 1 ? 'vinta' : 'vinte'} su ${mine.games}` : undefined}>
                    {#if mine}tu {mine.wins} su {mine.games}{:else}{linesText(hit.family.lines.length)}{/if}
                  </span>
                </a>
                <button
                  type="button"
                  class="star"
                  aria-pressed={starred}
                  aria-label={`Preferita: ${hit.family.italian}`}
                  tabindex={hit.family.name === current ? 0 : -1}
                  onclick={() => change((shelf) => toggleStar(shelf, hit.family.name))}
                >
                  <Icon name="star" active={starred} />
                </button>
              </div>
            {/each}
          </div>
        </nav>
      {/if}

      <div class="foot">
        {#if group && !searching}
          <div class="grp">
            {#if naming === 'rename'}
              <input class="naming" bind:this={nameField} bind:value={typed} maxlength={GROUP_NAME_MAX} aria-label="Nuovo nome del gruppo" onkeydown={(e) => (e.key === 'Enter' ? confirmName() : e.key === 'Escape' ? (naming = null) : undefined)} />
              <button type="button" class="quiet" disabled={typed.trim() === '' || problem !== null} onclick={confirmName}><Icon name="check" />Salva</button>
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
        <div class="pop-choice">
          <Segmented label="Di chi sono le partite contate nella barra" options={POPULARITY} value={browsing.popularity} onchange={(source) => (browsing.popularity = source)} />
          <p class="soft small" aria-live="polite">
            {#if browsing.popularity === 'masters'}
              La barra dice quanto si gioca tra i maestri: partite contate da Lichess{countedOn ? ` il ${countedOn}` : ''}.
            {:else if library.levelState === 'asking'}
              Chiedo a Lichess quanto si gioca al tuo livello…
            {:else if library.levelState === 'rate'}
              Troppe richieste: Lichess chiede una pausa di un minuto. <Retry inline name="level" onclick={() => void askLevel()} />
            {:else if library.levelState === 'offline'}
              Senza rete non posso chiederlo a Lichess. <Retry inline name="level" onclick={() => void askLevel()} />
            {:else if library.levelState === 'closed'}
              Torna disponibile a fine partita.
            {:else if library.levelState === 'failed'}
              Lichess non ha risposto. <Retry inline name="level" onclick={() => void askLevel()} />
            {:else}
              La barra dice quanto si gioca al tuo livello, in Rapid e Classical. Dove Lichess non dà il numero non c’è barra.{inDemo() ? ' Nella demo questi numeri sono d’esempio.' : ''}
            {/if}
          </p>
        </div>
      </div>
    </div>

    <div class="card">
      {#if book && selected && family}
        <a class="quiet back" href={hrefFor('aperture')}><Icon name="arrow-left" />Catalogo</a>
        <Card opening={selected} {family} {side} step={browsing.board === 'card' ? step : -1} boardPath={boardKey} reason={reasons.get(family.name) ?? ''} onstep={stepTo} onside={(as) => (browsing.as = as)} onpick={pick} />
      {:else}
        <div class="intro">
          <h2 class="big">{due > 0 ? (due === 1 ? 'Oggi torna una linea.' : `Oggi tornano ${due} linee.`) : 'Scegli un’apertura.'}</h2>
          {#if due > 0}
            <p class="soft">Le hai già studiate: le rigiochi tu, l’avversario risponde da solo.</p>
            <a class="b primary" href={hrefFor('aperture', 'ripasso')}>Ripassa</a>
          {:else}
            <p class="soft">Cercala per nome o per mosse, oppure muovi un pezzo sulla scacchiera: l’elenco si restringe alle aperture che passano da lì.</p>
          {/if}
          <p class="soft small">I nomi e le linee sono quelli di Lichess{book ? `: ${book.openings.length.toLocaleString('it-IT')} aperture in ${book.families.length} famiglie` : ''}.</p>
        </div>
      {/if}
    </div>
  </div>
</section>

<style>
  .cols {
    display: flex;
    flex: 1 1 auto;
    gap: clamp(1.4rem, 4cqw, 4.5rem);
    min-width: 0;
    min-height: 0;
  }
  .list {
    display: flex;
    flex: 1 1 34rem;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    max-width: 52rem;
    container-type: inline-size;
  }
  .card {
    display: flex;
    flex: 1 1 26rem;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    max-width: 40rem;
  }

  /* ----- finding ----- */
  .search {
    display: flex;
    align-items: center;
    gap: var(--s3);
    border-bottom: 1px solid var(--line);
  }
  .search :global(.icon) {
    flex: none;
    width: 1.4rem;
    height: 1.4rem;
    color: var(--soft);
  }
  .search input {
    flex: 1 1 auto;
    min-width: 0;
    height: 3.6rem;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    font-size: clamp(1.15rem, 3.4cqw, 1.5rem);
    font-weight: 560;
  }
  .search input:focus-visible {
    outline: none;
  }
  .search:focus-within {
    border-bottom-color: var(--board-light);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    margin: var(--s3) 0 var(--s1);
  }
  .chips button {
    min-height: max(34px, 2.3rem);
    padding: 0 0.95rem;
    border-radius: 0.7rem;
    background: var(--fill);
    color: var(--soft);
    font-weight: 560;
  }
  .chips button.narrow {
    font-size: 1.08rem;
  }
  .chips button:hover {
    background: var(--fill-2);
    color: var(--ink);
  }
  .chips [aria-pressed='true'],
  .chips [aria-pressed='true']:hover {
    background: var(--board-light);
    color: var(--on-light);
  }
  .chips i {
    width: 0.6rem;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 1.5rem;
    min-height: 2.9rem;
    margin: var(--s2) 0 var(--s1);
  }
  .tab {
    display: inline-flex;
    align-items: baseline;
    gap: 0.35rem;
    min-height: max(40px, 2.6rem);
    max-width: 100%;
    border-bottom: 2px solid transparent;
    color: var(--soft);
    font-size: 1.15rem;
    font-weight: 600;
  }
  .tab:hover {
    color: var(--ink);
  }
  .tab[aria-pressed='true'] {
    border-bottom-color: var(--board-light);
    color: var(--ink);
  }
  .tabname {
    overflow: hidden;
    max-width: 16ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tab small {
    font-size: max(13px, 0.86rem);
    font-weight: 500;
    color: var(--soft);
  }
  .tab.add {
    align-items: center;
  }
  .tab.add :global(.icon) {
    width: 1rem;
    height: 1rem;
  }
  .naming {
    width: 13rem;
    height: 2.3rem;
    padding: 0 0.7rem;
    border-radius: 0.6rem;
  }
  .from {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--s4);
    width: 100%;
    min-height: 2.9rem;
    font-size: 1.1rem;
    color: var(--soft);
  }
  .from b {
    color: var(--ink);
    font-size: 1.2rem;
  }
  .problem {
    margin: 0 0 var(--s2);
  }

  /* ----- the rows ----- */
  .rows {
    position: relative;
    flex: 1 1 0;
    min-height: 8rem;
    overflow-y: auto;
    border-top: 1px solid var(--line);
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
    grid-template-columns: minmax(0, 1fr) 2.9rem;
    align-items: center;
    height: 4.5rem;
    border-bottom: 1px solid var(--line);
  }
  .free .row {
    position: relative;
    height: auto;
    min-height: 4.5rem;
  }
  .row:hover {
    background: color-mix(in oklab, var(--ink), transparent 97%);
  }
  .row.on {
    background: var(--fill);
  }
  .row.on::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--board-light);
  }
  .open {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 11.4rem 6.2rem;
    gap: 1.1rem;
    align-items: center;
    height: 100%;
    padding: 0.6rem 0 0.6rem 0.9rem;
    border-radius: 0;
    text-decoration: none;
  }
  .text {
    min-width: 0;
  }
  .nm {
    display: block;
    overflow: hidden;
    font-size: 1.22rem;
    font-weight: 620;
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .second {
    display: block;
    font-size: 0.95rem;
    line-height: 1.4;
    text-wrap: pretty;
  }
  .second.one {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pop {
    display: grid;
    grid-template-columns: 5.4rem minmax(0, 1fr);
    gap: 0.6rem;
    align-items: center;
  }
  .count {
    font-size: 0.95rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  /* «Per te»: the name with its numbers on one line, and the reason under it, as wide as the row. */
  .free .open {
    row-gap: 0.25rem;
  }
  .free .text {
    display: contents;
  }
  .free .nm {
    grid-column: 1;
    grid-row: 1;
  }
  .free .second {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .bar {
    display: block;
    overflow: hidden;
    height: 0.42rem;
    border-radius: 1rem;
    background: var(--fill-2);
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--board-light);
    transform-origin: left;
  }
  .you {
    font-size: 0.95rem;
    white-space: nowrap;
  }
  .star {
    display: grid;
    place-items: center;
    width: 2.9rem;
    height: 2.9rem;
    border-radius: var(--r-control);
    color: var(--soft);
  }
  .star:hover {
    color: var(--ink);
  }
  .star[aria-pressed='true'] {
    color: var(--amber-text);
  }
  .star :global(.icon) {
    width: 1.3rem;
    height: 1.3rem;
  }
  .none {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s3);
    max-width: 46ch;
    padding: var(--s5) 0.9rem;
    border-top: 1px solid var(--line);
    font-size: 1.1rem;
    line-height: 1.45;
    text-wrap: pretty;
  }

  /* ----- under the list ----- */
  .foot {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    padding-top: var(--s3);
  }
  .grp {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--s4);
    min-height: var(--hit);
  }
  .danger {
    color: var(--ink);
  }
  .pop-choice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s4);
  }
  .pop-choice p {
    flex: 1 1 16rem;
    min-height: 2.6em;
    max-width: 52ch;
    line-height: 1.3;
    text-wrap: pretty;
  }
  .small {
    font-size: max(13px, 0.85rem);
  }

  /* The way back to the list, where the card is shown alone. */
  .back {
    display: none;
    align-self: flex-start;
  }

  /* ----- nothing chosen yet ----- */
  .intro {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s4);
    max-width: 30rem;
    padding-top: var(--s2);
    text-wrap: pretty;
  }
  .big {
    font-size: clamp(1.9rem, 2.35vw, 3.3rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
    text-wrap: balance;
  }
  .intro p {
    font-size: 1.12rem;
    line-height: 1.5;
  }
  .intro .small {
    font-size: max(13px, 0.9rem);
  }

  /* A narrow list: the bar goes, the count stays. */
  @container (max-width: 30rem) {
    .open {
      grid-template-columns: minmax(0, 1fr) 4.8rem;
      gap: 0.6rem;
    }
    .pop {
      display: none;
    }
  }

  /* A narrow zone: one thing at a time, the list or the card. */
  @container (max-width: 56rem) {
    .cols {
      flex-direction: column;
    }
    .list,
    .card {
      flex: 1 1 auto;
      max-width: none;
    }
    .card {
      display: none;
    }
    .picked .list {
      display: none;
    }
    .picked .card {
      display: flex;
    }
    .back {
      display: inline-flex;
    }
  }
  /* The page scrolls (a laptop held upright, a phone): the list has a height of its own. */
  :global(.narrow-layout) .rows {
    flex: none;
    height: 60vh;
  }
  :global(.narrow-layout) .rows.free {
    height: auto;
    max-height: 60vh;
  }
</style>
