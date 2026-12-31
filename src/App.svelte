<script lang="ts">
  import { whyNot } from './lichess/why';
  import { inDemo, who } from './lichess/who.svelte';
  import { card, openProfile } from './profile/card.svelte';
  import { learnRest, pathOf } from './openings/route';
  import { allowed } from './play/assistance.svelte';
  import { lobby } from './play/lobby.svelte';
  import { play } from './play/session.svelte';
  import { tabState } from './play/tab';
  import { gameById, shown } from './review/archive.svelte';
  import { prefs } from './store/prefs.svelte';
  import { isTyping, toggleFullscreen } from './ui/actions';
  import CommandPalette from './ui/CommandPalette.svelte';
  import type { Command, Shelf } from './ui/commands';
  import { foundGames, foundOpenings, foundOpponents, type Found } from './ui/finder';
  import Fps from './ui/Fps.svelte';
  import { fpsRequested } from './ui/fps';
  import { arrangementOf } from './ui/frame';
  import Light from './ui/Light.svelte';
  import Notice from './ui/Notice.svelte';
  import { clearNotice, notify } from './ui/notice.svelte';
  import Profile from './ui/Profile.svelte';
  import Rail from './ui/Rail.svelte';
  import { go, route } from './ui/router.svelte';
  import { sectionById, SECTIONS } from './ui/sections';
  import Shortcuts from './ui/Shortcuts.svelte';
  import Stage from './ui/Stage.svelte';
  import Allenati from './views/allenati/Allenati.svelte';
  import Analisi from './views/analisi/Analisi.svelte';
  import Aperture from './views/aperture/Aperture.svelte';
  import Osserva from './views/osserva/Osserva.svelte';
  import Aspetto from './views/aspetto/Aspetto.svelte';
  import Crediti from './views/crediti/Crediti.svelte';
  import Gioca from './views/gioca/Gioca.svelte';
  import Rivedi from './views/rivedi/Rivedi.svelte';

  let paletteOpen = $state(false);
  let shortcutsOpen = $state(false);
  const fps = fpsRequested(location.search);

  const view = $derived(route.current.view);
  const section = $derived(sectionById(view));
  /** Sections that can be opened, in the order of their number keys. */
  const open = SECTIONS.filter((s) => s.ready);

  // The tab says when a game is found and when it is the player's turn: it is
  // seen also from another window. Only for games on Lichess.
  const tab = $derived.by(() => {
    const game = play.game;
    const playing = !!game?.id && !game.ending;
    return tabState({ playing, myTurn: playing && game.turn === game.me, plies: game?.sans.length ?? 0, waiting: lobby.phase !== 'idle' });
  });
  $effect(() => {
    const where = section ? `${section.label} · Scacchi` : view === 'crediti' ? 'Crediti · Scacchi' : 'Scacchi';
    document.title = tab.title ? `${tab.title} · ${where}` : where;
  });
  $effect(() => {
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', tab.alert ? './icon-turn.svg' : './icon.svg');
  });

  /**
   * My games, who I played and my openings, found when something is typed.
   * Nothing of this during a game: `assistance` decides, as everywhere.
   */
  function more(): Shelf<Command>[] {
    if (!allowed('review')) return [];
    const list = shown();
    const command = (found: Found, run: () => void): Command => ({ id: `${found.kind}-${found.ref}`, title: found.title, group: found.group, ...(found.also ? { also: found.also } : {}), run });
    const opening = (id: string): void => {
      // The game is nearly always in this browser, and then nothing needs saying. If Lichess has to
      // be asked, it is said after a moment; and if it does not come, why.
      const slow = setTimeout(() => notify('Chiedo la partita a Lichess, per la sua apertura…', 12_000), 400);
      void gameById(id)
        .then((game) => {
          clearNotice();
          if (game?.opening) go('aperture', ...learnRest(game.me, pathOf(game.sans, game.opening.ply)));
          else notify('Di quella partita Lichess non dà l’apertura: non posso portarti lì.', 6000);
        })
        .catch((error: unknown) => notify(whyNot(error, 'aprire quell’apertura'), 7000))
        .finally(() => clearTimeout(slow));
    };
    const challenge = (name: string): void => {
      play.opponent = 'friend';
      play.friend = name;
      go('gioca');
    };
    return [
      // Challenging somebody needs an account, and no game on the table.
      { items: inDemo() || play.game ? [] : foundOpponents(list).map((found) => command(found, () => challenge(found.ref))), max: 3 },
      { items: allowed('openings') ? foundOpenings(list).map((found) => command(found, () => opening(found.ref))) : [], max: 4 },
      { items: foundGames(list).map((found) => command(found, () => go('rivedi', found.ref))), max: 6 },
    ];
  }

  function commands(): Command[] {
    const motion = (level: typeof prefs.motion, name: string): Command => ({
      id: `motion-${level}`,
      title: `Animazioni: ${name}`,
      group: 'Aspetto',
      run: () => (prefs.motion = level),
    });
    return [
      ...open.map(
        (s): Command => ({
          id: `go-${s.id}`,
          title: `Vai a ${s.label}`,
          group: 'Sezioni',
          keys: String(SECTIONS.indexOf(s) + 1),
          run: () => go(s.id),
        }),
      ),
      { id: 'go-crediti', title: 'Crediti e licenze', group: 'Sezioni', run: () => go('crediti') },
      { id: 'my-profile', title: 'Il mio profilo', group: 'Sezioni', run: () => openProfile(who().username) },
      { id: 'fullscreen', title: 'Schermo intero', group: 'Finestra', keys: 'F', run: () => void toggleFullscreen() },
      {
        id: 'sounds',
        title: prefs.sounds ? 'Spegni i suoni' : 'Accendi i suoni',
        group: 'Aspetto',
        run: () => (prefs.sounds = !prefs.sounds),
      },
      motion('piena', 'piene'),
      motion('sobria', 'sobrie'),
      motion('spente', 'spente'),
      {
        id: 'coords',
        title: prefs.coords ? 'Nascondi le coordinate' : 'Mostra le coordinate',
        group: 'Aspetto',
        run: () => (prefs.coords = !prefs.coords),
      },
      {
        id: 'shortcuts',
        title: 'Scorciatoie da tastiera',
        group: 'Aiuto',
        keys: '?',
        run: () => (shortcutsOpen = true),
      },
    ];
  }

  function onkeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      shortcutsOpen = false;
      paletteOpen = !paletteOpen;
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || paletteOpen || shortcutsOpen || card.name !== null) return;
    if (e.key === '?') {
      e.preventDefault();
      shortcutsOpen = true;
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void toggleFullscreen();
    } else if (/^[1-7]$/.test(e.key)) {
      // The number of a section is its place in the bar; switched-off ones do not answer.
      const target = SECTIONS[Number(e.key) - 1];
      if (target?.ready) go(target.id);
    }
  }
