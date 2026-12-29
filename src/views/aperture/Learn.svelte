<script lang="ts">
  /*
   * An opening being learned: five steps at most, one at a time, each of a
   * few minutes. Its idea; its first moves, played by me; what the other
   * side answers most; the mistake to punish or to avoid; a game to try it
   * in. A step with nothing true to show is not there, and no step is
   * locked: any of them can be done, or done again.
   *
   * One level below, where they were: all its variations, my games with it,
   * and the same position three ways.
   */
  import { more } from '../../ui/more';
  import { untrack } from 'svelte';

  import { inDemo } from '../../lichess/who.svelte';
  import { ask } from '../../openings/ask.svelte';
  import { italianName } from '../../openings/catalogue';
  import { answersOf, courseAt, courseRest, doneOf, moveSaid, nextStep, slotOf, STEP_MINUTES, stepAbout, stepName, stepOfSlug, stepPromise, stepsOf, trapIsTheirs, type StepId } from '../../openings/course';
  import { courseBy, courses } from '../../openings/courses.svelte';
  import { total } from '../../openings/explorer';
  import { countMine, library } from '../../openings/library.svelte';
  import { COLOR_NAME, isMine, lineOf, type Color } from '../../openings/lines';
  import { cardRest, pathOf, positionAt, restOf } from '../../openings/route';
  import { markStep, place } from '../../openings/shelf';
  import { change, shelves } from '../../openings/shelf.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { hrefFor } from '../../ui/route';
  import { go } from '../../ui/router.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Study from './Study.svelte';
  import Trial from './Trial.svelte';

  interface Props {
    color: Color;
    /** The moves the address names: `e2e4-e7e5-g1f3-b8c6-f1c4`. */
    id: string;
    /** The step the address names, as it writes it (`mosse`); empty for the steps all together. */
    step: string;
    /** Inside a step: which answer, or which half of the mistake. */
    part: string;
  }
  let { color, id, step, part }: Props = $props();

  $effect(() => {
    void countMine().catch(() => {});
  });
  const book = $derived(courses.book);
  const ready = $derived(courses.ready);
  const course = $derived(book && ready ? courseAt(book, courses.ideas, color, id.split('-')) : null);
  const name = $derived(course?.name ?? '');
  /** The side the opening is learned with: the course's, whoever's game led here. */
  const side = $derived(course?.color ?? color);
  const sans = $derived(course ? (lineOf(course.ucis)?.sans ?? []) : []);

  /* ---------- what the other side answers: by my level where Lichess counts it, else by the masters ---------- */
  /** My side of the line up to my last move, as the explorer is asked. */
  const base = $derived.by(() => {
    if (!course) return '';
    let end = course.ucis.length;
    while (end > 0 && !isMine(end - 1, course.color)) end--;
    return course.ucis.slice(0, end).join('-');
  });
  let level = $state.raw<{ of: string; games: ReadonlyMap<string, number> } | null>(null);
  $effect(() => {
    const from = base;
    const mine = side;
    if (from === '') return;
    const cut = new AbortController();
    untrack(() => {
      void ask('level', mine, from.split('-'), { signal: cut.signal }).then(
        (answer) => {
          if (cut.signal.aborted || !answer || answer.moves.length === 0) return;
          level = { of: `${mine} ${from}`, games: new Map(answer.moves.map((move) => [move.uci, total(move)])) };
        },
        () => {},
      );
    });
    return () => cut.abort();
  });
  const byLevel = $derived(level && level.of === `${side} ${base}` ? level.games : null);
  const answers = $derived(book && course ? answersOf(book, course, null, byLevel) : []);

  /* ---------- the steps ---------- */
  const steps = $derived(course ? stepsOf(course, answers.length) : []);
  const done = $derived(course ? doneOf(shelves.now, name, steps) : []);
  const next = $derived(course ? nextStep(shelves.now, name, steps) : null);
  const current = $derived.by((): StepId | null => {
    const asked = stepOfSlug(step);
    return asked && steps.includes(asked) ? asked : null;
  });
  const home = $derived(course ? hrefFor('aperture', ...courseRest(course)) : hrefFor('aperture'));
  const hrefOf = (to: StepId, which = ''): string => (course ? hrefFor('aperture', ...courseRest(course, to), ...(which ? [which] : [])) : home);
  const numbered = (of: StepId): string => `Passo ${steps.indexOf(of) + 1} di ${steps.length}`;
  /** The step after one, in the order of the course. */
  const after = (of: StepId): StepId | null => steps[steps.indexOf(of) + 1] ?? null;
  const afterLabel = (of: StepId): string => {
    const to = after(of);
    return to && course ? `Avanti: ${stepName(course, to).charAt(0).toLowerCase()}${stepName(course, to).slice(1)}` : `Torna a ${course?.title ?? 'l’apertura'}`;
  };
  const afterHref = (of: StepId): string => {
    const to = after(of);
    return to ? hrefOf(to) : home;
  };

  /** The place of this course among my three, and what is there now. */
  const slot = $derived(course ? slotOf(course) : null);
  const inPlace = $derived(slot ? shelves.now.slots[slot] : undefined);
  const other = $derived(inPlace && inPlace !== name ? courseBy(inPlace) : null);
  function take(): void {
    const where = slot;
    if (where && name) change((shelf) => place(shelf, where, name));
  }
  /** A step is done: written down, and the course takes its place if nobody has it. */
  function mark(which: StepId): void {
    const where = slot;
    const of = name;
    if (!of) return;
    change((shelf) => {
      const marked = markStep(shelf, of, which);
      return where && marked.slots[where] === undefined ? place(marked, where, of) : marked;
    });
  }
  // Starting a step is choosing the opening: it takes its place, if the place is free.
  $effect(() => {
    if (!current || !slot || !name || !shelves.ready) return;
    untrack(() => {
      if (shelves.now.slots[slot] === undefined) take();
    });
  });

  /* ---------- the steps that are a line to look at and to play ---------- */
  const markIdea = (): void => {
    mark('idea');
    if (course) go('aperture', ...courseRest(course, after('idea') ?? undefined));
  };
  const markMoves = (): void => mark('moves');
  const markTrap = (): void => mark('trap');
  const markTry = (): void => mark('try');

  /** The answer the address names; the first one otherwise. */
  const answerAt = $derived(Math.max(0, answers.findIndex((answer) => answer.uci === part)));
  const answer = $derived(answers[answerAt] ?? null);
  const answerPly = $derived(answer ? base.split('-').filter(Boolean).length : 0);
  const answerSaid = $derived(answer ? moveSaid(answer.san, answerPly) : '');
  const lastAnswer = $derived(answerAt >= answers.length - 1);
  const markReplies = (): void => {
    if (lastAnswer) mark('replies');
  };

  /** The mistake, as lines to play: the one where it is made and punished, and the one with the move to play instead. */
  const trap = $derived(course?.idea?.trap ?? null);
  const theirs = $derived(course ? trapIsTheirs(course) : false);
  const trapLine = $derived(trap ? pathOf([...trap.line.split(' '), trap.wrong, ...trap.punish.split(' ')], 99).join('-') : '');
  const trapFrom = $derived(trap ? trap.line.split(' ').length + 1 : 1);
  const rightLine = $derived(trap?.right ? pathOf([...trap.line.split(' '), trap.right], 99).join('-') : '');
  const toRight = (): void => {
    if (course) go('aperture', ...courseRest(course, 'trap'), 'giusta');
  };
  const sawTrap = (): void => {
    mark('trap');
    if (course) go('aperture', ...courseRest(course, after('trap') ?? undefined));
  };

  /* ---------- the steps all together: the board shows the opening, from my side ---------- */
  $effect(() => {
    const board = stage.board;
    const shown = current === null ? course : null;
    if (!board || current !== null) return;
    untrack(() => {
      const { fen, last } = positionAt(shown?.ucis ?? []);
      board.host.setAttribute('aria-label', 'Scacchiera delle aperture');
      board.setOrientation(shown?.color ?? 'white');
      board.setPosition(fen, last);
      showLight({ type: 'ambient' });
    });
  });

  const mine = $derived(course ? library.mine.get(course.family.name) : undefined);
  const mineText = $derived.by(() => {
    if (!library.counted) return '';
    if (!mine || mine.games === 0) return 'nessuna ancora';
    return `${mine.games === 1 ? '1 giocata' : `${mine.games} giocate`}, ${mine.wins === 1 ? '1 vinta' : `${mine.wins} vinte`}`;
  });
