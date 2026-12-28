<script lang="ts">
  /*
   * The card of an opening: its name, the moves to step through, what my
   * games say about it, its ideas where there are sources for them, where I
   * am with it, and its named lines. "Studia questa linea" is the one large
   * action; the three ways through the position are one step away.
   */
  import { moveNumber, toItalian } from '../../board/notation';
  import { variationName, type Family, type Opening } from '../../openings/catalogue';
  import { mineSentence } from '../../openings/foryou';
  import { loadIdeas, sourceName, type Ideas } from '../../openings/ideas';
  import { gamesOf, library } from '../../openings/library.svelte';
  import { COLOR_NAME, movesText, type Color } from '../../openings/lines';
  import { restOf, studyRest, cardRest } from '../../openings/route';
  import { lineId, setStatus, STATUS_ONE, STATUSES, toggleMember, toggleStar, type Status } from '../../openings/shelf';
  import { change, shelves } from '../../openings/shelf.svelte';
  import { inDays, todayIs } from '../../train/schedule';
  import Icon from '../../ui/Icon.svelte';
  import { hrefFor } from '../../ui/route';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';

  interface Props {
    opening: Opening;
    family: Family;
    /** The side I look from, and would study with. */
    side: Color;
    /** How many moves of the line are on the board; -1 when the board shows moves made by hand. */
    step: number;
    /** The moves on the board, joined by spaces. */
    boardPath: string;
    /** Why "Per te" names this opening, if it does. */
    reason: string;
    onstep: (n: number) => void;
    onside: (side: Color) => void;
    /** Another line is being opened from here. */
    onpick: () => void;
  }
  let { opening, family, side, step, boardPath, reason, onstep, onside, onpick }: Props = $props();

  const english = $derived(family.italian === family.name ? '' : family.name);
  const variation = $derived(opening.variation === '' ? '' : variationName(opening));

  /* ---------- the ideas: fixed texts, with their sources ---------- */
  let ideas = $state.raw<Ideas | null>(null);
  $effect(() => {
    void loadIdeas().then(
      (loaded) => (ideas = loaded),
      () => {},
    );
  });
  const idea = $derived(ideas?.[family.name] ?? null);

  /* ---------- my games ---------- */
  const mine = $derived(library.mine.get(family.name));
  const games = $derived(gamesOf(family.name));
  const SHOWN = 4;
  const RESULT = { win: 'Vinta', loss: 'Persa', draw: 'Patta', none: 'Annullata' } as const;
  const when = (at: number): string => new Date(at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

  /* ---------- where I am with it ---------- */
  const status = $derived(shelves.now.status[family.name] ?? null);
  const starred = $derived(shelves.now.stars.includes(family.name));
  const setTo = (next: Status): void => change((shelf) => setStatus(shelf, family.name, status === next ? null : next));
  const groups = $derived(shelves.now.groups);
  /** The place of this line in the calendar, if I have studied it with this side. */
  const progress = $derived(shelves.now.progress[side][lineId(opening.ucis)] ?? null);
  const today = todayIs();

  /* ---------- its lines: only the ones in view are drawn ---------- */
  let vars = $state<HTMLElement | undefined>();
  let scrolled = $state(0);
  let tall = $state(0);
  const rem = $derived(stage.frame?.rem ?? 16);
  const rowHeight = $derived(rem * 3.5);
  const first = $derived(Math.max(0, Math.floor(scrolled / rowHeight) - 4));
  const count = $derived(Math.ceil((tall || 500) / rowHeight) + 8);
  const visible = $derived(family.lines.slice(first, first + count));
  $effect(() => {
    const el = vars;
    if (!el) return;
    const observer = new ResizeObserver(() => (tall = el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  });
  // The open line is brought into view when the card changes family.
  $effect(() => {
    const el = vars;
    const at = family.lines.indexOf(opening);
    if (!el || at < 0) return;
    const top = at * rowHeight;
    if (top < el.scrollTop || top + rowHeight > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, top - rowHeight);
  });
  function onVarsKey(e: KeyboardEvent): void {
    const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (delta === 0 || !vars) return;
    e.preventDefault();
    const links = [...vars.querySelectorAll<HTMLElement>('a')];
    const at = links.indexOf(document.activeElement as HTMLElement);
    links[Math.max(0, Math.min(links.length - 1, at + delta))]?.focus();
  }

  const SIDES: readonly { id: Color; name: string }[] = [
    { id: 'white', name: 'Col Bianco' },
    { id: 'black', name: 'Col Nero' },
  ];
  const path = $derived(boardPath === '' ? [] : boardPath.split(' '));
</script>

<article class="it" aria-labelledby="card-name" data-opening={opening.id} data-family={family.name} data-side={side}>
  <header>
    <h2 class="big" id="card-name" title={family.italian}>{family.italian}</h2>
    <p class="soft under">
      {#if variation}<b class="variation">{variation}</b>{/if}
      <span>{[english, opening.eco].filter(Boolean).join(' · ')}</span>
    </p>
  </header>

  <nav class="mv narrow" aria-label="Le mosse della linea">
    {#each opening.sans as san, i (i)}
      <button type="button" aria-current={step === i + 1 ? 'step' : undefined} onclick={() => onstep(i + 1)}>{i % 2 === 0 ? moveNumber(i + 1) : ''}{toItalian(san)}</button>
    {/each}
  </nav>

  <p class="why">
    {[reason, family.side === 'white' ? 'La sceglie il Bianco.' : 'È una risposta del Nero.', reason ? '' : mineSentence(mine)].filter(Boolean).join(' ')}
  </p>

  <div class="acts">
    <a class="b primary" href={hrefFor('aperture', ...studyRest(side, opening.ucis))}>Studia questa linea</a>
    <Segmented label="Con quale colore la giochi" options={SIDES} value={side} onchange={onside} />
  </div>
  {#if progress && progress.tries > 0}
    <p class="soft small">{progress.learned ? `Col ${COLOR_NAME[side]} questa linea la sai: non torna più da sola.` : `Col ${COLOR_NAME[side]} l’hai già studiata: torna ${inDays(progress.due, today)}.`}</p>
  {/if}

  <div class="where">
    <div class="status" role="group" aria-label="A che punto sei">
      <button type="button" class="fav" aria-pressed={starred} onclick={() => change((shelf) => toggleStar(shelf, family.name))}><Icon name="star" active={starred} />Preferita</button>
      {#each STATUSES as entry (entry)}
        <button type="button" aria-pressed={status === entry} onclick={() => setTo(entry)}>{STATUS_ONE[entry]}</button>
      {/each}
    </div>
    {#if groups.length > 0}
      <div class="status groups" role="group" aria-label="In quali gruppi sta">
        {#each groups as group (group.id)}
          <button type="button" aria-pressed={group.members.includes(family.name)} title={group.name} onclick={() => change((shelf) => toggleMember(shelf, group.id, family.name))}>{group.name}</button>
        {/each}
      </div>
    {/if}
    <a class="quiet ways" href={hrefFor('aperture', ...restOf(side, path))}><Icon name="git-fork" />Io, il mio livello, i maestri: questa posizione</a>
  </div>

  <div class="more">
    {#if idea}
      <section class="ideas" aria-label="Le idee">
        <p><b>Il Bianco.</b> {idea.white}</p>
        <p><b>Il Nero.</b> {idea.black}</p>
        {#if idea.error}<p><b>L’errore tipico.</b> {idea.error}</p>{/if}
        <p class="soft small">
          Così la descrivono
          {#each idea.sources as source, i (source)}{i > 0 ? (i === idea.sources.length - 1 ? ' e ' : ', ') : ' '}<a href={source} target="_blank" rel="noopener noreferrer">{sourceName(source)}{idea.sources.filter((other) => sourceName(other) === sourceName(source)).length > 1 ? ` (${idea.sources.filter((other) => sourceName(other) === sourceName(source)).indexOf(source) + 1})` : ''}</a>{/each}.
        </p>
      </section>
    {/if}

    {#if games.length > 0}
      <section class="games" aria-label="Le tue partite con questa apertura">
        <h3>Le tue partite <small class="wide soft">{games.length}</small></h3>
        <ul>
          {#each games.slice(0, SHOWN) as game (game.id)}
            <li>
              <a href={hrefFor('rivedi', game.id)}>
                <b title={game.opponent}>{game.opponent}</b>
                <span class="soft">{RESULT[game.result]} · col {COLOR_NAME[game.me]} · {when(game.at)}</span>
              </a>
            </li>
          {/each}
        </ul>
        {#if games.length > SHOWN}<p class="soft small">Le {SHOWN} più recenti di {games.length}.</p>{/if}
      </section>
    {/if}

    <section class="lines" aria-label="Le linee con un nome">
      <h3>Varianti <small class="wide soft">{family.lines.length}</small></h3>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <nav class="vars" aria-label="Varianti" bind:this={vars} onscroll={() => (scrolled = vars?.scrollTop ?? 0)} onkeydown={onVarsKey}>
        <div class="window" style:height="{family.lines.length * rowHeight}px">
          {#each visible as line, i (line.id)}
            <a href={hrefFor('aperture', ...cardRest(line.ucis))} aria-current={line.id === opening.id ? 'true' : undefined} style:transform="translateY({(first + i) * rowHeight}px)" onclick={onpick}>
              <b title={variationName(line)}>{variationName(line)}</b>
              <span class="soft narrow" title={movesText(line.sans)}>{movesText(line.sans)}</span>
            </a>
          {/each}
        </div>
      </nav>
    </section>
  </div>
</article>

<style>
  .it {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    container-type: inline-size;
  }
  .big {
    display: -webkit-box;
    overflow: hidden;
    font-size: clamp(1.9rem, 2.35vw, 3.3rem);
    font-weight: 720;
    font-stretch: 118%;
    line-height: 1.04;
    letter-spacing: -0.03em;
    text-wrap: balance;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  .under {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.8rem;
    margin-top: var(--s2);
    font-size: 1.05rem;
    line-height: 1.4;
  }
  .variation {
    color: var(--ink);
    font-weight: 620;
  }
  .mv {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.5rem;
    margin: var(--s3) 0;
    font-size: 1.2rem;
  }
  .mv button {
    min-height: 2rem;
    padding: 0.1rem 0.15rem;
    border-radius: 0.35rem;
    color: var(--soft);
  }
  .mv button:hover,
  .mv [aria-current] {
    color: var(--ink);
  }
  .mv [aria-current] {
    font-weight: 700;
  }
  .why {
    max-width: 46ch;
    margin: 0 0 var(--s4);
    font-size: 1.12rem;
    line-height: 1.5;
    text-wrap: pretty;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s3);
  }
  .acts .primary {
    min-height: 3.6rem;
    padding: 0 1.6rem;
    border-radius: var(--r-main);
    font-size: 1.15rem;
    font-weight: 680;
    font-stretch: 108%;
  }
  .small {
    margin-top: var(--s2);
    font-size: max(13px, 0.9rem);
    line-height: 1.4;
  }
  .where {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s2);
    margin-top: var(--s4);
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .status .fav {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
  }
  .status button {
    overflow: hidden;
    max-width: 16rem;
    min-height: max(34px, 2.3rem);
    padding: 0 0.95rem;
    border-radius: 0.7rem;
    background: var(--fill);
    color: var(--soft);
    font-weight: 560;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status button:hover {
    background: var(--fill-2);
    color: var(--ink);
  }
  .status [aria-pressed='true'],
  .status [aria-pressed='true']:hover {
    background: var(--board-light);
    color: var(--on-light);
  }
  .ways {
    min-height: 2.4rem;
  }

  /* What is longer than the screen scrolls here, and only here. */
  .more {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: var(--s4);
    min-height: 0;
    margin-top: var(--s3);
    padding-top: var(--s3);
    overflow-y: auto;
    border-top: 1px solid var(--line);
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .ideas {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    max-width: 54ch;
    font-size: 1.02rem;
    line-height: 1.45;
    text-wrap: pretty;
  }
  .ideas .small {
    margin-top: 0;
  }
  .ideas a {
    color: inherit;
    text-underline-offset: 0.2em;
  }
  .ideas a:hover {
    color: var(--ink);
  }
  h3 {
    margin-bottom: var(--s1);
    font-size: 1.1rem;
    font-weight: 640;
  }
  h3 small {
    margin-left: 0.3rem;
    font-size: max(13px, 0.86rem);
    font-weight: 500;
  }
  .games ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .games li a {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s3);
    min-height: 2.6rem;
    padding: 0.45rem 0.3rem;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    text-decoration: none;
  }
  .games li a:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .games b {
    overflow: hidden;
    max-width: 100%;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .games .soft {
    font-size: 0.95rem;
  }
  .lines {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    min-height: 13rem;
  }
  .vars {
    position: relative;
    flex: 1 1 0;
    min-height: 10rem;
    overflow-y: auto;
    border-top: 1px solid var(--line);
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .window {
    position: relative;
  }
  .vars a {
    position: absolute;
    inset: 0 0 auto;
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 3.5rem;
    padding: 0 0.3rem;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    text-decoration: none;
  }
  .vars a:hover {
    background: color-mix(in oklab, var(--ink), transparent 97%);
  }
  .vars [aria-current] {
    background: var(--fill);
  }
  .vars b,
  .vars span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vars b {
    font-weight: 560;
    line-height: 1.35;
  }
  .vars span {
    font-size: 1rem;
  }

  @container (max-width: 24rem) {
    .big {
      font-size: 1.9rem;
    }
  }
  /* The page scrolls: the variations have a height of their own. */
  :global(.narrow-layout) .more {
    flex: none;
    overflow: visible;
  }
  :global(.narrow-layout) .vars {
    flex: none;
    height: 50vh;
  }
</style>
