<script lang="ts">
  /*
   * The page of a player: who they are on Lichess, in the words and the
   * shapes of the app. Ratings, how the rating went, games won and lost, and
   * the score between the two of us. Account data only, the same Lichess
   * shows beside a game: nothing here says how somebody plays.
   *
   * My own page is also where I leave Lichess from this browser.
   */
  import { auth, logout } from '../lichess/auth.svelte';
  import { inDemo } from '../lichess/who.svelte';
  import { leaveGame, play } from '../play/session.svelte';
  import { askProfileAgain, card, closeProfile, isMe } from '../profile/card.svelte';
  import { chartPath, count, countsInWords, crossInWords, historyInWords, lastYear, playedInWords, progressText, seenInWords, sinceInWords } from '../profile/profile';
  import Icon from './Icon.svelte';
  import { more } from './more';
  import { notify } from './notice.svelte';
  import Retry from './Retry.svelte';
  import { go } from './router.svelte';
  import Waiting from './Waiting.svelte';

  let dialog: HTMLDialogElement;
  const open = $derived(card.name !== null);
  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  const profile = $derived(card.profile);
  const mine = $derived(card.name !== null && isMe(card.name));
  /** My own account, logged in: the page from which I can leave. */
  const account = $derived(mine && auth.me !== null);
  const now = $derived(card.since || Date.now());
  const facts = $derived(
    profile ? [profile.since !== undefined ? sinceInWords(profile.since) : '', profile.seen !== undefined && !mine ? seenInWords(profile.seen, now) : '', profile.played ? playedInWords(profile.played) : ''].filter(Boolean) : [],
  );
  const W = 320;
  const H = 56;
  const line = $derived(card.history ? chartPath(lastYear(card.history, now), W, H) : '');
  const shares = $derived.by(() => {
    const counts = profile?.counts;
    const total = counts ? counts.win + counts.draw + counts.loss : 0;
    return counts && total > 0 ? { win: counts.win / total, draw: counts.draw / total, loss: counts.loss / total } : null;
  });

  /** Challenging somebody needs an account, and no game going on: one that is over only stands on the table. */
  const mayChallenge = $derived(!mine && !inDemo() && (!play.game || play.game.ending !== null) && profile !== null && !profile.closed);
  function challenge(): void {
    if (!profile) return;
    if (play.game?.ending) leaveGame();
    play.opponent = 'friend';
    play.friend = profile.name;
    closeProfile();
    go('gioca');
  }

  // Leaving takes two presses, like resigning: the first one only asks.
  let leaving = $state(false);
  let leavingTimer: ReturnType<typeof setTimeout> | undefined;
  function askLogout(): void {
    clearTimeout(leavingTimer);
    if (leaving) {
      leaving = false;
      closeProfile();
      void logout().then((unsaid) => {
        // Out of this browser in any case; whether Lichess knows is another matter, and it is said.
        if (unsaid) notify('Sei uscito da questo browser. Lichess però non l’ha confermato: là l’accesso resta valido finché non lo togli dalle sue impostazioni, alla voce «Sicurezza».', 9000);
      });
      return;
    }
    leaving = true;
    leavingTimer = setTimeout(() => (leaving = false), 4000);
  }
  $effect(() => {
    if (!open) leaving = false;
  });
  $effect(() => () => clearTimeout(leavingTimer));
</script>

<dialog
  class="sheet profile"
  bind:this={dialog}
  aria-labelledby="profile-title"
  oncancel={closeProfile}
  onclose={() => {
    // This event arrives a moment after the dialog closed: if it has been opened again meanwhile, it stays open.
    if (!dialog.open) closeProfile();
  }}
  onclick={(e) => {
    if (e.target === dialog) closeProfile();
  }}
