<script lang="ts">
  import type { Color } from 'chessops/types';
  import { onMount } from 'svelte';

  import { Board } from './Board';

  interface Props {
    /** Accessible name of the board. */
    label: string;
    mini?: boolean;
    orientation?: Color;
    /** The board instance, available after mount. Drive it imperatively. */
    board?: Board | undefined;
  }

  let { label, mini = false, orientation = 'white', board = $bindable() }: Props = $props();
  let host: HTMLDivElement;

  onMount(() => {
    const created = new Board(host, { mini, orientation, label });
    board = created;
    return () => {
      created.destroy();
      board = undefined;
    };
  });

  $effect(() => {
    board?.setOrientation(orientation);
  });
</script>

<div bind:this={host}></div>
