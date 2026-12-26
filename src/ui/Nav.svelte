<script lang="ts">
  import { currentMode } from '../lichess/mode';
  import { prefs } from '../store/prefs.svelte';
  import { openMusic, toggleFullscreen } from './actions';
  import { hrefFor } from './route';
  import { route } from './router.svelte';
  import { SECTIONS } from './sections';

  let { onsearch }: { onsearch: () => void } = $props();

  const mode = currentMode();
  let fullscreen = $state(false);
</script>

<svelte:document onfullscreenchange={() => (fullscreen = !!document.fullscreenElement)} />

<nav aria-label="Sezioni">
  <ul>
    {#each SECTIONS as section (section.id)}
      <li>
        <a href={hrefFor(section.id)} aria-current={route.current.view === section.id ? 'page' : undefined}>
          {section.label}
        </a>
      </li>
    {/each}
  </ul>
  <div class="foot">
    <button type="button" onclick={onsearch} aria-keyshortcuts="Control+K">Cerca <kbd>Ctrl K</kbd></button>
    <button type="button" onclick={toggleFullscreen} aria-keyshortcuts="F">
      {fullscreen ? 'Esci dallo schermo intero' : 'Schermo intero'}
    </button>
    {#if prefs.musicUrl}
      <button type="button" onclick={() => openMusic(prefs.musicUrl)}>Apri la mia musica</button>
    {/if}
    {#if mode === 'demo'}
      <p class="soft" title="Dati di esempio, nessun account collegato">Modalità demo</p>
    {/if}
  </div>
</nav>

<style>
  nav {
    position: fixed;
    z-index: 20;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 4px 8px calc(4px + env(safe-area-inset-bottom, 0px));
    background: var(--panel);
  }
  ul {
    display: flex;
  }
  li {
    flex: 1 1 auto;
  }
  a {
    display: grid;
    place-items: center;
    min-height: 48px;
    border-radius: var(--radius);
    color: var(--soft);
    font-weight: 500;
    text-decoration: none;
  }
  a:hover {
    color: var(--ink);
  }
  a[aria-current='page'] {
    background: var(--raised);
    color: var(--ink);
  }
  .foot {
    display: none;
  }

  @media (min-width: 760px) {
    nav {
      top: 0;
      right: auto;
      display: flex;
      flex-direction: column;
      width: var(--nav);
      padding: 2vh 10px;
    }
    ul {
      flex-direction: column;
      gap: 4px;
    }
    a {
      place-items: center start;
      padding: 0 14px;
    }
    .foot {
      display: grid;
      gap: 8px;
      margin-top: auto;
      font-size: 0.9em;
      line-height: 1.3;
    }
    .foot button {
      flex-wrap: wrap;
      gap: 2px 8px;
      width: 100%;
      padding: 6px;
      text-align: center;
    }
    .foot p {
      padding: 6px 4px 0;
    }
  }
</style>
