<script lang="ts">
  /*
   * On or off, with its label. The track takes the colour of the light
   * squares when on: a second layer fades in, the knob slides. Opacity and
   * transform only.
   */
  import type { Snippet } from 'svelte';

  interface Props {
    checked: boolean;
    onchange: (checked: boolean) => void;
    children: Snippet;
  }

  let { checked, onchange, children }: Props = $props();
</script>

<button type="button" class="switch" role="switch" aria-checked={checked} onclick={() => onchange(!checked)}>
  <span class="track" aria-hidden="true"><i></i></span>
  {@render children()}
</button>

<style>
  .switch {
    display: inline-flex;
    align-items: center;
    gap: 0.8rem;
    min-height: var(--hit);
    font-weight: 560;
  }
  .track {
    position: relative;
    flex: none;
    width: 3.1rem;
    height: 1.8rem;
    border-radius: 1rem;
    background: var(--fill-2);
  }
  /* The lit track, and the dark face of the knob: both fade in when on. */
  .track::before,
  i::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    opacity: 0;
    transition: opacity var(--quick);
  }
  .track::before {
    background: var(--board-light);
  }
  i {
    position: absolute;
    top: 0.2rem;
    left: 0.2rem;
    width: 1.4rem;
    height: 1.4rem;
    border-radius: 50%;
    background: var(--ink);
    transition: transform 280ms var(--out);
  }
  i::after {
    background: var(--on-light);
  }
  [aria-checked='true'] .track::before,
  [aria-checked='true'] i::after {
    opacity: 1;
  }
  [aria-checked='true'] i {
    transform: translateX(1.3rem);
  }
</style>
