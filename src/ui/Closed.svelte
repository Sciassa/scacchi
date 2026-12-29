<script lang="ts">
  /*
   * What the other sections show while a game is being played, wherever it
   * was started: a quiet screen. Nothing that could help is asked or shown
   * (the queue of requests refuses it too, see play/assistance.svelte.ts).
   */
  import { INITIAL_FEN } from 'chessops/fen';

  import { hub } from '../lichess/events.svelte';
  import { closedBecause } from '../play/assistance.svelte';
  import { play } from '../play/session.svelte';
  import Icon from './Icon.svelte';
  import { showLight } from './light.svelte';
  import { hrefFor } from './route';
  import { stage } from './stage.svelte';
  import { zoneIn, zoneOut } from './transitions';

  const why = $derived(closedBecause());
  const here = $derived(play.game !== null && !play.game.ending);

  /*
   * Not knowing is not the same as playing, and it is said in its own words. For a moment it is
   * normal (the stream of the events has just opened): only when it lasts, or when the browser
   * itself says there is no network, the screen says what is wrong and what to do.
   */
  let offline = $state(typeof navigator !== 'undefined' && navigator.onLine === false);
  let long = $state(false);
  $effect(() => {
    const timer = setTimeout(() => (long = true), 3000);
    return () => clearTimeout(timer);
  });
  const trouble = $derived(offline ? 'offline' : hub.refused !== '' ? 'refused' : hub.down || long ? 'silent' : '');

  // The board shows no position to think about: the game itself is in Gioca.
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    board.host.setAttribute('aria-label', 'Scacchiera');
    board.setPosition(INITIAL_FEN);
    showLight({ type: 'ambient' });
  });
</script>

<svelte:window ononline={() => (offline = false)} onoffline={() => (offline = true)} />

<section class="zone right closed" aria-labelledby="closed-title" data-closed={why} in:zoneIn out:zoneOut>
  {#if why === 'unknown'}
    <h2 id="closed-title">{trouble === 'offline' ? 'Manca la rete.' : trouble === '' ? 'Un momento.' : 'Lichess non risponde.'}</h2>
    <p class="soft">Finché non so da Lichess se stai giocando una partita, qui non si apre nulla: è la regola del fair play.</p>
    {#if trouble !== ''}
      <p class="soft" role="status">
        {#if trouble === 'offline'}
          Controlla la connessione: appena torna riprovo da solo, non serve ricaricare.
        {:else if trouble === 'refused'}
          {hub.refused}
        {:else}
          Continuo a provare da solo. Se dura, controlla la connessione o guarda se lichess.org si apre.
        {/if}
      </p>
    {/if}
  {:else}
    <h2 id="closed-title">Torna disponibile a fine partita.</h2>
    <p class="soft">Stai giocando una partita: analisi, aperture, esercizi e trasmissioni restano chiusi finché non finisce.</p>
  {/if}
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