>
  <div class="box" data-profile={card.name ?? ''} data-state={card.state}>
    <header>
      <h2 id="profile-title" data-name title={profile?.name ?? card.name ?? ''}>
        {#if profile?.title}<span class="title">{profile.title}</span>{/if}{profile?.name ?? card.name ?? ''}
      </h2>
      {#if facts.length > 0}<p class="soft facts">{facts.join(' · ')}</p>{/if}
    </header>

    <div class="body" {@attach more}>
      {#if card.state === 'asking'}
        <p class="soft" role="status">Chiedo a Lichess chi è…</p>
        <Waiting purpose="profile" what="il profilo" since={card.since} onretry={askProfileAgain} name="profile-wait" />
      {:else if card.state === 'failed'}
        <p role="alert">{card.why}</p>
        <Retry onclick={askProfileAgain} name="profile" />
      {:else if profile}
        {#if profile.closed}<p class="flag">Questo account è stato chiuso.</p>{/if}
        {#if profile.marked}<p class="flag">Lichess ha segnalato questo account per aver violato le sue regole.</p>{/if}

        {#if profile.perfs.length > 0}
          <table class="perfs">
            <caption class="sr-only">Punteggi su Lichess</caption>
            <thead class="sr-only">
              <tr><th scope="col">Dove</th><th scope="col">Punteggio</th><th scope="col">Ultime partite</th><th scope="col">Quante</th></tr>
            </thead>
            <tbody>
              {#each profile.perfs as perf (perf.key)}
                <tr data-perf={perf.key}>
                  <th scope="row">{perf.name}</th>
                  <td class="wide rating">{perf.rating}{#if perf.provisional}<span class="soft" title="Punteggio provvisorio: ancora poche partite">?</span><span class="sr-only"> provvisorio</span>{/if}</td>
                  <td class="soft progress">{progressText(perf.progress)}</td>
                  <td class="soft games">{count(perf.games)} {perf.key === 'puzzle' ? 'puzzle' : perf.games === 1 ? 'partita' : 'partite'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="soft">Nessun punteggio: non ha ancora giocato partite classificate.</p>
        {/if}

        {#if card.history && line}
          <figure class="history" data-history={card.history.key}>
            <svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true"><path d={line} /></svg>
            <figcaption class="soft">{historyInWords(card.history, now)}</figcaption>
          </figure>
        {/if}

        {#if profile.counts}
          <div class="counts">
            {#if shares}
              <div class="bar" aria-hidden="true">
                <i class="win" style:flex-grow={shares.win}></i><i class="draw" style:flex-grow={shares.draw}></i><i class="loss" style:flex-grow={shares.loss}></i>
              </div>
            {/if}
            <p>{countsInWords(profile.counts)}</p>
          </div>
        {/if}

        {#if card.cross}<p class="cross" data-cross>{crossInWords(card.cross)}</p>{/if}
        {#if card.more}<p class="soft" role="status">Arriva il resto…</p>{/if}
      {/if}
    </div>

    <footer>
      <p class="soft by">
        {#if inDemo()}Dati d’esempio: nella demo non c’è un account.{:else}Dati di Lichess.{/if}
        {#if !inDemo() && profile}
          <a class="out" href="https://lichess.org/@/{profile.name}" target="_blank" rel="noopener noreferrer">Apri su Lichess<Icon name="arrow-square-out" /></a>
        {/if}
      </p>
      <div class="actions">
        {#if account}
          <button type="button" class="b" data-leave disabled={auth.leaving} onclick={askLogout} aria-live="polite"><Icon name="sign-out" />{leaving ? 'Esci davvero?' : 'Esci da Lichess'}</button>
        {/if}
        {#if mayChallenge}<button type="button" class="b" data-challenge onclick={challenge}><Icon name="sword" />Sfida</button>{/if}
        <button type="button" class="b primary" onclick={closeProfile}>Chiudi</button>
      </div>
    </footer>
  </div>
</dialog>

<style>
  dialog {
    width: min(34rem, 92vw);
    max-height: 92vh;
  }
  /* In a low window what stands between the name and «Chiudi» scrolls; the two stay. */
  .box {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    max-height: 92vh;
    padding: 2rem 2.2rem 1.8rem;
  }
  h2 {
    overflow: hidden;
    font-size: 2.3rem;
    font-weight: 680;
    font-stretch: 112%;
    line-height: 1.15;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title {
    margin-right: 0.35em;
    color: var(--amber-text);
    font-stretch: 100%;
  }
  .facts {
    margin-top: 0.3rem;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 1.3rem;
    min-height: 6rem;
    margin-top: 1.4rem;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  /* A speed on each line, on thin lines like the shortcuts: where, the rating in large, how it moved, how many. */
  .perfs {
    width: 100%;
    border-collapse: collapse;
  }
  .perfs tr {
    border-top: 1px solid var(--line);
  }
  .perfs tr:last-child {
    border-bottom: 1px solid var(--line);
  }
  .perfs th,
  .perfs td {
    height: 3rem;
    padding: 0;
    text-align: left;
    vertical-align: middle;
  }
  .perfs th {
    font-weight: 540;
  }
  .rating {
    font-size: 1.5rem;
    font-weight: 700;
  }
  .progress {
    width: 4.5rem;
  }
  .games {
    text-align: right;
    white-space: nowrap;
  }
  .history {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    margin: 0;
  }
  .history svg {
    display: block;
    width: 100%;
    height: 3.5rem;
    overflow: visible;
  }
  .history path {
    fill: none;
    stroke: var(--board-light);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .counts {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  /* Won, drawn, lost: three lengths of one line; the sentence below says the numbers. */
  .bar {
    display: flex;
    gap: 3px;
    height: 0.5rem;
  }
  .bar i {
    flex-basis: 0;
    min-width: 2px;
    border-radius: 2px;
  }
  .bar .win {
    background: var(--board-light);
  }
  .bar .draw {
    background: var(--soft);
  }
  .bar .loss {
    background: var(--fill-2);
  }
  .flag {
    color: var(--amber-text);
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s3) var(--s4);
    margin-top: 1.5rem;
  }
  .by {
    flex: 1 1 12rem;
    font-size: 0.95rem;
  }
  .out {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    margin-left: 0.4rem;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    white-space: nowrap;
  }
  .out :global(.icon) {
    width: 1em;
    height: 1em;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--s2);
  }
  .actions .primary {
    min-width: 8rem;
  }
  @media (max-width: 520px) {
    .box {
      padding: 1.4rem 1.2rem;
    }
    h2 {
      font-size: 1.8rem;
    }
    .progress {
      width: 3rem;
    }
  }
</style>