</script>

{#if course && current === 'idea'}
  <Study color={side} line={course.ucis.join('-')} exact backHref={home} backLabel={course.title} title={stepName(course, 'idea')} over={numbered('idea')} family={name} idea={course.idea} onwatched={markIdea} watchLabel={after('idea') === 'moves' ? 'Tocca a me' : 'Avanti'} />
{:else if course && current === 'moves'}
  <Study color={side} line={course.ucis.join('-')} exact play teach backHref={home} backLabel={course.title} title={stepName(course, 'moves')} over={numbered('moves')} family={name} ondone={markMoves} nextLabel={afterLabel('moves')} nextHref={afterHref('moves')} />
{:else if course && current === 'replies' && answer}
  <Study
    color={side}
    line={answer.ucis.join('-')}
    exact
    teach
    from={answerPly + 1}
    backHref={home}
    backLabel={course.title}
    title={stepName(course, 'replies')}
    over={numbered('replies')}
    sub={`Risposta ${answerAt + 1} di ${answers.length}: ${answerSaid}, ${italianName(answer.opening)}`}
    note={`Qui l’avversario gioca ${answerSaid}. Guarda come continua, poi giocala tu.${byLevel ? ` È tra le risposte più giocate al tuo livello, secondo Lichess.${inDemo() ? ' Nella demo i numeri del tuo livello sono d’esempio.' : ''}` : ' È tra le risposte più giocate dai maestri, secondo Lichess.'}`}
    family={name}
    ondone={markReplies}
    nextLabel={lastAnswer ? afterLabel('replies') : 'La prossima risposta'}
    nextHref={lastAnswer ? afterHref('replies') : hrefOf('replies', answers[answerAt + 1]!.uci)}
  />
{:else if course && current === 'trap' && trap && theirs}
  <Study color={side} line={trapLine} exact loose teach from={trapFrom} backHref={home} backLabel={course.title} title={stepName(course, 'trap')} over={numbered('trap')} note={trap.say} family={name} ondone={markTrap} nextLabel={afterLabel('trap')} nextHref={afterHref('trap')} />
{:else if course && current === 'trap' && trap && part === 'giusta' && rightLine}
  <Study color={side} line={rightLine} exact loose play teach backHref={home} backLabel={course.title} title={stepName(course, 'trap')} over={numbered('trap')} sub="Ora gioca tu, senza cadere nell’errore" family={name} ondone={markTrap} nextLabel={afterLabel('trap')} nextHref={afterHref('trap')} />
{:else if course && current === 'trap' && trap}
  <Study
    color={trap.by}
    line={trapLine}
    exact
    loose
    from={trapFrom}
    backHref={home}
    backLabel={course.title}
    title={stepName(course, 'trap')}
    over={numbered('trap')}
    sub="Guarda che cosa succede"
    note={trap.say}
    family={name}
    onwatched={rightLine ? toRight : sawTrap}
    watchLabel={rightLine ? 'Tocca a me: gioca la mossa giusta' : 'Ho capito'}
  />
{:else if course && current === 'try'}
  <Trial color={side} line={course.ucis.join('-')} backHref={home} backLabel={course.title} over={numbered('try')} ondone={markTry} />
{:else}
  <section class="zone right learn" aria-label={course ? course.title : 'Un’apertura'} data-course={name} data-next={next ?? ''} data-steps={steps.join(' ')} data-done={done.join(' ')} in:zoneIn out:zoneOut>
    <a class="quiet back" href={hrefFor('aperture')}><Icon name="caret-left" />Le tue aperture</a>
    {#if course}
      <header>
        <h2 class="big" title={course.title}>{course.title}</h2>
        {#if course.idea}<p class="gist">{course.idea.gist}</p>{:else}<p class="gist soft">Giochi col {COLOR_NAME[course.color]}.</p>{/if}
      </header>

      <div class="cols" {@attach more}>
        <aside class="now" aria-label={next ? 'Il prossimo passo' : 'A che punto sei'}>
          {#if next}
            <p class="soft">{numbered(next)}, circa {STEP_MINUTES[next]} minuti</p>
            <h3>{stepName(course, next)}</h3>
            <p class="promise">{stepPromise(course, next)}</p>
            <a class="b primary start" href={hrefOf(next)} data-start={next}>{done.length === 0 ? 'Comincia' : 'Continua'}</a>
          {:else}
            <h3>Imparata</h3>
            <p class="promise">Le sue linee tornano da sole nel ripasso, a distanza crescente. Ogni passo si può rifare quando vuoi.</p>
            <a class="b start" href={hrefOf(steps.at(-1) ?? 'try')}>Giocane un’altra di prova</a>
          {/if}
          {#if slot && inPlace !== name}
            <button type="button" class="quiet take" onclick={take} data-take>
              <Icon name="plus" />{other ? `Mettila al posto di ${other.title}` : 'Mettila tra le tue aperture'}
            </button>
          {/if}
        </aside>

        <ol class="steps" aria-label="I passi">
          {#each steps as one, i (one)}
            <li class={{ done: done.includes(one), next: one === next }}>
              <a href={hrefOf(one)} data-step={one} aria-current={one === next ? 'step' : undefined}>
                <span class="dot wide" aria-hidden="true">{#if done.includes(one)}<Icon name="check" />{:else}{i + 1}{/if}</span>
                <span class="words">
                  <b>{stepName(course, one)}{#if done.includes(one)}<span class="sr-only">, fatto</span>{/if}</b>
                  <span class="soft">{stepAbout(course, one, sans, answers.length)}</span>
                </span>
              </a>
            </li>
          {/each}
        </ol>

        <ul class="below">
          {#if mineText}
            <li>
              <a href={hrefFor('aperture', ...cardRest(course.family.root.ucis))}><b>Nelle tue partite</b><span class="soft">{mineText}</span></a>
            </li>
          {/if}
          <li>
            <a href={hrefFor('aperture', ...cardRest(course.family.root.ucis))} data-variants><b>Tutte le varianti</b><span class="soft wide">{course.family.lines.length}</span></a>
          </li>
          <li>
            <a href={hrefFor('aperture', ...restOf(course.color, course.ucis))}><b>Io, il mio livello, i maestri</b><span class="soft">questa posizione</span></a>
          </li>
        </ul>
      </div>
    {:else if ready || library.failed}
      <header>
        <h2 class="big">{library.failed ? 'Il catalogo non è arrivato' : 'Qui non c’è un’apertura'}</h2>
        <p class="gist soft">{library.failed ? 'Ricarica la pagina per riprovare.' : 'Queste mosse non portano a un’apertura del catalogo.'}</p>
      </header>
      <a class="b primary start" href={hrefFor('aperture')}>Torna alle tue aperture</a>
    {/if}
  </section>
{/if}

<style>
  .learn {
    gap: var(--s4);
  }
  /* As tall as the row the same link stands in in Esplora: going from one screen to the next it does not move. */
  .back {
    align-self: flex-start;
    min-height: var(--hit);
  }
  .big {
    font-size: clamp(2rem, 2.1vw, 3.2rem);
    font-weight: 760;
    font-stretch: 122%;
    line-height: 1.02;
    letter-spacing: -0.035em;
    text-wrap: balance;
  }
  .gist {
    max-width: 62ch;
    margin-top: var(--s3);
    font-size: 1.12rem;
    line-height: 1.45;
    text-wrap: pretty;
  }
  .cols {
    display: grid;
    flex: 1 1 auto;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto;
    column-gap: clamp(1.4rem, 4cqw, 4rem);
    min-height: 0;
    margin-top: var(--s4);
  }
  .steps {
    grid-column: 1;
    grid-row: 1 / span 2;
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .steps a {
    display: grid;
    grid-template-columns: 2.9rem minmax(0, 1fr);
    gap: var(--s4);
    align-items: start;
    padding: 0.55rem 0;
    border-radius: var(--r-control);
    text-decoration: none;
  }
  /* The number of the step, and the line that joins it to the one after. */
  .dot {
    position: relative;
    display: grid;
    place-items: center;
    width: 2.9rem;
    height: 2.9rem;
    border-radius: 50%;
    background: var(--fill);
    color: var(--soft);
    font-size: 1rem;
    font-weight: 700;
  }
  li:not(:last-child) .dot::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    width: 2px;
    height: 1.4rem;
    margin-left: -1px;
    background: var(--fill-2);
  }
  li.done .dot {
    background: var(--board-dark);
    color: var(--on-dark, #fff);
  }
  li.next .dot {
    background: var(--board-light);
    color: var(--on-light);
  }
  .words {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
    padding-top: 0.3rem;
  }
  .words b {
    font-size: 1.15rem;
    font-weight: 640;
    line-height: 1.25;
  }
  li:not(.next, .done) .words b {
    color: var(--soft);
  }
  .steps a:hover .words b {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .words span {
    font-size: 0.97rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .now,
  .below {
    grid-column: 2;
    min-width: 0;
    padding-left: clamp(1rem, 2.6cqw, 2.6rem);
    border-left: 1px solid var(--line);
  }
  /* What to do now is first in the page, so that a key reaches it first; in a wide zone it stands to the right of the steps. */
  .now {
    grid-row: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s2);
  }
  .below {
    grid-row: 2;
  }
  h3 {
    font-size: clamp(1.4rem, 1.2vw, 1.75rem);
    font-weight: 700;
    font-stretch: 112%;
    line-height: 1.15;
    letter-spacing: -0.02em;
  }
  .promise {
    max-width: 44ch;
    margin-top: var(--s1);
    font-size: 1.05rem;
    line-height: 1.45;
    text-wrap: pretty;
  }
  .start {
    min-height: 4rem;
    margin-top: var(--s4);
    padding: 0 2.6rem;
    border-radius: var(--r-main);
    font-size: 1.2rem;
    font-weight: 680;
    font-stretch: 108%;
  }
  .below {
    margin: 0;
    padding-top: var(--s4);
    list-style: none;
  }
  .below a {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--s4);
    min-height: var(--hit);
    padding: 0.9rem 0;
    border-top: 1px solid var(--line);
    border-radius: 0;
    text-decoration: none;
  }
  .below a:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .below b {
    font-weight: 640;
  }
  .below span {
    text-align: right;
  }

  @container (max-width: 50rem) {
    /* One column: what to do now comes first, so that its button is in view without scrolling; then the steps, then what lies below. */
    .cols {
      display: flex;
      flex-direction: column;
      overflow-y: auto;
    }
    .now,
    .below {
      padding-left: 0;
      border-left: 0;
    }
    .now {
      flex: none;
      margin-bottom: var(--s4);
      padding-bottom: var(--s5);
      border-bottom: 1px solid var(--line);
    }
    .steps,
    .below {
      flex: none;
    }
    .below {
      margin-top: var(--s3);
    }
  }
</style>
