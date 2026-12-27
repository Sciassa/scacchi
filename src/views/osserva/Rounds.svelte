<script lang="ts">
  /*
   * What is being broadcast: the rounds played now, in large type, then the
   * ones to come with their hour in my own time, then the ones just over.
   * A round is chosen by its name; nothing else competes with it.
   */
  import { INITIAL_FEN } from 'chessops/fen';

  import { showLight } from '../../ui/light.svelte';
  import Permission from '../../ui/Permission.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import { endText, startText, type Listed } from '../../watch/broadcasts';
  import { loadTop, lobby, roundsAllowed } from '../../watch/wall.svelte';

  const may = $derived(roundsAllowed());
  const top = $derived(lobby.top);
  const live = $derived(top?.live ?? []);
  const upcoming = $derived(top?.upcoming ?? []);
  const recent = $derived(top?.recent ?? []);
  const empty = $derived(top !== null && live.length + upcoming.length + recent.length === 0);

  /** The clock of the page: "oggi" and "domani" are said against it. */
  let now = $state(Date.now());

  $effect(() => {
    void loadTop();
    const again = (): void => {
      if (document.visibilityState !== 'visible') return;
      now = Date.now();
      void loadTop();
    };
    // Coming back to the tab, and once a minute while it is in front.
    document.addEventListener('visibilitychange', again);
    const timer = setInterval(again, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', again);
      clearInterval(timer);
    };
  });

  // Nothing is being watched yet: the board waits.
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    board.host.setAttribute('aria-label', 'Scacchiera');
    board.setOrientation('white');
    board.setPosition(INITIAL_FEN);
    showLight({ type: 'ambient' });
  });

  const where = (round: Listed): string => [round.roundName, round.place, round.time].filter(Boolean).join(' · ');
</script>

