<script lang="ts">
  import { prefs } from './store/prefs.svelte';
  import { isTyping, openMusic, toggleFullscreen } from './ui/actions';
  import CommandPalette from './ui/CommandPalette.svelte';
  import type { Command } from './ui/commands';
  import Fps from './ui/Fps.svelte';
  import { fpsRequested } from './ui/fps';
  import Nav from './ui/Nav.svelte';
  import Notice from './ui/Notice.svelte';
  import { go, route } from './ui/router.svelte';
  import { sectionById, SECTIONS } from './ui/sections';
  import Shortcuts from './ui/Shortcuts.svelte';
  import Aspetto from './views/aspetto/Aspetto.svelte';
  import ComingSoon from './views/ComingSoon.svelte';
  import Crediti from './views/crediti/Crediti.svelte';

  let paletteOpen = $state(false);
  let shortcutsOpen = $state(false);
  const fps = fpsRequested(location.search);

  const view = $derived(route.current.view);
  const section = $derived(sectionById(view));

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
      ...SECTIONS.map(
        (s, i): Command => ({
          id: `go-${s.id}`,
          title: `Vai a ${s.label}`,
          group: 'Sezioni',
          keys: String(i + 1),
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
      const target = SECTIONS[Number(e.key) - 1];
      if (target) go(target.id);
    }
  }
</script>

<svelte:window {onkeydown} />

<a class="skip" href="#contenuto" onclick={(e) => { e.preventDefault(); document.getElementById('contenuto')?.focus(); }}>
  Vai al contenuto
</a>
<Nav onsearch={() => (paletteOpen = true)} />
<main id="contenuto" tabindex="-1">
  {#if view === 'aspetto'}
    <Aspetto />
  {:else if view === 'crediti'}
    <Crediti />
  {:else if section}
    {#key section.id}
      <ComingSoon {section} />
    {/key}
  {/if}
</main>
<CommandPalette bind:open={paletteOpen} {commands} />
<Shortcuts bind:open={shortcutsOpen} />
<Notice />
{#if fps}<Fps />{/if}

<style>
  main {
    /* Views size themselves on the room they really have, not on the window. */
    container: main / inline-size;
    padding-bottom: 72px;
    outline: none;
  }
  .skip {
    position: fixed;
    z-index: 50;
    top: 8px;
    left: 8px;
    padding: 10px 14px;
    border-radius: var(--radius);
    background: var(--ink);
    color: var(--bg);
    font-weight: 500;
    transform: translateY(-200%);
  }
  .skip:focus-visible {
    transform: none;
  }
  @media (min-width: 760px) {
    main {
      padding: 0 0 0 var(--nav);
    }
  }
</style>
