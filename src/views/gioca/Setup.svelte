<script lang="ts">
  /*
   * Before a game: two questions, answered with large type. The time controls
   * are the biggest thing on the screen; the opponent and the one main action
   * stand on the other side of the board.
   */
  import { auth, login } from '../../lichess/auth.svelte';
  import { hub, playHere } from '../../lichess/events.svelte';
  import { demoRequested } from '../../lichess/mode';
  import { OPPONENTS, TIME_CONTROLS } from '../../play/options';
  import { play, startDemoGame } from '../../play/session.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { roveRadio } from '../../ui/radio';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  const demo = demoRequested(location.search);
  /** The player's rating for games of a speed, as Lichess shows it. */
  function rating(speed: string): string {
    const found = auth.me?.ratings[speed === 'Rapid' ? 'rapid' : 'classical'];
    return found ? ` · ${found.rating}${found.provisional ? '?' : ''}` : '';
  }
  const opponent = $derived(OPPONENTS.find((o) => o.id === play.opponent) ?? OPPONENTS[0]!);

  $effect(() => {
    const board = stage.board;
    if (!board) return;
    board.host.setAttribute('aria-label', 'Scacchiera, posizione iniziale');
    board.setOrientation('white');
    board.setPosition();
  });
  $effect(() => showLight({ type: 'ambient' }));
</script>

<section class="zone left" aria-labelledby="ask-time" in:zoneIn out:zoneOut>
  <h2 class="ask" id="ask-time">Quanto tempo hai?</h2>
  <div class="times" role="radiogroup" aria-labelledby="ask-time">
    {#each TIME_CONTROLS as control, i (control.id)}
      <button
        type="button"
        role="radio"
        aria-checked={play.control === control.id}
        tabindex={play.control === control.id ? 0 : -1}
        onclick={() => (play.control = control.id)}
        onkeydown={(e) => roveRadio(e, i, TIME_CONTROLS.length, (n) => (play.control = TIME_CONTROLS[n]!.id))}
      >
        <strong class="wide">{control.label}</strong>
        <span>{control.speed}{demo ? '' : rating(control.speed)}</span>
      </button>
    {/each}
  </div>
</section>

<section class="zone right" aria-labelledby="ask-who" in:zoneIn out:zoneOut>
  <h2 class="ask" id="ask-who">Contro chi?</h2>
  <div class="who" role="radiogroup" aria-labelledby="ask-who">
    {#each OPPONENTS as option, i (option.id)}
      <button
        type="button"
        role="radio"
        aria-checked={play.opponent === option.id}
        tabindex={play.opponent === option.id ? 0 : -1}
        onclick={() => (play.opponent = option.id)}
        onkeydown={(e) => roveRadio(e, i, OPPONENTS.length, (n) => (play.opponent = OPPONENTS[n]!.id))}
      >
        <Icon name={option.icon} active={play.opponent === option.id} />
        <span><strong>{option.title}</strong>{option.detail}</span>
      </button>
    {/each}
  </div>
  <div class="go">
    {#if auth.problem && !demo}
      <p class="problem" role="alert">{auth.problem}</p>
    {/if}
    {#if demo}
      <p class="soft">Demo, senza account: parte una partita di esempio.</p>
      <button type="button" class="b primary main" onclick={startDemoGame}>{opponent.action}</button>
    {:else if auth.me && hub.elsewhere}
      <p class="elsewhere">La partita è nell’altra scheda: Lichess ne segue una sola alla volta.</p>
      <button type="button" class="b primary main" onclick={playHere}>Gioca qui</button>
    {:else if auth.me}
      <button type="button" class="b primary main" onclick={startDemoGame}>Prova la demo</button>
    {:else}
      <button type="button" class="b primary main" disabled={auth.busy} onclick={login}>
        {auth.busy ? 'Accesso in corso…' : 'Accedi con Lichess'}
      </button>
      <button type="button" class="quiet demo" onclick={startDemoGame}>Prova la demo</button>
    {/if}
  </div>
</section>

<style>
  /* The choice sits in the middle of the height, the question stays at the top. */
  .times,
  .who {
    margin: auto 0;
  }

  .times button {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 1.4rem;
    width: 100%;
    padding: 0.38rem 0;
    /* Unchosen times are the same ink, dimmed: only opacity changes. */
    opacity: 0.56;
    transition: opacity var(--quick);
  }
  .times strong {
    font-size: min(5.1rem, (100cqw + 4.6rem) / 7);
    font-weight: 560;
    line-height: 1.1;
    white-space: nowrap;
  }
  .times span {
    font-size: 1.1rem;
    opacity: 0;
    transition: opacity var(--quick);
  }
  .times button:hover,
  .times button:focus-visible,
  .times button[aria-checked='true'] {
    opacity: 1;
  }
  .times button:hover span,
  .times button:focus-visible span,
  .times button[aria-checked='true'] span {
    opacity: 1;
  }
  .times button[aria-checked='true'] strong {
    font-weight: 760;
  }

  .who button {
    display: grid;
    grid-template-columns: clamp(2.5rem, 15cqw, 3.6rem) 1fr;
    align-items: center;
    width: 100%;
    padding: 1.05rem 0;
    border-top: 1px solid var(--line);
    color: var(--soft);
  }
  .who button:last-child {
    border-bottom: 1px solid var(--line);
  }
  .who button :global(.icon) {
    width: 2rem;
    height: 2rem;
  }
  .who strong {
    display: block;
    font-size: clamp(1.05rem, (100cqw - 2.6rem) / 9.4, 1.35rem);
    font-weight: 600;
    line-height: 1.3;
  }
  .who button:hover,
  .who button[aria-checked='true'] {
    color: var(--ink);
  }
  .who button[aria-checked='true'] :global(.icon) {
    color: var(--board-light);
  }

  .go {
    display: grid;
    gap: var(--s3);
  }
  .go p {
    font-size: var(--small);
    text-wrap: balance;
  }
  .go .problem,
  .go .elsewhere {
    font-size: 1rem;
  }
  .demo {
    justify-self: start;
  }
  .who span {
    text-wrap: balance;
  }
  /* A narrow zone: the name of each speed goes under its time, on every row alike. */
  @container (max-width: 23rem) {
    .times span {
      flex-basis: 100%;
      margin-top: -0.15rem;
    }
  }

  :global(.narrow-layout) .times,
  :global(.narrow-layout) .who {
    margin: var(--s4) 0;
  }
  :global(.narrow-layout) .times strong {
    font-size: 2.5rem;
  }
</style>
