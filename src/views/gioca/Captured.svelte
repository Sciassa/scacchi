<script lang="ts">
  /*
   * The pieces a side has taken, as a short overlapping row, and beside them
   * by how many points of material that side is ahead, when it is: "+3".
   * Counted on the board (`play/material.ts`): no request, no engine.
   */
  import type { Color, Role } from 'chessops/types';

  import { ROLE_NAMES } from '../../board/notation';

  interface Props {
    /** The colour of the pieces shown: the side that lost them. */
    color: Color;
    roles: readonly Role[];
    /** Points of material the side that took them is ahead by; 0 shows nothing. */
    lead?: number;
    /** The lead in words, for who does not see it. */
    said?: string;
  }

  let { color, roles, lead = 0, said = '' }: Props = $props();

  const CHAR: Readonly<Record<Role, string>> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  const spoken = $derived(`${roles.length ? `Pezzi presi: ${roles.map((r) => ROLE_NAMES[r]).join(', ')}` : 'Nessun pezzo preso'}${lead > 0 && said ? `. ${said}` : ''}`);
</script>

<div class="taken" role="img" aria-label={spoken}>
  {#each roles as role, i (i)}
    <i style:background-image="var(--pc-{color[0]}{CHAR[role]})"></i>
  {/each}
  {#if lead > 0}<b class="wide lead" data-lead={lead}>+{lead}</b>{/if}
</div>

<style>
  .taken {
    display: flex;
    align-items: center;
    height: 2.1rem;
  }
  .lead {
    font-size: 1.25rem;
    font-weight: 700;
    line-height: 1;
  }
  /* The row of pieces overlaps to the right: the number stands clear of the last one. */
  i + .lead {
    margin-left: 1.1rem;
  }
  i {
    width: 2rem;
    height: 2rem;
    margin-right: -0.6rem;
    background: 50% / contain no-repeat;
    /* A static outline, so that dark pieces read on the dark floor. Never animated. */
    filter: drop-shadow(0 0 0.06rem #fff) drop-shadow(0 0 0.05rem #fffa);
  }
</style>
