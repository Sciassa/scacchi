<script lang="ts">
  /*
   * What the other sections show while a game is being played, wherever it
   * was started: a quiet screen. Nothing that could help is asked or shown
   * (the queue of requests refuses it too, see play/assistance.svelte.ts).
   */
  import { INITIAL_FEN } from 'chessops/fen';

  import { closedBecause } from '../play/assistance.svelte';
  import { play } from '../play/session.svelte';
  import Icon from './Icon.svelte';
  import { showLight } from './light.svelte';
  import { hrefFor } from './route';
  import { stage } from './stage.svelte';
  import { zoneIn, zoneOut } from './transitions';

  const why = $derived(closedBecause());
  const here = $derived(play.game !== null && !play.game.ending);

  // The board shows no position to think about: the game itself is in Gioca.
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    board.host.setAttribute('aria-label', 'Scacchiera');
    board.setPosition(INITIAL_FEN);
    showLight({ type: 'ambient' });
  });
</script>

<section class="zone right closed" aria-labelledby="closed-title" in:zoneIn out:zoneOut>
  <h2 id="closed-title">Torna disponibile a fine partita.</h2>
  <p class="soft">
    {#if why === 'unknown'}
      Non riesco a sapere da Lichess se stai giocando. Finché non risponde, qui non si apre nulla.
    {:else}
      Stai giocando una partita: analisi, aperture, esercizi e trasmissioni restano chiusi finché non finisce.
    {/if}
  </p>
  {#if here}
    <a class="b primary" href={hrefFor('gioca')}><Icon name="sword" />Torna alla partita</a>
  {:else if why === 'game'}
    <p class="soft">La partita è stata iniziata fuori da qui: finiscila dove l’hai cominciata.</p>
  {/if}
</section>

<style>
  .closed {
    justify-content: center;
    align-items: flex-start;
    gap: var(--s4);
  }
  h2 {
    max-width: 16ch;
    font-size: clamp(2rem, 100cqw / 12, 3.6rem);
    font-weight: 700;
    line-height: 1.02;
    text-wrap: balance;
  }
  p {
    max-width: 44ch;
    font-size: 1.15rem;
    text-wrap: pretty;
  }
  .b {
    margin-top: var(--s3);
  }
</style>
