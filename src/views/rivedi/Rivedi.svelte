<script lang="ts">
  /* Rivedi: the list of games, or one of them. Closed while a game is being played. */
  import { allowed } from '../../play/assistance.svelte';
  import Closed from '../../ui/Closed.svelte';
  import { route } from '../../ui/router.svelte';
  import Game from './Game.svelte';
  import Games from './Games.svelte';

  const id = $derived(route.current.rest[0]);
  const start = $derived(route.current.rest[1] === undefined ? undefined : Number(route.current.rest[1]));
</script>

{#if !allowed('review')}
  <Closed />
{:else if id}
  <Game {id} {start} />
{:else}
  <Games />
{/if}
