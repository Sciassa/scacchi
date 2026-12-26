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
    bottom: 24px;
    transform: translateX(-50%);
    max-width: min(60ch, 90vw);
    pointer-events: none;
  }
  p {
    padding: 12px 18px;
    border-radius: var(--radius);
    background: var(--ink);
    color: var(--bg);
    font-weight: 500;
    animation: rise var(--fast) var(--ease);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    p {
      animation: none;
    }
  }
</style>
