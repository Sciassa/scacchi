<script lang="ts">
  /*
   * What to do today: one proposal, about ten minutes, and a button. The
   * board shows the first position, as it is, without a word. Below, more
   * quietly, the other ways in; further away, in large shapes, what comes
   * back in the next days and where the puzzles go worse.
   */
  import { INITIAL_FEN } from 'chessops/fen';
  import { untrack } from 'svelte';

  import { inDemo } from '../../lichess/who.svelte';
  import { dueLines } from '../../openings/shelf';
  import { openShelf, shelves } from '../../openings/shelf.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import { allGames, archive } from '../../review/archive.svelte';
  import { endingsOf, FAMOUS } from '../../train/endings';
  import { itemsFor } from '../../train/run.svelte';
  import { dateOf } from '../../train/schedule';
  import { about, planSession } from '../../train/session';
  import { waiting } from '../../train/shots';
  import { dueOnes, learnedOnes, newOnes, training } from '../../train/store.svelte';
  import { flush, prepare, puzzlesAllowed, ready, setRated, supply } from '../../train/supply.svelte';
  import { ENOUGH } from '../../train/weak';
  import { showLight } from '../../ui/light.svelte';
  import Permission from '../../ui/Permission.svelte';
  import { hrefFor } from '../../ui/route';
  import { more } from '../../ui/more';
  import { stage } from '../../ui/stage.svelte';
  import Switch from '../../ui/Switch.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  // The puzzles before they are needed, and the results that were waiting.
  $effect(() => {
    void prepare();
    void flush();
  });

  const withPuzzles = $derived(puzzlesAllowed() && supply.state !== 'permission');
  const plan = $derived(planSession(training.list, training.today, withPuzzles));
  /** Puzzles that are really here, once Lichess has answered. */
  const puzzles = $derived(supply.state === 'ready' || ready().length > 0 ? Math.min(plan.puzzles, ready().length) : supply.state === 'loading' || supply.state === 'idle' ? plan.puzzles : 0);
  const size = $derived(plan.due.length + plan.fresh.length + puzzles);
  const due = $derived(dueOnes(training.list, training.today).length);
  const fresh = $derived(newOnes(training.list).length);
  const learned = $derived(learnedOnes(training.list).length);
  /** The lines of the openings that come back today: they share the calendar of the errors. */
  $effect(() => {
    void openShelf();
  });
  const lines = $derived(allowed('openings') && shelves.ready ? dueLines(shelves.now, training.today).length : 0);
  const linesText = $derived(lines === 1 ? '1 linea di apertura' : `${lines} linee di apertura`);
  /** No games in this browser yet, and they are on their way or held back: not the same as nothing to do. */
  const reading = $derived(training.list.length === 0 && archive.list.length === 0 && (archive.importing || archive.problem === 'rate' || archive.problem === 'offline'));

  /* ---------- the board: the first position of today ---------- */
  const first = $derived(training.ready ? (itemsFor('sessione')[0] ?? null) : null);
  $effect(() => {
    const board = stage.board;
    const shot = first ? waiting(first) : null;
    if (!board) return;
    untrack(() => {
      board.host.setAttribute('aria-label', shot ? 'Scacchiera: la prima posizione di oggi' : 'Scacchiera');
      board.setOrientation(shot?.orientation ?? 'white');
      board.setPosition(shot?.fen ?? INITIAL_FEN);
      showLight({ type: 'ambient' });
    });
  });

  /* ---------- what comes back ---------- */
  const DAYS = 7;
  const DAY = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  const week = $derived.by(() => {
    const today = training.today;
    const counts = Array.from({ length: DAYS }, (_, i) => ({ day: today + i, count: 0 }));
    for (const exercise of training.list) {
      if (exercise.learned || exercise.tries === 0) continue;
      const slot = Math.max(0, exercise.due - today);
      if (slot < DAYS) counts[slot]!.count++;
    }
    if (allowed('openings')) {
      for (const color of ['white', 'black'] as const) {
        for (const progress of Object.values(shelves.now.progress[color])) {
          if (progress.learned || progress.tries === 0) continue;
          const slot = Math.max(0, progress.due - today);
          if (slot < DAYS) counts[slot]!.count++;
        }
      }
    }
    const most = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c, i) => ({ ...c, share: c.count / most, name: i === 0 ? 'oggi' : DAY[dateOf(c.day).getDay()]!, full: i === 0 ? 'oggi' : i === 1 ? 'domani' : dateOf(c.day).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) }));
  });
  const coming = $derived(week.reduce((sum, d) => sum + d.count, 0));

  /* ---------- the endings of my games, counted ---------- */
  let endings = $state(0);
  $effect(() => {
    void archive.list.length;
    let current = true;
    void allGames().then((games) => {
      if (current) endings = endingsOf(games).length;
    });
    return () => (current = false);
  });
  const analysed = $derived(archive.list.filter((game) => game.analysed).length);
