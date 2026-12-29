<script lang="ts">
  /*
   * The bar: narrow, icon above and name below. The highlight slides from one
   * section to the next. Sections not built yet stay in their place, switched off.
   */
  import { auth, logout } from '../lichess/auth.svelte';
  import { allowed } from '../play/assistance.svelte';
  import { play } from '../play/session.svelte';
  import { toggleFullscreen } from './actions';
  import Icon from './Icon.svelte';
  import { notify } from './notice.svelte';
  import { hrefFor } from './route';
  import { route } from './router.svelte';
  import { SECTIONS } from './sections';
  import { stage } from './stage.svelte';
  import { dueLines as dueLinesOf } from '../openings/shelf';
  import { openShelf, shelves } from '../openings/shelf.svelte';
  import { dueOnes, training } from '../train/store.svelte';

  let { onsearch }: { onsearch: () => void } = $props();

  let fullscreen = $state(false);

  // Leaving takes two presses, like resigning: the first one only asks.
  let leaving = $state(false);
  let leavingTimer: ReturnType<typeof setTimeout> | undefined;
  function askLogout(): void {
    clearTimeout(leavingTimer);
    if (leaving) {
      leaving = false;
      void logout().then((unsaid) => {
        // Out of this browser in any case; whether Lichess knows is another matter, and it is said.
        if (unsaid) notify('Sei uscito da questo browser. Lichess però non l’ha confermato: là l’accesso resta valido finché non lo togli dalle sue impostazioni, alla voce «Sicurezza».', 9000);
      });
      return;
    }
    leaving = true;
    leavingTimer = setTimeout(() => (leaving = false), 4000);
  }
  $effect(() => () => clearTimeout(leavingTimer));
  const view = $derived(route.current.view);
  /** A game is going on: the bar says so from every section, and when it is our turn. */
  const game = $derived(play.game && !play.game.ending ? play.game : null);
  const myTurn = $derived(game !== null && game.turn === game.me);
  /**
   * Exercises that are due today: a mark on Allenati, and nothing more (no
   * number, no notification). Not while a game is being played.
   */
  const dueErrors = $derived(allowed('review') ? dueOnes(training.list, training.today).length : 0);
  /** The lines of the openings that come back today share the calendar, and the mark. */
  const dueLines = $derived(allowed('openings') && shelves.ready ? dueLinesOf(shelves.now, training.today).length : 0);
  const due = $derived(dueErrors + dueLines);
  const dueText = $derived(
    [dueErrors > 0 ? (dueErrors === 1 ? 'una posizione torna oggi' : `${dueErrors} posizioni tornano oggi`) : '', dueLines > 0 ? (dueLines === 1 ? 'una linea di apertura torna oggi' : `${dueLines} linee di apertura tornano oggi`) : '']
      .filter(Boolean)
      .join(', '),
  );
  $effect(() => {
    void openShelf();
  });
  let list: HTMLUListElement;
  let marker = $state({ y: 0, height: 0, shown: false });

  $effect(() => {
    const current = view;
    // Sizes change with the window: measure again when the frame does.
    void stage.frame;
    const item = list.querySelector<HTMLElement>(`[data-id="${current}"]`);
    // Outside the sections (Crediti) the highlight fades where it stands.
    if (item) marker = { y: item.offsetTop, height: item.offsetHeight, shown: true };
    else marker.shown = false;
  });
</script>

<svelte:document onfullscreenchange={() => (fullscreen = !!document.fullscreenElement)} />

