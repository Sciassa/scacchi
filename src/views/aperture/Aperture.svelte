<script lang="ts">
  /*
   * Aperture: my three openings, one of them being learned step by step,
   * the catalogue to look through, and one level below the card of an
   * opening, a line being studied and the same position three ways. Closed
   * during a live game like every other section, list and search included;
   * with only correspondence going on it stays open
   * (`play/assistance.svelte.ts`), but its game to try does not: that is
   * the engine.
   */
  import { INITIAL_FEN } from 'chessops/fen';
  import { untrack } from 'svelte';

  import { leave } from '../../openings/ask.svelte';
  import { learnedInCourse, stepOfSlug } from '../../openings/course';
  import { courses, openCourses, settleCourses } from '../../openings/courses.svelte';
  import { askNear, countMine, library } from '../../openings/library.svelte';
  import { placeOf } from '../../openings/route';
  import { openShelf, shelves } from '../../openings/shelf.svelte';
  import { beginReview, leaveReview, leaveStudy, nextLine, review } from '../../openings/study.svelte';
  import { leaveTrial } from '../../openings/trial.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import Closed from '../../ui/Closed.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { notify } from '../../ui/notice.svelte';
  import { hrefFor } from '../../ui/route';
  import { route } from '../../ui/router.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Explore from './Explore.svelte';
  import Learn from './Learn.svelte';
  import Mine from './Mine.svelte';
  import Sheet from './Sheet.svelte';
  import Study from './Study.svelte';
  import Ways from './Ways.svelte';

  const open = $derived(allowed('openings'));
  const place = $derived(placeOf(route.current.rest));
  // Plain values: a step along a line must not look like a change of colour or of screen to who reads them.
  const mode = $derived(place.mode);
  const color = $derived(place.color);
  const path = $derived(place.path);
  const id = $derived(place.path.join('-'));
  const step = $derived(place.mode === 'learn' ? place.step : '');
  const part = $derived(place.mode === 'learn' ? place.part : '');
  const only = $derived(place.mode === 'explore' ? place.only : '');

  /* ---------- what every screen needs: the catalogue, the texts, my shelf ---------- */
  $effect(() => {
    if (open) untrack(() => void openCourses());
  });
  // Once, when the catalogue can name the lines: the old repertoire comes here, and what I was studying finds its place.
  $effect(() => {
    if (!open || !courses.ready) return;
    untrack(() => {
      const lines = settleCourses();
      if (lines > 0) notify(lines === 1 ? 'La linea del tuo repertorio è qui, tra le tue aperture.' : `Le ${lines} linee del tuo repertorio sono qui, tra le tue aperture.`, 7000);
    });
  });
  // What my games say, and what my level plays from the places I reach most: a few questions, behind everything else.
  const front = $derived(mode === 'mine' || mode === 'explore' || mode === 'card');
  $effect(() => {
    if (!open || !front) return;
    untrack(() => void countMine().catch(() => {}));
  });
  $effect(() => {
    if (!open || mode !== 'mine' || !library.counted || library.games === 0) return;
    const cut = new AbortController();
    untrack(() => void askNear(cut.signal).catch(() => {}));
    return () => cut.abort();
  });

  // Leaving the section, or being shut out of it: nothing of ours stays in the queue.
  // Two kinds of effects: were `leave` also what the first ones do before running again, the section
  // opening again (after a game, or when the state of the account becomes known) would cut what its
  // screen has just begun to ask.
  $effect(() => {
    if (!open || mode !== 'ways') leave();
  });
  $effect(() => () => leave());
  // A line being studied stays where it was if a game closes the section, and ends when I go elsewhere in it.
  // The same for the game to try: closed with the engine, found again afterwards.
  const stepNow = $derived(mode === 'learn' ? stepOfSlug(step) : null);
  $effect(() => {
    if (open && mode !== 'study' && mode !== 'review' && (mode !== 'learn' || stepNow === null || stepNow === 'try')) leaveStudy();
    if (open && mode !== 'review') leaveReview();
    if (open && stepNow !== 'try') leaveTrial();
  });

  /* ---------- the lines of today, one after the other ---------- */
  $effect(() => {
    if (!open || mode !== 'review') return;
    void openShelf().then(beginReview);
  });
  const current = $derived(review.current);
  const reviewing = $derived(mode === 'review' && shelves.ready);
  /** A line learned in a course comes back as it was learned, not made longer. */
  const exact = $derived(current && courses.book ? learnedInCourse(courses.book, courses.ideas, shelves.now, current.color, current.ucis) : false);
  // With nothing to play the board shows nothing to think about.
  $effect(() => {
    const board = stage.board;
    if (!board || !open || !reviewing || !review.begun || current) return;
    board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
    board.setOrientation('white');
    board.setPosition(INITIAL_FEN);
    showLight({ type: 'ambient' });
  });
</script>

{#if !open}
  <Closed />
{:else if mode === 'study'}
  <Study {color} line={id} />
{:else if mode === 'review'}
  {#if reviewing && current}
    <Study color={current.color} line={current.ucis.join('-')} {exact} review={{ at: review.at, of: review.lines.length, onnext: nextLine }} />
  {:else if reviewing && review.begun}
    <section class="zone right over" aria-label="Ripasso delle linee" data-review={review.over ? 'over' : 'none'} in:zoneIn out:zoneOut>
      <h2>{review.over ? (review.lines.length === 1 ? 'Una linea ripassata.' : `${review.lines.length} linee ripassate.`) : 'Oggi non torna nessuna linea.'}</h2>
      <p class="soft">{review.over ? 'Ognuna ha il suo giorno nel calendario: tornano da sole, insieme ai tuoi errori.' : 'Le linee che studi tornano nel giorno giusto, insieme ai tuoi errori.'}</p>
      <div class="acts">
        <a class="b primary" href={hrefFor('allenati')}><Icon name="barbell" />Allenati</a>
        <a class="b" href={hrefFor('aperture')}>Le tue aperture</a>
      </div>
    </section>
  {/if}
{:else if mode === 'ways'}
  <Ways {color} {path} />
{:else if mode === 'learn'}
  <Learn {color} {id} {step} {part} />
{:else if mode === 'explore'}
  <Explore {only} />
{:else if mode === 'card'}
  <Sheet {id} />
{:else}
  <Mine />
{/if}

<style>
  .over {
    align-items: flex-start;
    justify-content: center;
    gap: var(--s4);
  }
  .over h2 {
    max-width: 16ch;
    font-size: clamp(2.2rem, 3.2vw, 4.4rem);
    font-weight: 730;
    font-stretch: 118%;
    line-height: 1.02;
    letter-spacing: -0.03em;
    text-wrap: balance;
  }
  .over p {
    max-width: 40ch;
    font-size: 1.15rem;
    line-height: 1.45;
    text-wrap: pretty;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s3);
  }
</style>
