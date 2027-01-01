<script lang="ts">
  /*
   * A support board: small, light, without coordinates or labels. It shows
   * a position and, when the next one is one move away, moves the piece.
   * The main board of the app is never one of these.
   */
  import type { Color, NormalMove } from 'chessops/types';
  import { onMount, untrack } from 'svelte';

  import { Board } from '../board/Board';

  interface Props {
    fen: string;
    /** The move that led to `fen`: marked on the board, and played when the board stood right before it. */
    move?: NormalMove | undefined;
    /** The position before `move`, to know when it can be played instead of shown. */
    before?: string | undefined;
    orientation?: Color;
    label: string;
    /** The move, when it is played, leaves the board a little and falls on its square (the low flight): for the one move that is the point of this board. */
    flight?: boolean;
  }

  let { fen, move, before, orientation = 'white', label, flight = false }: Props = $props();
  let host: HTMLDivElement;
  let board: Board | undefined;
  let ready = $state(false);

  onMount(() => {
    board = new Board(host, { mini: true, orientation });
    ready = true;
    return () => board?.destroy();
  });

  $effect(() => {
    if (!ready || !board) return;
    board.setOrientation(orientation);
  });
  $effect(() => {
    if (!ready || !board) return;
    if (board.fen === fen) return;
    if (move && before !== undefined && board.fen === before) void board.play(move, 'good', untrack(() => flight) ? { flight: 'low' } : {});
    else board.setPosition(fen, move, 'good');
  });
</script>

<div class="side-board" role="img" aria-label={label}><div bind:this={host}></div></div>

<style>
  .side-board {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    border-radius: 0.5rem;
    box-shadow: 0 0 0 1px #ffffff14;
  }
</style>
