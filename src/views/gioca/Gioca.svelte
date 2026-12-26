<script lang="ts">
  import { play } from '../../play/session.svelte';
  import Setup from './Setup.svelte';
  import Table from './Table.svelte';
</script>

{#if play.game}
  <Table game={play.game} />
{:else}
  <Setup />
{/if}