</script>

<svelte:window {onkeydown} />

<a class="skip" href="#contenuto" onclick={(e) => { e.preventDefault(); document.getElementById('contenuto')?.focus(); }}>
  Vai al contenuto
</a>
<Light />
<Rail onsearch={() => (paletteOpen = true)} />
<main id="contenuto" tabindex="-1">
  <h1 class="sr-only">{section?.label ?? 'Crediti'}</h1>
  <!-- One board for the whole app: it travels, the content around it takes turns. -->
  <Stage arrangement={arrangementOf(view, route.current.rest)} />
  {#if view === 'gioca'}
    <Gioca />
  {:else if view === 'rivedi'}
    <Rivedi />
  {:else if view === 'allenati'}
    <Allenati />
  {:else if view === 'aperture'}
    <Aperture />
  {:else if view === 'osserva'}
    <Osserva />
  {:else if view === 'analisi'}
    <Analisi />
  {:else if view === 'aspetto'}
    <Aspetto />
  {:else if view === 'crediti'}
    <Crediti />
  {/if}
</main>
<CommandPalette bind:open={paletteOpen} {commands} {more} />
<Shortcuts bind:open={shortcutsOpen} />
<Profile />
<Notice />
{#if fps}<Fps />{/if}

<style>
  main {
    outline: none;
  }
  /* Narrow windows: one column, with room for the bar at the bottom. */
  :global(.narrow-layout) main {
    display: flex;
    flex-direction: column;
    padding-bottom: 5.4rem;
  }
  .skip {
    position: fixed;
    z-index: 50;
    top: var(--s2);
    left: var(--s2);
    padding: 0.6rem 0.9rem;
    border-radius: var(--r-control);
    background: var(--ink);
    color: var(--floor);
    font-weight: 560;
    transform: translateY(-300%);
  }
  .skip:focus-visible {
    transform: none;
  }
</style>