{#snippet entry(round: Listed, when: string)}
  <li>
    {#if may}
      <a href={hrefFor('osserva', round.roundId)}>
        <b>{round.tourName}</b>
        <span class="soft">{where(round)}{when ? ` · ${when}` : ''}</span>
      </a>
    {:else}
      <p>
        <b>{round.tourName}</b>
        <span class="soft">{where(round)}{when ? ` · ${when}` : ''}</span>
      </p>
    {/if}
  </li>
{/snippet}

<section
  class="zone right rounds"
  aria-labelledby="rounds-title"
  data-status={lobby.status}
  data-trouble={lobby.trouble}
  data-live={live.length}
  data-upcoming={upcoming.length}
  data-recent={recent.length}
  in:zoneIn
  out:zoneOut
>
  <div class="cols">
    <div class="now">
      {#if top === null && lobby.status === 'loading'}
        <!-- Being asked right now, the first time or after «Riprova»: said before any trouble of before. -->
        <h2 id="rounds-title" class="huge">Cosa si gioca adesso?</h2>
        <p class="how soft" role="status">Chiedo a Lichess le trasmissioni…</p>
      {:else if top === null && lobby.trouble === 'rate'}
        <h2 id="rounds-title" class="huge">Un momento.</h2>
        <p class="how">Troppe richieste: Lichess chiede una pausa di un minuto. Poi chiedo le trasmissioni, da solo.</p>
      {:else if top === null && lobby.trouble === 'offline'}
        <h2 id="rounds-title" class="huge">Lichess non risponde.</h2>
        <p class="how">Le trasmissioni si leggono da Lichess, e adesso non arriva. Riprovo da solo.</p>
        <Retry onclick={() => void loadTop(true)} />
      {:else if top === null && lobby.trouble !== ''}
        <!-- Lichess did answer, with an error: not a matter of the network here, and nothing tries again by itself. -->
        <h2 id="rounds-title" class="huge">Lichess non le manda.</h2>
        <p class="how">Ha risposto con un errore: non dipende dalla tua rete. Riprova tra poco.</p>
        <Retry onclick={() => void loadTop(true)} />
      {:else if top === null}
        <h2 id="rounds-title" class="huge">Cosa si gioca adesso?</h2>
        <p class="how soft">Chiedo a Lichess le trasmissioni…</p>
      {:else if live.length > 0}
        <h2 id="rounds-title" class="huge">In diretta adesso</h2>
      {:else if empty}
        <h2 id="rounds-title" class="huge">Nessuna trasmissione.</h2>
        <p class="how">Lichess adesso non ne elenca nessuna, né in corso né in arrivo.</p>
      {:else}
        <h2 id="rounds-title" class="huge">Adesso non c’è niente in diretta.</h2>
        <p class="how">{upcoming.length > 0 ? 'Qui sotto i prossimi turni, con il tuo orario.' : 'Qui accanto i turni finiti da poco.'}</p>
      {/if}

      {#if top !== null && lobby.trouble === 'rate'}
        <p class="note" role="status">Lichess chiede una pausa di un minuto: l’elenco è quello di prima.</p>
      {:else if top !== null && lobby.trouble !== ''}
        <p class="note" role="status">Lichess non risponde: l’elenco è quello di prima. Riprovo da solo.</p>
      {/if}

      {#if !may && top !== null}
        <Permission>Per aprire un turno serve il permesso di leggere gli Studi: Lichess dà così le partite delle trasmissioni.</Permission>
      {/if}

      {#if live.length > 0}
        <ul class="list big" aria-label="In diretta">
          {#each live as round (round.roundId)}
            {@render entry(round, '')}
          {/each}
        </ul>
      {/if}

      {#if upcoming.length > 0}
        <h3>Prossimi turni</h3>
        <ul class="list" aria-label="Prossimi turni">
          {#each upcoming as round (round.roundId)}
            {@render entry(round, startText(round, now))}
          {/each}
        </ul>
      {/if}
    </div>

    {#if recent.length > 0}
      <div class="past">
        <h3>Finiti da poco</h3>
        <ul class="list" aria-label="Finiti da poco">
          {#each recent as round (round.roundId)}
            {@render entry(round, endText(round, now))}
          {/each}
        </ul>
      </div>
    {/if}
  </div>
</section>

<style>
  .rounds {
    overflow-y: auto;
    scrollbar-width: thin;
  }
  .cols {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--s6) clamp(2rem, 6cqw, 5.5rem);
    margin-block: auto;
    padding-block: var(--s5);
  }
  .now {
    display: flex;
    flex: 1 1 24rem;
    flex-direction: column;
    gap: var(--s3);
    max-width: 34rem;
    min-width: 0;
  }
  .past {
    display: flex;
    flex: 1 1 20rem;
    flex-direction: column;
    gap: var(--s3);
    /* As wide as the column before it: one under the other, their lines end together. */
    max-width: 34rem;
    min-width: 0;
  }
  .huge {
    font-size: clamp(2.4rem, 9cqw, 4.4rem);
    font-weight: 740;
    line-height: 0.98;
    text-wrap: balance;
  }
  .how {
    max-width: 36ch;
    font-size: 1.15rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .note {
    color: var(--soft);
  }
  h3 {
    margin-top: var(--s4);
    color: var(--soft);
    font-size: 1rem;
    font-weight: 560;
  }
  .past h3 {
    margin-top: 0;
  }
  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .list a,
  .list p {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-height: var(--hit);
    padding: 0.6rem 0;
    border-top: 1px solid var(--line);
    text-decoration: none;
  }
  .list li:last-child > * {
    border-bottom: 1px solid var(--line);
  }
  .list b {
    font-size: 1.12rem;
    font-weight: 620;
    line-height: 1.2;
    text-wrap: balance;
  }
  .list.big b {
    font-size: clamp(1.5rem, 5cqw, 2.3rem);
    font-weight: 720;
    line-height: 1.05;
  }
  .list.big a {
    padding: 0.9rem 0;
  }
  .list a:hover b {
    text-decoration: underline;
    text-decoration-thickness: 0.06em;
    text-underline-offset: 0.18em;
  }
  .list span {
    line-height: 1.3;
    text-wrap: pretty;
  }
</style>
