<script lang="ts">
  /*
   * Before a game: two questions, answered with large type. The time controls
   * are the biggest thing on the screen; the opponent and the one main action
   * stand on the other side of the board. While an opponent is being looked
   * for the screen stays the same: only the action changes into the wait.
   */
  import { auth, login } from '../../lichess/auth.svelte';
  import { hub, playHere } from '../../lichess/events.svelte';
  import { traffic } from '../../lichess/http.svelte';
  import { demoRequested } from '../../lichess/mode';
  import { acceptChallenge, cancelWait, challengeFriend, declineChallenge, lobby, playComputer, seek } from '../../play/lobby.svelte';
  import { AI_LEVELS, controlById, OPPONENTS, TIME_CONTROLS } from '../../play/options';
  import { play, rememberChoices, startDemoGame } from '../../play/session.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { light, showLight } from '../../ui/light.svelte';
  import { roveRadio } from '../../ui/radio';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  const demo = demoRequested(location.search);
  /** Logged in, and not asked for the demo: the buttons talk to Lichess. */
  const real = $derived(!demo && auth.me !== null);
  const opponent = $derived(OPPONENTS.find((o) => o.id === play.opponent) ?? OPPONENTS[0]!);
  const control = $derived(controlById(play.control));
  const waiting = $derived(lobby.phase !== 'idle');
  const kind = $derived(play.rated ? 'classificata' : 'amichevole');

  /** The player's rating for games of a speed, as Lichess shows it. */
  function rating(speed: string): string {
    const found = auth.me?.ratings[speed === 'Rapid' ? 'rapid' : 'classical'];
    return found ? ` · ${found.rating}${found.provisional ? '?' : ''}` : '';
  }

  $effect(() => {
    const board = stage.board;
    if (!board) return;
    board.host.setAttribute('aria-label', 'Scacchiera, posizione iniziale');
    board.setOrientation('white');
    board.setPosition();
  });
  $effect(() => showLight({ type: 'ambient' }));
  // While we look for an opponent the light breathes, slowly.
  $effect(() => {
    light.breathing = lobby.phase === 'seeking' || lobby.phase === 'challenging';
    return () => (light.breathing = false);
  });
  $effect(() => {
    void [play.control, play.opponent, play.rated, play.level, play.friend];
    rememberChoices();
  });

  // The time that passes: for the wait, and for the pause Lichess asks after too many requests.
  let now = $state(Date.now());
  const paused = $derived(real && traffic.pausedUntil > now);
  $effect(() => {
    const until = traffic.pausedUntil;
    if (!waiting && until <= Date.now()) return;
    now = Date.now();
    const timer = setInterval(() => {
      now = Date.now();
      // Nothing left to count: the timer stops with the pause.
      if (!waiting && until <= now) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  });
  const clock = (ms: number): string => {
    const total = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };

  function start(): void {
    if (opponent.id === 'random') seek();
    else if (opponent.id === 'computer') playComputer();
    else challengeFriend(play.friend);
  }
</script>

<section class={['zone left', { waiting }]} aria-labelledby="ask-time" in:zoneIn out:zoneOut>
  <h2 class="ask" id="ask-time">Quanto tempo hai?</h2>
  <div class="times" role="radiogroup" aria-labelledby="ask-time">
    {#each TIME_CONTROLS as option, i (option.id)}
      <button
        type="button"
        role="radio"
        aria-checked={play.control === option.id}
        tabindex={play.control === option.id ? 0 : -1}
        disabled={waiting}
        onclick={() => (play.control = option.id)}
        onkeydown={(e) => roveRadio(e, i, TIME_CONTROLS.length, (n) => (play.control = TIME_CONTROLS[n]!.id))}
      >
        <strong class="wide">{option.label}</strong>
        <span>{option.speed}{real ? rating(option.speed) : ''}</span>
      </button>
    {/each}
  </div>
</section>

<section class={['zone right', { waiting }]} aria-labelledby="ask-who" in:zoneIn out:zoneOut>
  <h2 class="ask" id="ask-who">Contro chi?</h2>
  <div class="who" role="radiogroup" aria-labelledby="ask-who">
    {#each OPPONENTS as option, i (option.id)}
      <button
        type="button"
        role="radio"
        aria-checked={play.opponent === option.id}
        tabindex={play.opponent === option.id ? 0 : -1}
        disabled={waiting}
        onclick={() => (play.opponent = option.id)}
        onkeydown={(e) => roveRadio(e, i, OPPONENTS.length, (n) => (play.opponent = OPPONENTS[n]!.id))}
      >
        <Icon name={option.icon} active={play.opponent === option.id} />
        <span><strong>{option.title}</strong>{option.detail}</span>
      </button>
    {/each}
  </div>

  {#if real && !waiting && !hub.elsewhere}
    <div class="fine">
      {#if opponent.id === 'computer'}
        <Segmented
          label="Livello del computer"
          options={AI_LEVELS.map((n) => ({ id: String(n), name: String(n) }))}
          value={String(play.level)}
          onchange={(id) => (play.level = Number(id))}
        />
        <p class="soft">Livello {play.level} di 8. Contro il computer non ci sono punti in gioco.</p>
      {:else}
        {#if opponent.id === 'friend'}
          <input
            type="text"
            class="friend"
            aria-label="Nome utente del tuo amico su Lichess"
            placeholder="Nome utente su Lichess"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            maxlength="30"
            bind:value={play.friend}
            onkeydown={(e) => e.key === 'Enter' && start()}
          />
        {/if}
        <Segmented
          label="Tipo di partita"
          options={[
            { id: 'rated', name: 'Classificata' },
            { id: 'casual', name: 'Amichevole' },
          ]}
          value={play.rated ? 'rated' : 'casual'}
          onchange={(id) => (play.rated = id === 'rated')}
        />
        {#if opponent.id === 'random' && !play.rated}
          <p class="soft">Un’amichevole aspetta che qualcuno la scelga dalla lista: può volerci molto di più.</p>
        {/if}
      {/if}
    </div>
  {/if}

  {#if real && !hub.elsewhere}
    {#each lobby.incoming as challenge (challenge.id)}
      <div class="challenge" role="group" aria-label="Sfida di {challenge.name}">
        <p>
          <strong>{challenge.name}</strong>{challenge.rating ? ` ${challenge.rating}` : ''} ti sfida:
          <span class="wide">{challenge.time}</span>, {challenge.rated ? 'classificata' : 'amichevole'}
        </p>
        <button type="button" class="b primary" disabled={lobby.accepting !== ''} onclick={() => acceptChallenge(challenge.id)}>
          {lobby.accepting === challenge.id ? (lobby.accepted ? 'Accettata: arriva la partita…' : 'Accetto…') : 'Accetta'}
        </button>
        <button type="button" class="b" disabled={lobby.accepting !== ''} onclick={() => declineChallenge(challenge.id)}>Rifiuta</button>
      </div>
    {/each}
  {/if}

  <div class="go">
    {#if demo}
      <p class="soft">Demo, senza account: parte una partita di esempio.</p>
      <button type="button" class="b primary main" onclick={startDemoGame}>{opponent.action}</button>
    {:else if !auth.me}
      {#if auth.problem}
        <p class="problem" role="alert">{auth.problem}</p>
      {/if}
      <button type="button" class="b primary main" disabled={auth.busy || auth.going} onclick={login}>
        {auth.busy ? 'Accesso in corso…' : auth.going ? 'Vado su Lichess…' : 'Accedi con Lichess'}
      </button>
      <button type="button" class="quiet demo" onclick={startDemoGame}>Prova la demo</button>
    {:else if hub.elsewhere}
      <p class="problem">La partita è nell’altra scheda: Lichess ne segue una sola alla volta.</p>
      <button type="button" class="b primary main" onclick={playHere}>Gioca qui</button>
    {:else if waiting}
      <div class="wait" role="status">
        <p class="elapsed wide" aria-hidden="true">{clock(now - lobby.since)}</p>
        <p>
          {#if lobby.phase === 'starting'}
            Preparo la partita…
          {:else if !hub.live}
            {hub.down ? 'Lichess non risponde: continuo a provare. Controlla la rete, oppure annulla.' : 'Mi collego a Lichess…'}
          {:else if lobby.phase === 'challenging'}
            Aspetto la risposta di {lobby.friend} per una {control.label} {kind}
          {:else}
            Cerco un avversario per una {control.label} {kind}
          {/if}
        </p>
      </div>
      {#if lobby.phase !== 'starting'}
        <button type="button" class="b main" onclick={cancelWait}>Annulla</button>
      {/if}
    {:else}
      {#if paused}
        <p class="problem" role="status">Troppe richieste: Lichess chiede una pausa. Si riparte tra {clock(traffic.pausedUntil - now + 999)}.</p>
      {:else if lobby.problem}
        <p class="problem" role="alert">{lobby.problem}</p>
      {:else if hub.refused}
        <p class="problem" role="alert">{hub.refused}</p>
      {:else if !hub.live}
        <!-- Not connected yet, or no longer: said before anything is pressed. -->
        <p class="problem" role="status">{hub.down ? 'Lichess non risponde: continuo a provare da solo.' : 'Mi collego a Lichess…'}</p>
      {/if}
      <button type="button" class="b primary main" disabled={paused} onclick={start}>{opponent.action}</button>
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
  .go .problem {
    font-size: 1rem;
  }
  /* While waiting the choices stay where they are, quieter: only opacity changes. */
  .waiting .times,
  .waiting .who {
    opacity: 0.5;
  }
  .waiting .times button[aria-checked='true'] {
    opacity: 1;
  }
  .times button:disabled,
  .who button:disabled {
    cursor: default;
  }
  .fine {
    display: grid;
    /* The column is as wide as the zone, whatever its controls would like. */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s3);
    justify-items: start;
    margin-bottom: var(--s5);
  }
  .fine p {
    font-size: var(--small);
    text-wrap: balance;
  }
  .friend {
    width: 100%;
  }
  .challenge {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2);
    margin-bottom: var(--s4);
    padding-top: var(--s3);
    border-top: 1px solid var(--line);
  }
  .challenge p {
    flex: 1 1 100%;
    min-width: 0;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
  .wait p {
    font-size: 1.1rem;
    text-wrap: balance;
  }
  .wait .elapsed {
    font-size: min(5.4rem, 100cqw / 4.2);
    font-weight: 640;
    line-height: 1;
    margin-bottom: var(--s3);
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
