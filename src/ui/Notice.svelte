<script lang="ts">
  import { notice } from './notice.svelte';
</script>

<div class="notice" role="status" aria-live="polite">
  {#if notice.text}
    {#key notice.id}
      <p>{notice.text}</p>
    {/key}
  {/if}
</div>

<style>
  .notice {
    position: fixed;
    z-index: 40;
    left: 50%;
    bottom: 1.5rem;
    transform: translateX(-50%);
    max-width: min(60ch, 90vw);
    pointer-events: none;
  }
  p {
    padding: 0.75rem 1.15rem;
    border-radius: var(--r-control);
    background: var(--ink);
    color: var(--floor);
    font-weight: 560;
    animation: rise var(--settle) var(--out);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  :global(.calm) p {
    animation: none;
  }
  /* In one column the bar is at the bottom: the notice stands above it. */
  :global(.narrow-layout) .notice {
    bottom: 5.6rem;
  }
</style>
