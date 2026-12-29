<script lang="ts">
  /*
   * The light beside the board. Everything here is drawn once: two lamps that
   * take turns (a colour changes only on the lamp that is switched off) and
   * two time columns that slide inside a clip. Only opacity and transform
   * ever change, so the compositor does all the work, at any refresh rate.
   */
  import { onMount } from 'svelte';

  import { prefs, system } from '../store/prefs.svelte';
  import { allowedScene, glowFor, lampFor, lowGlow, type Lamp } from './light';
  import { light } from './light.svelte';
  import { travelsWithBoard } from './stage.svelte';
  import TimeColumn from './TimeColumn.svelte';

  let halo: HTMLDivElement;
  onMount(() => travelsWithBoard(halo));

  const amber = lowGlow();

  // Two lamps: the lit one and the one that is being prepared in the dark.
  const OFF: Lamp = { color: 'var(--board-dark)', opacity: 0 };
  const pair: [Lamp, Lamp] = [OFF, OFF];
  let lit: 0 | 1 = 0;
  let lamps: readonly Lamp[] = $state.raw([OFF, OFF]);

  $effect(() => {
    // Read here so the lamps follow the board colour and the intensity of effects.
    const boardGlow = glowFor(prefs.dark).rest;
    const force = prefs.motion === 'sobria' ? 0.45 : 1;
    const scene = allowedScene(light.scene, light.live);
    const wanted = lampFor(scene, boardGlow, force);
    // At its peak the light only bears primary text: secondary text turns primary with it.
    document.documentElement.classList.toggle('lit', scene.type === 'judgement' && scene.level === 'flash');
    if (wanted.opacity === 0) {
      pair[lit] = { ...pair[lit], opacity: 0 };
    } else {
      // A new colour goes to the lamp that is off; the lit one just fades out.
      if (wanted.color !== pair[lit].color) {
        pair[lit] = { ...pair[lit], opacity: 0 };
        lit = lit === 0 ? 1 : 0;
      }
      pair[lit] = wanted;
    }
    lamps = [...pair];
  });

  const calm = $derived(system.reducedMotion || prefs.motion === 'spente');
</script>

<div class={['light', { calm }]} aria-hidden="true" style:--amber-active={amber.active} style:--amber-idle={amber.idle}>
  <div class={['halo', { breathing: light.breathing && !calm }]} bind:this={halo}>
    {#each lamps as lamp, i (i)}
      <i class="lamp" style:--c={lamp.color} style:opacity={lamp.opacity}></i>
    {/each}
  </div>
  {#if light.columns}
    <TimeColumn side="left" column={light.columns.left} {calm} />
    <TimeColumn side="right" column={light.columns.right} {calm} />
  {/if}
</div>

<style>
  .light {
    position: fixed;
    z-index: 0;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  /*
   * A grain over all the light, fixed and almost invisible (`tools/grain.mjs`): a wide dark
   * gradient crosses the screen in a few levels, and at 2560 pixels its steps show as vertical
   * bands. It is an image laid on top once: nothing is animated, nothing is filtered.
   */
  .light::after {
    content: '';
    position: absolute;
    z-index: 1;
    inset: 0;
    background: url('./grain.png') 0 0 / 128px 128px;
  }
  /* Laid out exactly on the board, so that the lamps travel with it. */
  .halo {
    position: fixed;
    top: var(--by);
    left: var(--bx);
    width: var(--bs);
    height: var(--bs);
    transform-origin: 0 0;
  }
  /* Waiting for an opponent: the lamps breathe. Only opacity moves. */
  .halo.breathing {
    animation: breathe 4.4s ease-in-out infinite;
  }
  @keyframes breathe {
    50% {
      opacity: 0.45;
    }
  }
  .lamp {
    position: absolute;
    inset: 0;
    transition: opacity 0.7s ease;
  }
  .calm .lamp {
    transition-duration: 0.01ms;
  }
  /*
   * One lamp on each side: an ellipse of light centred on the edge of the
   * board, which hides its inner half. Because it continues behind the
   * board, the light has no seam above and below it.
   */
  .lamp::before,
  .lamp::after {
    content: '';
    position: absolute;
    top: -33%;
    width: 124%;
    height: 166%;
    background: radial-gradient(
      closest-side,
      var(--c),
      color-mix(in srgb, var(--c) 78%, transparent) 20%,
      color-mix(in srgb, var(--c) 50%, transparent) 44%,
      color-mix(in srgb, var(--c) 22%, transparent) 68%,
      color-mix(in srgb, var(--c) 6%, transparent) 88%,
      transparent
    );
  }
  .lamp::before {
    left: -61%;
  }
  .lamp::after {
    right: -61%;
  }
  :global(.narrow-layout) .halo {
    display: none;
  }
</style>
