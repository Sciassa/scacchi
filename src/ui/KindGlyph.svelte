<script lang="ts">
  import { KINDS, type MoveKind } from '../board/kinds';

  let { kind }: { kind: MoveKind } = $props();
</script>

<span class={['glyph', { dark: KINDS[kind].darkText }]} style:--c="var(--k-{kind})" aria-hidden="true">
  {#if kind === 'best'}
    <svg viewBox="0 0 20 20"><path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" /></svg>
  {:else}
    {KINDS[kind].glyph}
  {/if}
</span>

<style>
  .glyph {
    display: inline-grid;
    place-items: center;
    flex: none;
    min-width: 1.9em;
    height: 1.9em;
    padding: 0 0.4em;
    border-radius: 5px;
    background: var(--c);
    color: #fff;
    font-weight: 600;
    line-height: 1;
  }
  .dark {
    color: #16130a;
  }
  svg {
    width: 1.05em;
    height: 1.05em;
    fill: currentColor;
  }
</style>
