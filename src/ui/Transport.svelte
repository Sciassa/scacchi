<script lang="ts">
  /*
   * The one set of controls for anything that goes through moves: back,
   * play or stop, forward. The same everywhere, so the hand finds it without
   * looking. How fast things go by themselves is chosen once, in Aspetto
   * (`pace.svelte.ts`).
   *
   * What is controlled says which parts it has: a game being played has no
   * «play», and offers the first and the last position instead.
   */
  import Icon from './Icon.svelte';

  interface Props {
    /** What these controls move, for screen readers: «Linea di Stockfish», «Mosse della partita». */
    label: string;
    canBack: boolean;
    canForward: boolean;
    onback: () => void;
    onforward: () => void;
    /** Present: the first and the last position have a button each. */
    onstart?: (() => void) | undefined;
    onend?: (() => void) | undefined;
    /** Present: it can play by itself. */
    ontoggle?: (() => void) | undefined;
    playing?: boolean;
    /** The keys that do the same, written in the tooltips: «←», «Maiusc ←». */
    keys?: { back: string; forward: string; toggle?: string };
    /** What «play» is called here. */
    play?: string;
  }

  let { label, canBack, canForward, onback, onforward, onstart, onend, ontoggle, playing = false, keys = { back: '←', forward: '→', toggle: 'Spazio' }, play = 'Fai scorrere' }: Props = $props();
</script>

<div class="transport" role="group" aria-label={label} data-playing={playing}>
  <div class="steps">
    {#if onstart}
      <button type="button" class="b icon" aria-label="Posizione iniziale" title="Posizione iniziale (↑)" disabled={!canBack} onclick={onstart}><Icon name="caret-line-left" /></button>
    {/if}
    <button type="button" class="b icon" aria-label="Mossa precedente" title="Mossa precedente ({keys.back})" disabled={!canBack} onclick={onback}><Icon name="caret-left" /></button>
    {#if ontoggle}
      <button type="button" class="b icon" aria-label={playing ? 'Pausa' : play} title="{playing ? 'Pausa' : play}{keys.toggle ? ` (${keys.toggle})` : ''}" aria-pressed={playing} onclick={ontoggle}>
        <Icon name={playing ? 'pause-fill' : 'play-fill'} />
      </button>
    {/if}
    <button type="button" class="b icon" aria-label="Mossa successiva" title="Mossa successiva ({keys.forward})" disabled={!canForward} onclick={onforward}><Icon name="caret-right" /></button>
    {#if onend}
      <button type="button" class="b icon" aria-label="Ultima posizione" title="Ultima posizione (↓)" disabled={!canForward} onclick={onend}><Icon name="caret-line-right" /></button>
    {/if}
  </div>
</div>

<style>
  .transport {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s4);
  }
  .steps {
    display: flex;
    gap: var(--s2);
  }
</style>
