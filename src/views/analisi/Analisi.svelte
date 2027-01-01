<script lang="ts">
  /*
   * Analisi: a board to do what one likes on. Both sides are moved by hand,
   * a position or a game can be pasted, the board turns, and Stockfish looks
   * at every position from beside it.
   *
   * It is an analysis board: during a game it does not exist. The section is
   * closed like the others while a game is being played or the state is not
   * known, and the engine asks `assistance` before every position as
   * everywhere (so with a search going on, or a game by correspondence, the
   * board stays and Stockfish is shut).
   */
  import { allowed } from '../../play/assistance.svelte';
  import Closed from '../../ui/Closed.svelte';
  import Free from './Free.svelte';

  const open = $derived(allowed('review'));
</script>

{#if open}
  <Free />
{:else}
  <Closed />
{/if}
