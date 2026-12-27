<script lang="ts">
  /*
   * Osserva: the broadcasts of Lichess, and one round on the wall. Closed
   * while a game is being played, like every other section: nothing is
   * asked and the stream of moves is shut (`watch/wall.svelte.ts`).
   */
  import { onDestroy } from 'svelte';

  import { allowed } from '../../play/assistance.svelte';
  import Closed from '../../ui/Closed.svelte';
  import { route } from '../../ui/router.svelte';
  import { leaveWatch } from '../../watch/wall.svelte';
  import Rounds from './Rounds.svelte';
  import Wall from './Wall.svelte';

  const open = $derived(allowed('watch'));
  // Plain values: a small board becoming the large one is not another round.
  const roundId = $derived(route.current.rest[0] ?? '');
  const gameId = $derived(route.current.rest[1] ?? '');

  // Being shut out of the section, or leaving it: nothing of ours stays open. Two separate
  // moments: the section opening again must not close what its screens have just asked for.
  $effect(() => {
    if (!open) leaveWatch();
  });
  onDestroy(leaveWatch);
</script>

{#if !open}
  <Closed />
{:else if roundId}
  <Wall {roundId} {gameId} />
{:else}
  <Rounds />
{/if}
