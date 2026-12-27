<script lang="ts">
  /*
   * Allenati: what to do today, and the ways in. During a live game it is
   * closed like every other section; with only correspondence going on the
   * tablebase alone stays shut (`play/assistance.svelte.ts`).
   */
  import { allowed } from '../../play/assistance.svelte';
  import { syncGames } from '../../review/archive.svelte';
  import { MODES, type Mode } from '../../train/run.svelte';
  import Closed from '../../ui/Closed.svelte';
  import { route } from '../../ui/router.svelte';
  import Endings from './Endings.svelte';
  import Run from './Run.svelte';
  import Time from './Time.svelte';
  import Today from './Today.svelte';

  const open = $derived(allowed('puzzles') && allowed('review'));
  // Whatever the way in, the games are brought up to date: the exercises are made from them.
  $effect(() => {
    if (open) void syncGames();
  });

  const where = $derived(route.current.rest[0] ?? '');
  const mode = $derived((MODES as readonly string[]).includes(where) ? (where as Mode) : null);
</script>

{#if !open}
  <Closed />
{:else if mode}
  <Run {mode} from={mode === 'errori' ? (route.current.rest[1] ?? '') : ''} />
{:else if where === 'finali'}
  <Endings id={route.current.rest[1]} />
{:else if where === 'tempo'}
  <Time />
{:else}
  <Today />
{/if}
