<script lang="ts">
  /*
   * One game of the wall: a small, light board with the two players above
   * and below it. The board exists only while it can be seen, and all it
   * ever does is move a piece. Choosing it brings the game to the large board.
   */
  import { parseUci } from 'chessops/util';
  import { onMount, untrack } from 'svelte';

  import { Board } from '../../board/Board';
  import { toItalian } from '../../board/notation';
  import { clockText, familyName, fullName, oneMoveOn, scoreOf, squaresOf, type Player, type WallGame } from '../../watch/round';
  import { wall } from '../../watch/wall.svelte';

  interface Props {
    id: string;
    onchoose: (id: string, from: DOMRect) => void;
  }
  let { id, onchoose }: Props = $props();

  // Only this game: a move elsewhere on the wall does not reach this board.
  const game = $derived(wall.games[id]);
  const over = $derived(game !== undefined && game.result !== '*');
  const toMove = $derived(game?.fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const lastSan = $derived(game?.sans.at(-1));
  const lastText = $derived(lastSan && game ? `${Math.ceil(game.ply / 2)}${game.ply % 2 === 1 ? '.' : '…'} ${toItalian(lastSan)}` : '');
  const label = $derived(
    game
      ? `${fullName(game.white.name)} contro ${fullName(game.black.name)}${over ? `, ${game.result}` : ''}${lastText ? `, ultima mossa ${lastText}` : ''}. Portala sulla scacchiera grande.`
      : 'Partita',
  );

  let frame: HTMLDivElement;
  let host: HTMLDivElement;
  let board: Board | undefined;
  let drawn: WallGame | undefined;
  let visible = $state(false);

  onMount(() => {
    const observer = new IntersectionObserver((entries) => (visible = entries.at(-1)?.isIntersecting ?? false));
    observer.observe(frame);
    return () => {
      observer.disconnect();
      board?.destroy();
      board = undefined;
    };
  });

  $effect(() => {
    const next = game;
    const seen = visible;
    untrack(() => {
      if (!seen || !next) {
        // Out of sight: no board, no pieces, nothing to keep up to date.
        board?.destroy();
        board = undefined;
        drawn = undefined;
        return;
      }
      board ??= new Board(host, { mini: true, orientation: 'white' });
      if (drawn && drawn.fen === next.fen) return void (drawn = next);
      const last = next.ucis.at(-1);
      const move = last ? parseUci(last) : undefined;
      if (drawn && move && 'from' in move && oneMoveOn(drawn, next) && board.position.isLegal(move)) void board.play(move, 'good', { brief: true }).catch(() => {});
      else board.setPosition(next.fen, squaresOf(next.lastMove), 'good');
      drawn = next;
    });
  });
</script>

{#snippet side(player: Player, color: 'white' | 'black')}
  <span class={['side', { turn: !over && toMove === color }]}>
    <span class="name" data-name title={fullName(player.name)}>{familyName(player.name)}</span>
    {#if player.rating}<span class="rating soft narrow">{player.rating}</span>{/if}
    {#if game && over}
      <b class="time wide">{scoreOf(game.result, color)}</b>
    {:else if player.clock !== undefined}
      <span class="time wide">{clockText(player.clock)}</span>
    {/if}
  </span>
{/snippet}

<button
  type="button"
  class="tile"
  data-game={id}
  data-ply={game?.ply ?? -1}
  data-result={game?.result ?? '*'}
  data-drawn={visible}
  aria-label={label}
  title={lastText}
  onclick={() => onchoose(id, frame.getBoundingClientRect())}
>
  {#if game}{@render side(game.black, 'black')}{/if}
  <div class="frame" bind:this={frame}><div bind:this={host}></div></div>
  {#if game}{@render side(game.white, 'white')}{/if}
</button>

<style>
  .tile {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .frame {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    border-radius: 0.4rem;
    box-shadow: 0 0 0 1px #ffffff14;
  }
  .tile:hover .frame {
    box-shadow: 0 0 0 2px var(--board-light);
  }
  .tile:focus-visible {
    outline: none;
  }
  .tile:focus-visible .frame {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }
  .side {
    display: flex;
    align-items: baseline;
    gap: 0.35rem;
    min-width: 0;
    height: 1.35rem;
    color: var(--soft);
    font-size: max(13px, 0.8rem);
    line-height: 1.35rem;
    white-space: nowrap;
  }
  .side.turn,
  .side b {
    color: var(--ink);
  }
  .name {
    flex: 0 1 auto;
    overflow: hidden;
    min-width: 0;
    font-stretch: 92%;
    font-weight: 600;
    text-overflow: ellipsis;
  }
  .rating {
    flex: none;
  }
  /* A small board: the name comes before the rating, which the large board shows anyway. */
  @container (max-width: 10.5rem) {
    .rating {
      display: none;
    }
  }
  .time {
    flex: none;
    margin-left: auto;
    font-size: max(13px, 0.74rem);
    font-variant-numeric: tabular-nums;
    font-weight: 620;
  }
</style>
