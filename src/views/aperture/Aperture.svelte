<script lang="ts">
  /*
   * Aperture: the same position three ways, and the repertoire. Closed
   * during a live game like every other section; with only correspondence
   * going on it stays open (`play/assistance.svelte.ts`).
   */
  import { leave } from '../../openings/ask.svelte';
  import { placeOf } from '../../openings/route';
  import { allowed } from '../../play/assistance.svelte';
  import Closed from '../../ui/Closed.svelte';
  import { route } from '../../ui/router.svelte';
  import Drill from './Drill.svelte';
  import Ways from './Ways.svelte';

  const open = $derived(allowed('openings'));
  const place = $derived(placeOf(route.current.rest));
  // Plain values: a step along a line must not look like a change of colour or of screen to who reads them.
  const mode = $derived(place.mode);
  const color = $derived(place.color);
  const path = $derived(place.path);

  // Leaving the section, or being shut out of it: nothing of ours stays in the queue.
  $effect(() => {
    if (!open || mode !== 'ways') leave();
    return leave;
  });
</script>

{#if !open}
  <Closed />
{:else if mode === 'drill'}
  <Drill {color} />
{:else}
  <Ways {color} {path} />
{/if}
