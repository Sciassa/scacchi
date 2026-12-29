<script lang="ts">
  /*
   * The sheet of an opening, one level below its course: the card with all
   * its named lines, my games with it and where I keep it. The board shows
   * the line of the card, move by move, or the moves made on it by hand:
   * the card follows them to the opening they reach.
   */
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { deepest, keysOfLine, openingById } from '../../openings/catalogue';
  import { courseOf, courseRest, sideOf } from '../../openings/course';
  import { courses } from '../../openings/courses.svelte';
  import { browsing, countMine, familyBy, library, openCatalogue, picks } from '../../openings/library.svelte';
  import type { Color } from '../../openings/lines';
  import { cardRest, positionAt, uciOf } from '../../openings/route';
  import Icon from '../../ui/Icon.svelte';
  import { isTyping, navKey } from '../../ui/keys';
  import { showLight } from '../../ui/light.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { remember } from '../../ui/router.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Card from './Card.svelte';

  /** The moves of the line the address names: `e2e4-c7c5`. */
  let { id }: { id: string } = $props();

  $effect(() => {
    void countMine().catch(() => {});
  });
  const book = $derived(courses.book);
  const selected = $derived.by(() => {
    if (!book || id === '') return null;
    return openingById(book, id) ?? deepest(book, keysOfLine(id.split('-')));
  });
  const family = $derived(selected ? familyBy(selected.family) : null);
  /** The side I chose; or the one my games speak of («Per te»); or the side that chooses the opening. */
  const told = $derived(family ? picks().find((pick) => pick.family === family.name)?.color : undefined);
  const side = $derived<Color>(browsing.as ?? told ?? (family ? sideOf(family, courses.ideas) : 'white'));

  /** The course this sheet is one level below. */
  const course = $derived(book && family ? courseOf(book, courses.ideas, family.name) : null);

  /** Moves made on the board by hand; null while it shows the line of the card. */
  let hand = $state.raw<readonly string[] | null>(null);
  /** How many moves of the card's line are on the board. */
  const step = $derived(selected ? (browsing.stepOf === selected.id ? Math.min(browsing.step, selected.ucis.length) : selected.ucis.length) : 0);
  function stepTo(n: number): void {
    if (!selected) return;
    hand = null;
    browsing.stepOf = selected.id;
    browsing.step = Math.max(0, Math.min(selected.ucis.length, n));
  }
  /** Another line is opened from the card: the board shows all of it. */
  function pick(): void {
    hand = null;
    browsing.stepOf = '';
  }

  const boardPath = $derived(hand ?? (selected ? selected.ucis.slice(0, step) : []));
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
    hand = next;
    // The card follows the board: the named opening these moves have reached.
    const found = book ? deepest(book, keysOfLine(next)) : null;
    if (found && found.id !== selected?.id) remember('aperture', ...cardRest(found.ucis));
  }
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    return attachInput(board, { movable: () => 'both', onMove });
  });

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || isTyping(e.target)) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('.vars')) return;
    const key = navKey(e);
    if (!key || key.second || key.step === 'toggle') return;
    if (hand) {
      // Moves made by hand can only be taken back: one, or all of them.
      if (key.step === 'forward' || key.step === 'end') return;
      e.preventDefault();
      hand = key.step === 'back' && hand.length > 1 ? hand.slice(0, -1) : null;
      return;
    }
    if (!selected) return;
    e.preventDefault();
    stepTo(key.step === 'back' ? step - 1 : key.step === 'forward' ? step + 1 : key.step === 'start' ? 0 : selected.ucis.length);
  }
</script>

<svelte:window {onkeydown} />

<section class="zone right sheet" aria-label="La scheda di un’apertura" data-card={selected?.id ?? ''} data-board={boardPath.join('-')} data-counted={library.counted} in:zoneIn out:zoneOut>
  {#if course}
    <a class="quiet back" href={hrefFor('aperture', ...courseRest(course))} data-up><Icon name="caret-left" />{course.title}: i passi per impararla</a>
  {:else}
    <a class="quiet back" href={hrefFor('aperture', 'esplora')} data-up><Icon name="caret-left" />Esplora</a>
  {/if}
  {#if book && selected && family}
    <Card opening={selected} {family} {side} step={hand ? -1 : step} boardPath={boardKey} onstep={stepTo} onside={(as) => (browsing.as = as)} onpick={pick} />
  {:else if book}
    <h2 class="big">Qui non c’è un’apertura</h2>
    <p class="soft">Queste mosse non portano a un’apertura del catalogo.</p>
  {:else}
    <p class="soft" role="status">
      {#if library.failed}
        Non riesco a caricare il catalogo: la rete non risponde. <Retry inline name="catalogue" onclick={() => void openCatalogue().catch(() => {})} />
      {:else}
        Apro il catalogo…
      {/if}
    </p>
  {/if}
</section>

<style>
  .sheet {
    gap: var(--s3);
  }
  /* As tall as the row the same link stands in in Esplora: going from one screen to the next it does not move. */
  .back {
    align-self: flex-start;
    min-height: var(--hit);
  }
  .big {
    font-size: clamp(1.9rem, 2.35vw, 3.3rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
  }
</style>
