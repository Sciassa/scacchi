<script lang="ts">
  /*
   * The entrance of Aperture: my three openings. One with White, one against
   * 1. e4, one against 1. d4: each place holds the opening I am learning,
   * with the step I am at, or a few that suit who starts. One main action in
   * the whole screen: the next step to do. Passing over an opening the large
   * board shows it, and leaving it the board goes back to how it was.
   */
  import { more } from '../../ui/more';
  import { untrack } from 'svelte';

  import { italianFamily } from '../../openings/italian';
  import { answersOf, courseRest, doneOf, nextStep, progressText, SLOT_NOTE, SLOT_SAID, SLOT_TITLE, SLOTS, STARTERS, stepsOf, type Course, type Slot } from '../../openings/course';
  import type { Idea } from '../../openings/ideas';
  import { courseBy, courses } from '../../openings/courses.svelte';
  import { countMine, familyBy, library, picks } from '../../openings/library.svelte';
  import { cardRest, exploreRest, positionAt } from '../../openings/route';
  import { vacate } from '../../openings/shelf';
  import { change, linesDue, shelves } from '../../openings/shelf.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Segmented from '../../ui/Segmented.svelte';
  import Small from './Small.svelte';

  $effect(() => {
    void countMine().catch(() => {});
  });
  const book = $derived(courses.book);
  const ready = $derived(courses.ready);

  /* ---------- the three places ---------- */
  interface Held {
    readonly slot: Slot;
    readonly course: Course;
    readonly steps: number;
    readonly done: number;
    readonly over: boolean;
    readonly text: string;
    readonly href: string;
  }
  const held = $derived.by((): Partial<Record<Slot, Held>> => {
    const out: Partial<Record<Slot, Held>> = {};
    if (!book || !ready) return out;
    const shelf = shelves.now;
    for (const slot of SLOTS) {
      const course = courseBy(shelf.slots[slot]);
      if (!course) continue;
      const steps = stepsOf(course, answersOf(book, course).length);
      const next = nextStep(shelf, course.name, steps);
      out[slot] = { slot, course, steps: steps.length, done: doneOf(shelf, course.name, steps).length, over: next === null, text: progressText(course, steps, next), href: hrefFor('aperture', ...courseRest(course)) };
    }
    return out;
  });
  const places = $derived(SLOTS.map((slot) => ({ slot, mine: held[slot] })));
  /** A row says an opening in a few words: its word and the short phrase, or the whole sentence where there is no short one. */
  const inBrief = (idea: Idea): string => (idea.brief ? (idea.word ? `${idea.word}: ${idea.brief}` : `${idea.brief.charAt(0).toUpperCase()}${idea.brief.slice(1)}`) : idea.gist);
  const starters = $derived.by((): Record<Slot, Course[]> => {
    const of = (slot: Slot): Course[] => (ready ? STARTERS[slot].map((name) => courseBy(name)).filter((course): course is Course => course !== null) : []);
    return { white: of('white'), e4: of('e4'), d4: of('d4') };
  });

  /* ---------- what comes back today ---------- */
  const due = $derived(shelves.ready ? linesDue().length : 0);
  const minutes = $derived(Math.max(1, Math.round(due / 2)));
  /** The one main action: the first opening with a step still to do; with none, the lines of today. */
  const main = $derived(SLOTS.find((slot) => held[slot] && !held[slot]!.over) ?? (due > 0 ? 'due' : null));

  /*
   * In a narrow zone the three places do not fit side by side, and one below the other the
   * second and the third would be out of sight: there they are a choice, one place at a time.
   * It opens on the place of the main action.
   */
  const PLACES: readonly { id: Slot; name: string }[] = [
    { id: 'white', name: 'Col Bianco' },
    { id: 'e4', name: 'Contro 1. e4' },
    { id: 'd4', name: 'Contro 1. d4' },
  ];
  let chosen = $state<Slot | null>(null);
  const shown = $derived(chosen ?? (main !== null && main !== 'due' ? main : 'white'));

  /* ---------- what my games say, in one line ---------- */
  const hint = $derived.by(() => {
    if (!book || !library.counted) return null;
    const pick = picks()[0];
    const family = pick ? familyBy(pick.family) : null;
    return pick && family ? { name: italianFamily(pick.family), text: pick.text, href: hrefFor('aperture', ...cardRest(family.root.ucis)) } : null;
  });

  /* ---------- the large board: the opening I am passing over ---------- */
  let peek = $state.raw<{ line: string; side: 'white' | 'black' } | null>(null);
  const show = (course: Course): void => void (peek = { line: course.ucis.join('-'), side: course.color });
  const hide = (): void => void (peek = null);
  $effect(() => {
    const board = stage.board;
    const now = peek;
    if (!board) return;
    untrack(() => {
      const { fen, last } = positionAt(now ? now.line.split('-') : []);
      board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
      board.setOrientation(now?.side ?? 'white');
      board.setPosition(fen, last);
      showLight({ type: 'ambient' });
    });
  });
