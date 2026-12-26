<script lang="ts">
  import { prefs } from './store/prefs.svelte';
  import { isTyping, openMusic, toggleFullscreen } from './ui/actions';
  import CommandPalette from './ui/CommandPalette.svelte';
  import type { Command } from './ui/commands';
  import Fps from './ui/Fps.svelte';
  import { fpsRequested } from './ui/fps';
  import { ARRANGEMENT } from './ui/frame';
  import Light from './ui/Light.svelte';
  import Notice from './ui/Notice.svelte';
  import Rail from './ui/Rail.svelte';
  import { go, route } from './ui/router.svelte';
  import { sectionById, SECTIONS } from './ui/sections';
  import Shortcuts from './ui/Shortcuts.svelte';
  import Stage from './ui/Stage.svelte';
  import Aspetto from './views/aspetto/Aspetto.svelte';
  import Crediti from './views/crediti/Crediti.svelte';
  import Gioca from './views/gioca/Gioca.svelte';

  let paletteOpen = $state(false);
  let shortcutsOpen = $state(false);
  const fps = fpsRequested(location.search);

  const view = $derived(route.current.view);
  const section = $derived(sectionById(view));
  /** Sections that can be opened, in the order of their number keys. */
  const open = SECTIONS.filter((s) => s.ready);

  $effect(() => {
    document.title = section ? `${section.label} · Scacchi` : view === 'crediti' ? 'Crediti · Scacchi' : 'Scacchi';
  });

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
      { id: 'fullscreen', title: 'Schermo intero', group: 'Finestra', keys: 'F', run: () => void toggleFullscreen() },
      ...(prefs.musicUrl
        ? [{ id: 'music', title: 'Apri la mia musica', group: 'Finestra', run: () => openMusic(prefs.musicUrl) }]
        : []),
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
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || paletteOpen || shortcutsOpen) return;
    if (e.key === '?') {
      e.preventDefault();
      shortcutsOpen = true;
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void toggleFullscreen();
    } else if (/^[1-6]$/.test(e.key)) {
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
  <Stage arrangement={ARRANGEMENT[view]} />
  {#if view === 'gioca'}
    <Gioca />
  {:else if view === 'aspetto'}
    <Aspetto />
  {:else if view === 'crediti'}
    <Crediti />
  {/if}
</main>
<CommandPalette bind:open={paletteOpen} {commands} />
<Shortcuts bind:open={shortcutsOpen} />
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
