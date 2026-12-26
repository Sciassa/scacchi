<script lang="ts">
  /* The pieces a side has taken, as a short overlapping row. */
  import type { Color, Role } from 'chessops/types';

  import { ROLE_NAMES } from '../../board/notation';

  interface Props {
    /** The colour of the pieces shown: the side that lost them. */
    color: Color;
    roles: readonly Role[];
  }

  let { color, roles }: Props = $props();

  const CHAR: Readonly<Record<Role, string>> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  const spoken = $derived(roles.length ? `Pezzi presi: ${roles.map((r) => ROLE_NAMES[r]).join(', ')}` : 'Nessun pezzo preso');
</script>

<div class="taken" role="img" aria-label={spoken}>
  {#each roles as role, i (i)}
    <i style:background-image="var(--pc-{color[0]}{CHAR[role]})"></i>
  {/each}
</div>

<style>
  .taken {
    display: flex;
    height: 2.1rem;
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