</script>

<section class="zone right yours" aria-label="Le tue aperture" data-ready={ready} data-main={main ?? ''} in:zoneIn out:zoneOut>
  <div class="in">
    <header>
      <div>
        <h2 class="big">Le tue aperture</h2>
        <p class="soft lead">Te ne bastano tre: una col Bianco e due col Nero.</p>
      </div>
      <a class="b all" href={hrefFor('aperture', ...exploreRest())}>Esplora tutte</a>
    </header>

    {#if !ready && library.failed}
      <p class="soft" role="status">Il catalogo delle aperture non è arrivato. Ricarica la pagina per riprovare.</p>
    {:else}
      <div class="places">
        <Segmented label="Quale delle tue tre aperture" options={PLACES} value={shown} onchange={(id) => (chosen = id)} />
      </div>
      <div class="slots" {@attach more}>
        {#each places as { slot, mine } (slot)}
          <section class={['slot', { away: slot !== shown }]} aria-label={SLOT_SAID[slot]} data-slot={slot} data-course={mine?.course.name ?? ''}>
            <h3>{SLOT_TITLE[slot]}</h3>
            <p class="soft note">{SLOT_NOTE[slot]}</p>
            {#if mine}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="has" onpointerenter={() => show(mine.course)} onpointerleave={hide} onfocusin={() => show(mine.course)} onfocusout={hide}>
                <div class="pic"><Small line={mine.course.ucis.join('-')} side={mine.course.color} /></div>
                <div class="about">
                  <p class="name" title={mine.course.title}>{mine.course.title}</p>
                  <div class="bars" role="img" aria-label={`${mine.done} passi fatti su ${mine.steps}`}>
                    {#each { length: mine.steps } as _, i (i)}<i class={{ done: i < mine.done }}></i>{/each}
                  </div>
                  <p class="soft at">{mine.text}</p>
                  <div class="go">
                    <a class={['b', { primary: main === slot }]} href={mine.href}>{mine.over ? 'Apri' : mine.done === 0 ? 'Comincia' : 'Continua'}</a>
                    <button type="button" class="quiet change" onclick={() => change((shelf) => vacate(shelf, slot))}>Cambia</button>
                  </div>
                </div>
              </div>
            {:else if ready}
              <p class="pick">Scegline una. Queste sono adatte per iniziare:</p>
              <ul class="starters">
                {#each starters[slot] as course (course.name)}
                  <li>
                    <a href={hrefFor('aperture', ...courseRest(course))} data-starter={course.name} onpointerenter={() => show(course)} onpointerleave={hide} onfocus={() => show(course)} onblur={hide}>
                      <span class="thumb"><Small line={course.ucis.join('-')} side={course.color} /></span>
                      <span class="words">
                        <b>{course.title}</b>
                        {#if course.idea}<span class="soft">{inBrief(course.idea)}</span>{/if}
                      </span>
                    </a>
                  </li>
                {/each}
              </ul>
              <a class="quiet more" href={hrefFor('aperture', ...exploreRest(slot === 'white' ? 'bianco' : slot))}>{slot === 'white' ? 'Vedi tutte le aperture' : 'Vedi tutte le risposte'}</a>
            {/if}
          </section>
        {/each}
      </div>
    {/if}

    <footer>
      {#if hint}
        <p class="row hint" data-hint>
          <span><b>{hint.name}.</b> <span class="soft">{hint.text}</span></span>
          <a class="b" href={hint.href}>Guardala</a>
        </p>
      {/if}
      {#if due > 0}
        <p class="row" data-due={due}>
          <span>
            <b>Da ripassare oggi: {due === 1 ? 'una linea' : `${due} linee`}</b>
            <span class="soft small">circa {minutes === 1 ? 'un minuto' : `${minutes} minuti`}</span>
          </span>
          <a class={['b', { primary: main === 'due' }]} href={hrefFor('aperture', 'ripasso')}>Ripassa</a>
        </p>
      {/if}
    </footer>
  </div>
</section>

<style>
  .in {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s5);
    min-width: 0;
    min-height: 0;
    /* Named: a place is a container too, and the rules for a narrow or low zone ask this one. */
    container: mine / size;
  }
  header {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--s4);
  }
  .big {
    font-size: clamp(1.9rem, 1.75vw, 2.6rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
  }
  .lead {
    margin-top: var(--s2);
    font-size: 1.15rem;
    text-wrap: pretty;
  }
  .all {
    flex: none;
  }
  /* The choice of the place: only where the three do not fit side by side. */
  .places {
    display: none;
    flex: none;
  }
  .slots {
    display: grid;
    flex: 1 1 auto;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(1rem, 2.6cqw, 2.6rem);
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  /* A place measures itself: in a narrow one the small board gives way to the words beside it. */
  .slot {
    display: flex;
    flex-direction: column;
    min-width: 0;
    container-type: inline-size;
  }
  h3 {
    font-size: 1.45rem;
    font-weight: 680;
    font-stretch: 110%;
    line-height: 1.2;
  }
  .note {
    min-height: 2.6em;
    margin-top: 0.15rem;
    font-size: max(13px, 0.95rem);
    line-height: 1.3;
    text-wrap: pretty;
  }
  .has {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    min-width: 0;
  }
  /* The board gives way to the height: on a low screen the words and the action stay in sight. */
  .pic {
    width: min(100%, 44cqh);
  }
  .about {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    min-width: 0;
  }
  .name {
    font-size: 1.5rem;
    font-weight: 680;
    font-stretch: 110%;
    line-height: 1.15;
    text-wrap: balance;
  }
  .bars {
    display: flex;
    gap: 0.35rem;
    margin-top: var(--s1);
  }
  .bars i {
    flex: 1 1 0;
    height: 0.36rem;
    border-radius: 1rem;
    background: var(--fill-2);
  }
  .bars i.done {
    background: var(--board-light);
  }
  .at {
    min-height: 2.7em;
    font-size: 1.05rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .go {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s4);
  }
  .go .b {
    flex: 1 1 9rem;
    min-height: 3.3rem;
    font-size: 1.1rem;
    font-weight: 660;
  }
  .pick {
    margin-top: var(--s2);
    padding-bottom: var(--s3);
    border-bottom: 1px solid var(--line);
    font-size: 1.08rem;
    font-weight: 640;
    line-height: 1.3;
    text-wrap: balance;
  }
  .starters {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .starters a {
    display: grid;
    grid-template-columns: clamp(3.6rem, 30cqw, 6.8rem) minmax(0, 1fr);
    gap: clamp(var(--s2), 5cqw, var(--s4));
    /* The small boards of three columns start on one line, also beside a name of two lines. */
    align-items: start;
    padding: var(--s3) 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    text-decoration: none;
  }
  .starters a:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  /* Fewer words than the board is tall: centred on it. More: both from the top. */
  .words {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.2rem;
    min-width: 0;
    min-height: clamp(3.6rem, 30cqw, 6.8rem);
  }
  /* A narrow place: the words are the taller of the two almost everywhere, so all of them start from the top. */
  @container (max-width: 21rem) {
    .words {
      justify-content: flex-start;
    }
  }
  .words b {
    font-size: 1.15rem;
    font-weight: 660;
    line-height: 1.2;
    text-wrap: balance;
  }
  .words span {
    display: -webkit-box;
    overflow: hidden;
    font-size: max(13px, 0.92rem);
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }
  .more {
    align-self: flex-start;
    margin-top: var(--s2);
  }
  footer {
    flex: none;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s4);
    padding: var(--s3) 0;
    border-top: 1px solid var(--line);
  }
  .row > span {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .hint > span {
    display: block;
  }
  .row b {
    font-size: 1.12rem;
    font-weight: 660;
  }
  .small {
    font-size: max(13px, 0.92rem);
  }
  .row .b {
    flex: none;
  }

  /* A narrow zone: one place under the other, the board beside the words. */
  @container mine (max-width: 44rem) {
    .places {
      display: block;
    }
    .slots {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--s5);
    }
    .slot.away {
      display: none;
    }
    .note {
      min-height: 0;
    }
    .has {
      flex-direction: row;
      align-items: flex-start;
      gap: var(--s4);
    }
    .pic {
      flex: none;
      width: clamp(6rem, 30cqw, 11rem);
    }
    .about {
      flex: 1 1 0;
    }
    .at {
      min-height: 0;
    }
  }
  /* A low zone: less air, a smaller title. */
  @container mine (max-height: 40rem) {
    .in {
      gap: var(--s3);
    }
    .lead {
      margin-top: 0;
      font-size: 1rem;
    }
    .name {
      font-size: 1.25rem;
    }
    .at {
      min-height: 0;
    }
  }
</style>
