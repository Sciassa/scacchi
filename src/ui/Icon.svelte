<script lang="ts">
  import { filled, iconPaths, type IconName } from './icons';

  interface Props {
    name: IconName;
    /** Shows the filled version: the state "this is the current one". */
    active?: boolean;
  }

  let { name, active = false }: Props = $props();
</script>

<svg class="icon" viewBox="0 0 256 256" aria-hidden="true">
  {#each iconPaths(active ? filled(name) : name) as d (d)}
    <path {d} />
  {/each}
</svg>

<style>
  .icon {
    display: block;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    fill: currentColor;
  }
</style>