</script>

<section class="zone right today" aria-labelledby="today-title" data-today={training.ready ? 'ready' : 'loading'} data-puzzles={supply.state} in:zoneIn out:zoneOut>
  <div class="proposal" {@attach more}>
    <p class="soft over">Oggi</p>
    {#if !training.ready}
      <p id="today-title" class="huge wide" aria-label="Preparo la sessione">&nbsp;</p>
      <p class="how">&nbsp;</p>
    {:else if size > 0}
      <h2 id="today-title" class="huge wide">{size} <span>{size === 1 ? 'posizione' : 'posizioni'}</span></h2>
      <p class="how">
        {about(size)}:
        {[
          plan.due.length > 0 ? (plan.due.length === 1 ? '1 errore che torna' : `${plan.due.length} errori che tornano`) : '',
          plan.fresh.length > 0 ? (plan.fresh.length === 1 ? '1 errore nuovo' : `${plan.fresh.length} errori nuovi`) : '',
          puzzles > 0 ? (puzzles === 1 ? '1 puzzle di Lichess' : `${puzzles} puzzle di Lichess`) : '',
        ]
          .filter(Boolean)
          .join(', ')}.{lines > 0 ? ` Poi ${linesText}.` : ''}
      </p>
    {:else if reading}
      <h2 id="today-title" class="huge">Un momento.</h2>
      <p class="how">
        {#if archive.problem === 'rate' || supply.state === 'rate'}
          Troppe richieste: Lichess chiede una pausa di un minuto. Poi leggo le tue partite, da solo.
        {:else if archive.problem === 'offline'}
          Lichess non risponde: le tue partite non sono ancora qui. Riprovo da solo.
        {:else}
          Leggo le tue partite da Lichess: gli esercizi nascono dai tuoi errori.
        {/if}
      </p>
    {:else if lines > 0}
      <h2 id="today-title" class="huge">{lines === 1 ? 'Torna una linea.' : `Tornano ${lines} linee.`}</h2>
      <p class="how">Nessun errore in scadenza{withPuzzles ? ' e nessun puzzle pronto' : ''}. Le linee di apertura che hai studiato le rigiochi tu: l’avversario risponde da solo.</p>
    {:else}
      <h2 id="today-title" class="huge">Per oggi è tutto.</h2>
      <p class="how">Nessun errore in scadenza{withPuzzles ? ' e nessun puzzle pronto' : ''}. I prossimi arrivano dalle partite che giochi.</p>
    {/if}

    {#if size > 0}
      <a class="b primary main" href={hrefFor('allenati', 'sessione')}>Comincia</a>
    {:else if training.ready && !reading && lines > 0}
      <a class="b primary main" href={hrefFor('aperture', 'ripasso')}>Ripassa</a>
    {:else if training.ready}
      <a class="b primary main" href={hrefFor('gioca')}>Gioca</a>
    {:else}
      <span class="b primary main" aria-hidden="true">&nbsp;</span>
    {/if}

    <nav class="ways" aria-label="Solo una cosa">
      <a href={hrefFor('allenati', 'errori')} aria-disabled={due + fresh === 0} class={{ off: due + fresh === 0 }}>
        <b>I miei errori</b>
        <span class="soft">{due} in scadenza · {fresh} {fresh === 1 ? 'nuovo' : 'nuovi'}{learned > 0 ? ` · ${learned} ${learned === 1 ? 'imparato' : 'imparati'}` : ''}</span>
      </a>
      {#if allowed('openings')}
        <a href={lines > 0 ? hrefFor('aperture', 'ripasso') : hrefFor('aperture')} data-lines={lines}>
          <b>Le mie aperture</b>
          <span class="soft">{lines > 0 ? `${lines === 1 ? '1 linea torna' : `${lines} linee tornano`} oggi` : 'nessuna linea in scadenza: impara un’apertura, un passo alla volta'}</span>
        </a>
      {/if}
      <a href={hrefFor('allenati', 'puzzle')} aria-disabled={!withPuzzles} class={{ off: !withPuzzles }}>
        <b>Puzzle di Lichess</b>
        <span class="soft">
          {#if !withPuzzles}serve un permesso in più{:else if supply.state === 'offline'}Lichess non risponde{:else if supply.state === 'rate'}Lichess chiede una pausa di un minuto{:else if supply.weak}sui temi dove rendi meno{:else if supply.state === 'ready'}di tutti i temi{:else}li chiedo a Lichess…{/if}
        </span>
      </a>
      <a href={hrefFor('allenati', 'finali')} aria-disabled={!allowed('tablebase')} class={{ off: !allowed('tablebase') }}>
        <b>Finali perfetti</b>
        <span class="soft">{#if allowed('tablebase')}{FAMOUS.length} celebri{endings > 0 ? ` · ${endings} dalle tue partite` : ''}{:else}chiusi finché giochi per corrispondenza{/if}</span>
      </a>
      <a href={hrefFor('allenati', 'tempo')}>
        <b>Dove perdo tempo</b>
        <span class="soft">{analysed} {analysed === 1 ? 'partita analizzata' : 'partite analizzate'}</span>
      </a>
    </nav>

    {#if !withPuzzles}
      <Permission>Per i puzzle di Lichess serve un permesso in più: leggere i tuoi puzzle e registrarne i risultati.</Permission>
    {:else}
      <div class="rated">
        <Switch checked={supply.rated} onchange={setRated}>I puzzle contano sul mio punteggio</Switch>
        <p class="soft">
          {#if supply.rating !== null}Punteggio puzzle su Lichess: <span class="wide">{supply.rating}</span>.{/if}
          {#if supply.waiting > 0}{supply.waiting === 1 ? 'Un risultato aspetta' : `${supply.waiting} risultati aspettano`} la rete.{/if}
        </p>
      </div>
    {/if}
  </div>

  <div class="ahead">
    <figure class="week">
      <figcaption class="ask">Cosa torna nei prossimi giorni?</figcaption>
      <ol class={{ flat: coming === 0 }}>
        {#each week as slot (slot.day)}
          <li>
            <b class="wide">{slot.count > 0 ? slot.count : ''}</b>
            <i style:transform="scaleY({slot.count > 0 ? Math.max(0.06, slot.share) : 0.02})" class={{ none: slot.count === 0 }}></i>
            <span class="soft" title={slot.full}>{slot.name}</span>
          </li>
        {/each}
      </ol>
      {#if coming === 0}
        <p class="soft empty">
          {#if training.list.length === 0}
            Ancora nessun errore da allenare. Nascono dalle partite analizzate: l’analisi parte da sola quando ne apri una in Rivedi.
          {:else}
            Nei prossimi sette giorni non torna niente. Gli errori nuovi entrano nel calendario la prima volta che li provi.
          {/if}
        </p>
      {/if}
    </figure>

    {#if withPuzzles && (supply.weakest.length > 0 || supply.state === 'ready')}
      <figure class="themes">
        <figcaption class="ask">Dove rendi meno nei puzzle?</figcaption>
        {#if supply.weakest.length > 0}
          <ul>
            {#each supply.weakest as theme (theme.key)}
              <li>
                <span class="name">{theme.name}</span>
                <span class="bar"><i style:transform="scaleX({theme.firstWins / theme.nb})"></i></span>
                <span class="soft">{theme.firstWins} su {theme.nb} al primo colpo</span>
              </li>
            {/each}
          </ul>
          <p class="soft note">{inDemo() ? 'Dal riepilogo di Lichess degli ultimi 30 giorni. Nella demo sono numeri d’esempio.' : 'Dal riepilogo di Lichess degli ultimi 30 giorni.'}</p>
        {:else}
          <p class="soft">
            Negli ultimi 30 giorni Lichess conta {supply.attempts} tuoi puzzle: servono almeno {ENOUGH} tentativi su un tema. Per ora arrivano di tutti i temi.
          </p>
        {/if}
      </figure>
    {/if}
  </div>
</section>

<style>
  .today {
    flex-direction: row;
    gap: clamp(1.5rem, 6cqw, 5.5rem);
  }
  /*
   * In the middle of the zone when it fits; when the window is low it starts from the top and
   * scrolls (`safe`: a content taller than its box is never centred and cut at both ends).
   */
  .proposal {
    display: flex;
    flex: 0 1 27rem;
    flex-direction: column;
    justify-content: safe center;
    gap: var(--s3);
    min-width: min(100%, 18rem);
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  .proposal > :global(*) {
    flex: none;
  }
  .over {
    font-size: 1.2rem;
  }
  .huge {
    font-size: clamp(2.4rem, 11cqw, 4.6rem);
    font-weight: 740;
    line-height: 0.98;
    text-wrap: balance;
  }
  .huge.wide {
    font-size: clamp(4rem, 20cqw, 8.4rem);
  }
  .huge span {
    display: block;
    font-size: 0.3em;
    font-stretch: 100%;
    letter-spacing: 0;
    font-weight: 620;
    line-height: 1.2;
  }
  .how {
    max-width: 34ch;
    font-size: 1.15rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .b.main {
    margin: var(--s3) 0 var(--s4);
  }
  .ways {
    display: flex;
    flex-direction: column;
  }
  .ways a {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s4);
    min-height: var(--hit);
    padding: 0.55rem 0;
    border-top: 1px solid var(--line);
    text-decoration: none;
  }
  .ways a:last-child {
    border-bottom: 1px solid var(--line);
  }
  .ways b {
    font-size: 1.12rem;
    font-weight: 620;
  }
  .ways a:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .ways .off {
    pointer-events: none;
  }
  .ways .off b {
    color: var(--soft);
  }
  .rated {
    display: flex;
    flex-direction: column;
    gap: var(--s1);
    margin-top: var(--s3);
  }

  /* Far from the board: shapes, large. */
  .ahead {
    display: flex;
    flex: 1 1 22rem;
    flex-direction: column;
    justify-content: center;
    gap: clamp(2rem, 7vh, 5rem);
    min-width: 0;
    max-width: 46rem;
    container-type: inline-size;
  }
  figure {
    display: flex;
    flex-direction: column;
    gap: var(--s4);
    margin: 0;
  }
  .week ol {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: clamp(0.25rem, 1.6cqw, 1.2rem);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .week li {
    display: grid;
    grid-template-rows: 2.2rem clamp(5rem, 20vh, 13rem) auto;
    gap: var(--s2);
    text-align: center;
  }
  /* Nothing comes back: the days stay, the empty height does not. */
  .week ol.flat li {
    grid-template-rows: 0 0.6rem auto;
  }
  .week b {
    align-self: end;
    font-size: clamp(1.1rem, 4.4cqw, 2rem);
    font-weight: 700;
  }
  .week i {
    border-radius: 0.5rem 0.5rem 0 0;
    background: var(--board-light);
    transform-origin: bottom;
  }
  .week i.none {
    background: var(--ink);
    opacity: 0.2;
  }
  .empty {
    max-width: 38ch;
    font-size: 1.2rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .week span {
    font-size: max(13px, 0.95rem);
    white-space: nowrap;
  }
  .themes ul {
    display: grid;
    grid-template-columns: auto minmax(4rem, 1fr) auto;
    gap: var(--s3) var(--s4);
    align-items: center;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .themes li {
    display: contents;
  }
  .name {
    font-size: 1.2rem;
    font-weight: 600;
  }
  .bar {
    height: 0.7rem;
    overflow: hidden;
    border-radius: 0.35rem;
    background: var(--fill);
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--board-light);
    transform-origin: left;
  }
  .note {
    font-size: max(13px, 0.92rem);
  }
  @container (max-width: 26rem) {
    .themes ul {
      grid-template-columns: 1fr;
      gap: var(--s1);
    }
    .themes li {
      display: grid;
      gap: 0.2rem;
      margin-bottom: var(--s3);
    }
  }
  /* A docked window: the proposal stays, the shapes leave. */
  @container (max-width: 44rem) {
    .ahead {
      display: none;
    }
  }
  :global(.narrow-layout) .today {
    flex-direction: column;
  }
  :global(.narrow-layout) .ahead {
    display: flex;
  }

  /* A low window (a laptop, with the bars of the browser): the number gives way, then the air, so that the main action stays in view. */
  @media (max-height: 800px) {
    .proposal {
      gap: var(--s2);
    }
    .huge.wide {
      font-size: clamp(3rem, 12vh, 5.6rem);
    }
    .how {
      font-size: 1.05rem;
    }
    .b.main {
      margin: var(--s2) 0 var(--s3);
    }
    .ways a {
      min-height: 2.5rem;
      padding: 0.35rem 0;
    }
  }
</style>