<nav aria-label="Sezioni">
  <ul bind:this={list}>
    <li class={['marker', { shown: marker.shown }]} aria-hidden="true" style:height="{marker.height}px" style:transform="translateY({marker.y}px)"></li>
    {#each SECTIONS as section (section.id)}
      <li data-id={section.id}>
        {#if section.ready}
          <a
            href={hrefFor(section.id)}
            aria-current={view === section.id ? 'page' : undefined}
            class={{ playing: section.id === 'gioca' && game !== null, turn: section.id === 'gioca' && myTurn, due: section.id === 'allenati' && due > 0 }}
            data-due={section.id === 'allenati' && due > 0 ? due : undefined}
          >
            <Icon name={section.icon} active={view === section.id} />
            {section.label}
            {#if section.id === 'allenati' && due > 0}
              <span class="sr-only">, {dueText}</span>
            {/if}
            {#if section.id === 'gioca' && game}
              <span class={['live', { turn: myTurn }]}>{myTurn ? 'Tocca a te' : 'In partita'}</span>
            {/if}
          </a>
        {:else}
          <!-- A link without a destination: announced as unavailable, skipped by Tab. -->
          <span class="off" role="link" aria-disabled="true" title="Non ancora disponibile">
            <Icon name={section.icon} />
            {section.label}
          </span>
        {/if}
      </li>
    {/each}
  </ul>
  <div class="foot">
    <button type="button" onclick={onsearch} aria-keyshortcuts="Control+K" title="Ctrl K">
      <Icon name="magnifying-glass" />
      Cerca
    </button>
    <button type="button" onclick={toggleFullscreen} aria-keyshortcuts="F" aria-pressed={fullscreen}>
      <Icon name={fullscreen ? 'corners-in' : 'corners-out'} />
      Schermo intero
    </button>
    {#if auth.me}
      <button type="button" class="account" data-name disabled={auth.leaving} onclick={askLogout} aria-live="polite" title="{auth.me.username}: esci da Lichess">
        <Icon name="user-circle" active={leaving || auth.leaving} />
        <span>{auth.leaving ? 'Esco…' : leaving ? 'Esci?' : auth.me.username}</span>
      </button>
    {/if}
  </div>
</nav>

<style>
  nav {
    position: fixed;
    z-index: 20;
    inset: 0 auto 0 0;
    display: flex;
    flex-direction: column;
    width: var(--rail);
    padding: 1.1rem 0.5rem;
  }
  ul {
    position: relative;
  }
  a,
  .off,
  button {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 0.25rem;
    width: 100%;
    padding: 0.7rem 0 0.6rem;
    border-radius: 0.9rem;
    color: var(--soft);
    font-size: max(13px, 0.76rem);
    font-weight: 540;
    line-height: 1.2;
    text-align: center;
    text-decoration: none;
  }
  a[href]:hover,
  button:hover,
  a[aria-current='page'] {
    color: var(--ink);
  }
  .off {
    opacity: 0.42;
    cursor: default;
  }
  .marker {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    border-radius: 0.9rem;
    background: var(--fill-2);
    opacity: 0;
    transition:
      transform 0.42s var(--out),
      opacity var(--quick);
  }
  .marker.shown {
    opacity: 1;
  }
  /* A game goes on: said under Gioca, from every section. Stronger when it is our turn. */
  .live {
    color: var(--ink);
    white-space: nowrap;
  }
  .live.turn {
    font-weight: 700;
  }
  /* On a laptop the bar is narrower and its words are already at their smallest: «Tocca a te» keeps air at its sides. */
  @media (max-width: 1700px) {
    .live {
      font-stretch: 88%;
    }
  }
  /* The dot sits on the corner of the icon, where a glance finds it. */
  .playing::after,
  .due::after {
    content: '';
    position: absolute;
    top: 0.55rem;
    left: calc(50% + 0.55rem);
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--soft);
  }
  .playing.turn::after,
  .due::after {
    background: var(--board-light);
  }
  .foot {
    display: grid;
    margin-top: auto;
  }
  /* A long name is cut, never wrapped: the bar keeps its rhythm. */
  .account span {
    overflow: hidden;
    max-width: 100%;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /*
   * A low window (a laptop with the bars of the browser): the bar keeps every entry and its
   * label, and the air between them gives way. Lower still, it scrolls rather than cut the last one.
   */
  @media (max-height: 640px) {
    nav {
      padding-block: 0.6rem;
      overflow-y: auto;
      scrollbar-width: none;
    }
    a,
    .off,
    button {
      padding: 0.48rem 0 0.4rem;
    }
  }
  @media (max-height: 540px) {
    nav {
      padding-block: 0.3rem;
    }
    a,
    .off,
    button {
      gap: 0.1rem;
      padding: 0.3rem 0 0.26rem;
    }
  }

  /* Narrow windows: the bar lies at the bottom and keeps only the sections. */
  :global(.narrow-layout) nav {
    inset: auto 0 0;
    flex-direction: row;
    width: auto;
    padding: 0.3rem 0.3rem calc(0.3rem + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--line);
    background: var(--floor);
  }
  /* At the bottom of a phone there is room for the dot only; the words stay for screen readers. */
  :global(.narrow-layout) .live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  :global(.narrow-layout) ul {
    display: flex;
    flex: 1;
  }
  :global(.narrow-layout) li {
    flex: 1 1 0;
  }
  :global(.narrow-layout) .marker,
  :global(.narrow-layout) .foot {
    display: none;
  }
  :global(.narrow-layout) a[aria-current='page'] {
    background: var(--fill-2);
  }
</style>
