<script lang="ts">
  /*
   * Before a game: two questions, answered with large type. The time controls
   * are the biggest thing on the screen; the opponent and the one main action
   * stand on the other side of the board. While an opponent is being looked
   * for the screen stays the same: only the action changes into the wait.
   */
  import { untrack } from 'svelte';

  import { auth, login, type RatedSpeed } from '../../lichess/auth.svelte';
  import { hub, playHere } from '../../lichess/events.svelte';
  import { traffic } from '../../lichess/http.svelte';
  import { demoRequested } from '../../lichess/mode';
  import { acceptChallenge, cancelWait, challengeFriend, declineChallenge, lobby, playComputer, seek } from '../../play/lobby.svelte';
  import { favouritesNow, starClock } from '../../play/favourites.svelte';
  import { AI_LEVELS, controlById, inQuickPool, inWords, MAX_FAVOURITES, MAX_INCREMENT, MAX_MINUTES, MODES, NEAREST_RAPID, opponentFor, OPPONENTS, parseControl, PROPOSED, refusal, SPEEDS, type Opponent, type TimeControl } from '../../play/options';
  import { ownChoices, play, rememberChoices, startDemoGame } from '../../play/session.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import { FLAW_SENTENCE, remedyOf } from '../../review/lately';
  import { lookLately, recent } from '../../review/lately.svelte';
  import { hrefFor } from '../../ui/route';
  import { dueOnes, newOnes, training } from '../../train/store.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { more } from '../../ui/more';
  import { light, showLight } from '../../ui/light.svelte';
  import { roveRadio } from '../../ui/radio';
  import Segmented from '../../ui/Segmented.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  const demo = demoRequested(location.search);
  /** Logged in, and not asked for the demo: the buttons talk to Lichess. */
  const real = $derived(!demo && auth.me !== null);
  /** Nobody has logged in, and the demo was not asked for: the first thing a new person sees. */
  const guest = $derived(!demo && auth.me === null);
  const control = $derived(controlById(play.control));
  /**
   * Who is played. With a Blitz a stranger cannot be met from an app like
   * this one: the choice moves to the friend or the computer, the last one
   * used, and comes back by itself with a Rapid (`opponentFor`).
   */
  const opponent = $derived(OPPONENTS.find((o) => o.id === opponentFor(control, play.opponent, play.other)) ?? OPPONENTS[0]!);
  /** Why a stranger cannot be met with this clock: said under «Avversario casuale», which is off. */
  const noStranger = $derived(refusal(control, 'random'));
  /** Why the main action is off, when it is. */
  const cannot = $derived(refusal(control, opponent.id));
  const waiting = $derived(lobby.phase !== 'idle');
  const kind = $derived(play.rated ? 'classificata' : 'amichevole');

  function pick(id: Opponent['id']): void {
    if (id !== 'random') play.other = id;
    // With a stranger chosen and not allowed, the stranger stays the choice for the slower clocks.
    if (id === 'random' || play.opponent !== 'random' || !noStranger) play.opponent = id;
  }
  const offOf = (option: Opponent): boolean => option.id === 'random' && noStranger !== null;
  /** The opponents that can be chosen now, for the arrows. */
  const choosable = $derived(OPPONENTS.filter((o) => o.id !== 'random' || !noStranger));

  /** The player's rating for games of a speed, as Lichess shows it. */
  function rating(speed: string): string {
    const found = auth.me?.ratings[speed.toLowerCase() as RatedSpeed];
    return found ? ` · ${found.rating}${found.provisional ? '?' : ''}` : '';
  }

  /* ---------- the clocks ---------- */
  const favourites = $derived(favouritesNow().map(controlById));
  const starred = (id: string): boolean => favouritesNow().includes(id);
  const full = $derived(favouritesNow().length >= MAX_FAVOURITES);
  /** The three ways of playing, each with what it is and every clock it offers: all in sight, nothing to open. */
  const modes = $derived(
    SPEEDS.map((speed) => ({
      speed,
      ...MODES[speed],
      clocks: [...PROPOSED[speed].main, ...PROPOSED[speed].faster],
      main: PROPOSED[speed].main.length,
      /** The clock chosen is of this kind: its name and its icon are lit. */
      here: control.speed === speed,
    })),
  );
  /** The clock chosen is one of those a mode proposes: it is lit there, and only there. */
  const proposed = $derived(Object.values(PROPOSED).some((group) => [...group.main, ...group.faster].some((c) => c.id === control.id)));
  /** A clock of mine, neither proposed nor a favourite: it is shown on the row of «Scegli tu». */
  const own = $derived(!proposed && !starred(control.id));
  /** A favourite is lit only when no mode shows the same clock: what is chosen is marked in one place. */
  const litFavourite = (id: string): boolean => !proposed && control.id === id;
  /** The two fields are open: only when I ask for them. A clock of mine already chosen is said on their row. */
  let choosing = $state(false);
  // svelte-ignore state_referenced_locally
  let minutes = $state(control.minutes);
  // svelte-ignore state_referenced_locally
  let seconds = $state(control.increment);

  /** Chooses a clock. The fields of «Scegli tu» follow it. */
  function choose(id: string): void {
    const next = parseControl(id);
    if (!next) return;
    play.control = next.id;
    minutes = next.minutes;
    seconds = next.increment;
  }
  const whole = (value: unknown, max: number): number => Math.max(0, Math.min(max, Math.round(Number(value)) || 0));
  /** The clock written in the two fields, when it is one Lichess takes. */
  const written = $derived(parseControl(`${whole(minutes, MAX_MINUTES)}+${whole(seconds, MAX_INCREMENT)}`));
  function write(): void {
    if (written) choose(written.id);
  }
  /** One more favourite did not fit: said until something else is pressed. */
  let noRoom = $state(false);
  function star(id: string): void {
    noRoom = !starClock(id);
  }
  const starName = (c: TimeControl): string => (starred(c.id) ? `Togli ${c.label} dai preferiti` : full ? `Aggiungi ${c.label} ai preferiti: ne hai già ${MAX_FAVOURITES}, togline uno prima` : `Aggiungi ${c.label} ai preferiti`);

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
    void [play.control, play.opponent, play.rated, play.level, play.friend, play.other];
    rememberChoices();
  });
  // Two accounts in one browser: the friend one of them challenged is not suggested to the other.
  $effect(() => {
    const id = auth.me?.id;
    if (id && !demo) untrack(() => ownChoices(id));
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

  /*
   * One line before playing: what goes wrong most often in my last games, and where to train it.
   * It is read from the games this browser holds (`review/lately`): no request, no engine. It is
   * help, so `assistance` decides: with a game, a search or the state unknown it is not there.
   */
  $effect(() => {
    if (allowed('review')) void lookLately();
  });
  const advice = $derived.by(() => {
    const found = recent.flaw;
    if (!found || guest || waiting || hub.elsewhere || !allowed('review') || !allowed('engine')) return null;
    const remedy = remedyOf(found.flaw, dueOnes(training.list, training.today).length + newOnes(training.list).length > 0);
    return { flaw: found.flaw, sentence: FLAW_SENTENCE[found.flaw], text: remedy.text, href: allowed(remedy.needs) ? hrefFor(remedy.section, ...(remedy.rest ? remedy.rest.split('/') : [])) : null };
  });

  function start(): void {
    if (cannot) return;
    if (opponent.id === 'random') seek();
    else if (opponent.id === 'computer') playComputer();
    else challengeFriend(play.friend);
  }
</script>

<section class={['zone left', { waiting }]} aria-labelledby="ask-time" in:zoneIn out:zoneOut>
  <h2 class="ask" id="ask-time">In che modalità?</h2>
  <div class="clocks" data-chosen={control.id} {@attach more}>
    <div class="list">
      {#if favourites.length > 0}
        <div class="mode favourites here">
          <Icon name="star" active />
          <h3 id="favourites">I tuoi preferiti</h3>
          <div class="times" role="radiogroup" aria-labelledby="favourites">
            {#each favourites as option, i (option.id)}
              <button
                type="button"
                role="radio"
                class="fav"
                aria-checked={litFavourite(option.id)}
                tabindex={litFavourite(option.id) || (i === 0 && !favourites.some((f) => litFavourite(f.id))) ? 0 : -1}
                disabled={waiting}
                onclick={() => choose(option.id)}
                onkeydown={(e) => roveRadio(e, i, favourites.length, (n) => choose(favourites[n]!.id))}
              >
                <strong class="wide">{option.label}</strong>
                <span>{option.speed}</span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
      {#each modes as mode (mode.speed)}
        <div class={['mode', { here: mode.here }]} data-speed={mode.speed}>
          <Icon name={mode.icon} active={mode.here} />
          <h3 id="mode-{mode.speed}" title={mode.about}>{mode.speed}{#if real && rating(mode.speed)}<span class="rating"><span class="sr-only">, il tuo punteggio </span>{rating(mode.speed).slice(3)}</span>{/if}</h3>
          <p class="about">{mode.about}</p>
          <div class="times" role="radiogroup" aria-labelledby="mode-{mode.speed}">
            {#each mode.clocks as option, i (option.id)}
              {#if i === mode.main}<i class="br" aria-hidden="true"></i><span class="faster">Più veloci</span>{/if}
              <button
                type="button"
                role="radio"
                class={{ small: i >= mode.main }}
                aria-checked={control.id === option.id}
                tabindex={control.id === option.id || (i === 0 && !mode.clocks.some((c) => c.id === control.id)) ? 0 : -1}
                disabled={waiting}
                onclick={() => choose(option.id)}
                onkeydown={(e) => roveRadio(e, i, mode.clocks.length, (n) => choose(mode.clocks[n]!.id))}
              >
                <strong class="wide">{option.label}</strong>
              </button>
            {/each}
          </div>
        </div>
      {/each}
      <div class={['mode own', { here: own || choosing, open: choosing }]}>
        <Icon name="sliders-horizontal" />
        <button type="button" class="more" aria-expanded={choosing} aria-controls="own-clock" disabled={waiting} onclick={() => (choosing = !choosing)}>
          <strong>Scegli tu minuti e secondi</strong>
          {#if own && !choosing}
            <span class="mine"><b class="wide">{control.label}</b> {control.speed}</span>
          {:else if !choosing}
            <span class="soft">per esempio 20+10, 45+15</span>
          {/if}
        </button>
        {#if choosing}
          <div class="fields" id="own-clock">
            <label>
              <span>Minuti</span>
              <input type="number" min="0" max={MAX_MINUTES} step="1" inputmode="numeric" disabled={waiting} bind:value={minutes} oninput={write} />
            </label>
            <label>
              <span>Secondi per mossa</span>
              <input type="number" min="0" max={MAX_INCREMENT} step="1" inputmode="numeric" disabled={waiting} bind:value={seconds} oninput={write} />
            </label>
            {#if !written}<p class="says" role="status">Serve almeno un minuto, o qualche secondo per mossa.</p>{/if}
          </div>
        {/if}
      </div>
      <!--
        What the clock chosen means, in words, and its star: small, under the list. The figures
        themselves are said once, where they are lit.
      -->
      <div class="chosen">
        <p class="words" aria-live="polite">{inWords(control)}</p>
        <button type="button" class="quiet star" aria-pressed={starred(control.id)} aria-label={starName(control)} title={starName(control)} disabled={waiting} onclick={() => star(control.id)}>
          <Icon name="star" active={starred(control.id)} /><span>{starred(control.id) ? 'Tra i preferiti' : 'Aggiungi ai preferiti'}</span>
        </button>
        {#if noRoom}<p class="soft room" role="status">Al massimo {MAX_FAVOURITES} preferiti: per aggiungerne un altro togline uno.</p>{/if}
      </div>
    </div>

  </div>
</section>

<section class={['zone right', { waiting, guest }]} aria-labelledby="ask-who" in:zoneIn out:zoneOut>
  {#if guest}
    <!--
      A new person: what this is and the two things to press, before any choice.
      The opponents would be choices that lead nowhere until the access is made.
    -->
    <div class="hello">
      <h2 class="welcome" id="ask-who">Gioca su Lichess, da qui.</h2>
      <p class="what">
        Scacchi è un altro modo di usare Lichess: giochi le tue partite, le rivedi con l’analisi e ti alleni sui tuoi errori, senza cambiare pagina.
      </p>
    </div>
  {:else}
  <h2 class="ask" id="ask-who">Contro chi?</h2>
  <div class="who" role="radiogroup" aria-labelledby="ask-who">
    {#each OPPONENTS as option (option.id)}
      <div class={['one', { off: offOf(option) }]}>
        <button
          type="button"
          role="radio"
          aria-checked={opponent.id === option.id}
          tabindex={opponent.id === option.id ? 0 : -1}
          disabled={waiting || offOf(option)}
          aria-describedby={offOf(option) ? 'no-stranger' : undefined}
          onclick={() => pick(option.id)}
          onkeydown={(e) => roveRadio(e, choosable.indexOf(option), choosable.length, (n) => pick(choosable[n]!.id))}
        >
          <Icon name={option.icon} active={opponent.id === option.id} />
          <span><strong>{option.title}</strong>{offOf(option) ? '' : option.detail}</span>
        </button>
        {#if offOf(option)}
          <!-- Off, and said why, with the nearest clock that would do one press away. -->
          <p class="why" id="no-stranger">
            {control.speed === 'Bullet' ? 'Non con questo tempo.' : noStranger}
            {#if control.speed !== 'Bullet'}
              Il più vicino è <button type="button" class="near wide" disabled={waiting} onclick={() => choose(NEAREST_RAPID)}>{NEAREST_RAPID}</button>
            {/if}
          </p>
        {/if}
      </div>
    {/each}
  </div>
  {/if}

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

  {#if advice}
    <div class="lately" data-flaw={advice.flaw}>
      <p class="flaw">{advice.sentence}</p>
      {#if advice.href}<a class="train" href={advice.href}><Icon name="barbell" />{advice.text}</a>{/if}
    </div>
  {/if}

  <div class="go">
    {#if demo}
      <p class={cannot ? 'problem' : 'soft'} role={cannot ? 'status' : undefined}>{cannot ?? 'Demo, senza account: parte una partita di esempio.'}</p>
      <button type="button" class="b primary main" disabled={cannot !== null} onclick={startDemoGame}>{opponent.action}</button>
    {:else if !auth.me}
      {#if auth.problem}
        <p class="problem" role="alert">{auth.problem}</p>
      {/if}
      <button type="button" class="b primary main" disabled={auth.busy || auth.going} aria-describedby="why-login" onclick={login}>
        {auth.busy ? 'Accesso in corso…' : auth.going ? 'Vado su Lichess…' : 'Accedi con Lichess'}
      </button>
      <p class="soft" id="why-login">Serve per giocare e per leggere le tue partite. La password la scrivi solo su lichess.org: qui non arriva mai.</p>
      <button type="button" class="b try" disabled={auth.busy || auth.going} aria-describedby="why-try" onclick={startDemoGame}>Prova subito, senza account</button>
      <p class="soft" id="why-try">Una partita contro un avversario d’esempio; anche le altre sezioni si aprono, con partite d’esempio.</p>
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
        {#if lobby.phase === 'seeking' && hub.live && !inQuickPool(control)}
          <!-- Said while looking, not before: this clock is not among those Lichess pairs in seconds. -->
          <p class="soft slow">{control.label} non è tra i tempi dell’accoppiamento rapido di Lichess: l’avversario può arrivare più lentamente.</p>
        {/if}
      </div>
      {#if lobby.phase !== 'starting'}
        <button type="button" class="b main" onclick={cancelWait}>Annulla</button>
      {/if}
    {:else}
      {#if cannot}
        <p class="problem" role="status">{cannot}</p>
      {:else if paused}
        <p class="problem" role="status">Troppe richieste: Lichess chiede una pausa. Si riparte tra {clock(traffic.pausedUntil - now + 999)}.</p>
      {:else if lobby.problem}
        <p class="problem" role="alert">{lobby.problem}</p>
      {:else if hub.refused}
        <p class="problem" role="alert">{hub.refused}</p>
      {:else if !hub.live}
        <!-- Not connected yet, or no longer: said before anything is pressed. -->
        <p class="problem" role="status">{hub.down ? 'Lichess non risponde: continuo a provare da solo.' : 'Mi collego a Lichess…'}</p>
      {/if}
      <button type="button" class="b primary main" disabled={paused || cannot !== null} onclick={start}>{opponent.action}</button>
    {/if}
  </div>
</section>

<style>
  /* The choice sits in the middle of the height, the question stays at the top. */
  .who {
    margin: auto 0;
  }
  /*
   * The ways of playing, one under the other like the opponents across the board: a name, what
   * it is, and every clock it offers. What is chosen is lit where it is, once.
   */
  .clocks {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    /* The height is known to what is inside: in a low zone the list gives way, air first. */
    container: clocks / size;
    /* With four favourites and my own clock open in a low window it scrolls, and shows it. */
    overflow-y: auto;
    scrollbar-width: none;
    /* Room for the outline of the focus, which a box that scrolls would cut. */
    margin-inline: -4px;
    padding-inline: 4px;
  }
  /* While I write my own clock only the mode it falls in says what it is: the fields take that room. */
  .list:has(.own.open) .mode:not(.here) .about {
    display: none;
  }
  .list {
    margin: auto 0;
  }
  .mode {
    display: grid;
    grid-template-columns: clamp(2.5rem, 15cqw, 3.6rem) minmax(0, 1fr);
    align-items: center;
    padding: 0.8rem 0 0.7rem;
    border-top: 1px solid var(--line);
    color: var(--soft);
  }
  .mode.own {
    border-bottom: 1px solid var(--line);
  }
  .mode > :global(.icon) {
    width: 2rem;
    height: 2rem;
  }
  .mode.here > :global(.icon) {
    color: var(--board-light);
  }
  .mode h3,
  .more strong {
    font-size: clamp(1.05rem, (100cqw - 2.6rem) / 9.4, 1.35rem);
    font-weight: 600;
    line-height: 1.3;
  }
  .mode.here h3,
  .mode.here .more {
    color: var(--ink);
  }
  .rating {
    margin-left: 0.6em;
    font-weight: 400;
    color: var(--soft);
  }
  .about {
    grid-column: 2;
    font-size: 1rem;
    text-wrap: balance;
  }
  /* The clocks of a mode: large figures in a line, that goes onto a second one where the zone is narrow. */
  .times {
    display: flex;
    flex-wrap: wrap;
    grid-column: 2;
    align-items: center;
    gap: 0 0.35rem;
    /* The first figure starts where the name above it starts. */
    margin: 0.3rem 0 0 -0.7rem;
  }
  .times [role='radio'] {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: var(--hit);
    padding: 0 0.7rem;
    border-radius: var(--r-control);
    color: var(--ink);
    /* Unchosen clocks are the same ink, dimmed: only opacity changes. */
    opacity: 0.56;
    transition: opacity var(--quick);
  }
  .times [role='radio']:hover,
  .times [role='radio']:focus-visible {
    opacity: 1;
  }
  /* The one chosen, as in every choice among a few: the colour of the light squares. */
  .times [role='radio'][aria-checked='true'] {
    background: var(--board-light);
    color: var(--on-light);
    opacity: 1;
  }
  .times strong {
    font-size: 1.75rem;
    font-weight: 760;
    line-height: 1.1;
  }
  .times .small strong {
    font-size: 1.25rem;
  }
  .fav span {
    /* On the line of the figures beside it, whose letters sit lower than their box. */
    padding-top: 0.25rem;
    font-size: 1rem;
  }
  /* The quicker ones of a mode: a line of their own, smaller, under the name that says what they are. */
  .br {
    flex-basis: 100%;
  }
  .faster {
    margin: 0 0.2rem 0 0.7rem;
    font-size: 1rem;
  }
  .favourites .times {
    margin-top: 0.1rem;
  }
  .more {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s4);
    min-height: var(--hit);
    align-content: center;
    text-align: left;
  }
  .more span {
    font-size: 1rem;
  }
  .more .mine b {
    font-size: 1.25rem;
    font-weight: 760;
  }
  .fields {
    display: grid;
    grid-column: 2;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: end;
    gap: var(--s2) var(--s4);
    padding: var(--s1) 0 var(--s2);
  }
  .fields label {
    display: grid;
    gap: var(--s1);
    font-size: 1rem;
    color: var(--soft);
  }
  .fields input {
    width: 100%;
    font-size: 1.5rem;
    font-weight: 600;
    /* The arrows of the browser are not ours: the keys ↑ and ↓ still count. */
    appearance: textfield;
  }
  .fields input::-webkit-inner-spin-button,
  .fields input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }
  /* A label is one line: on two, «Minuti» and the field beside it would no longer start together. */
  .fields label span {
    white-space: nowrap;
  }
  .says {
    grid-column: 1 / -1;
    font-size: 1.05rem;
    text-wrap: balance;
  }

  /* What the clock chosen means, and its star: one quiet line under the list. */
  .chosen {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0 var(--s3);
    margin-top: var(--s2);
    color: var(--soft);
  }
  .words {
    font-size: 1rem;
    text-wrap: balance;
  }
  .star[aria-pressed='true'] {
    color: var(--ink);
  }
  .room {
    grid-column: 1 / -1;
    font-size: var(--small);
  }

  /* Before playing: what goes wrong lately, as large as the two questions, and where to train it. */
  .lately {
    display: grid;
    justify-items: start;
    gap: var(--s1);
    margin-bottom: var(--s4);
  }
  .flaw {
    font-size: clamp(1.25rem, (100cqw - 1rem) / 14, 1.9rem);
    font-weight: 640;
    line-height: 1.15;
    text-wrap: balance;
  }
  .train {
    display: inline-flex;
    align-items: center;
    gap: var(--s2);
    min-height: var(--hit);
    font-size: 1.15rem;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.35em;
  }
  .train :global(.icon) {
    width: 1.35rem;
    height: 1.35rem;
  }

  .who [role='radio'] {
    display: grid;
    grid-template-columns: clamp(2.5rem, 15cqw, 3.6rem) 1fr;
    align-items: center;
    width: 100%;
    padding: 1.05rem 0;
    border-top: 1px solid var(--line);
    color: var(--soft);
  }
  .who .one:last-child {
    border-bottom: 1px solid var(--line);
  }
  .who [role='radio']:disabled {
    opacity: 0.5;
  }
  .who .why {
    margin: -0.7rem 0 var(--s4);
    padding-left: clamp(2.5rem, 15cqw, 3.6rem);
    font-size: 1rem;
    text-wrap: balance;
  }
  .near {
    min-height: 0;
    padding: 0.1rem 0.5rem;
    border-radius: 0.5rem;
    background: var(--fill);
    font-weight: 700;
  }
  .who [role='radio'] :global(.icon) {
    width: 2rem;
    height: 2rem;
  }
  .who strong {
    display: block;
    font-size: clamp(1.05rem, (100cqw - 2.6rem) / 9.4, 1.35rem);
    font-weight: 600;
    line-height: 1.3;
  }
  .who [role='radio']:hover:not(:disabled),
  .who [role='radio'][aria-checked='true'] {
    color: var(--ink);
  }
  .who [role='radio'][aria-checked='true'] :global(.icon) {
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
  .waiting .clocks,
  .waiting .who {
    opacity: 0.5;
  }
  .clocks button:disabled,
  .who button:disabled {
    cursor: default;
  }
  .slow {
    margin-top: var(--s2);
    font-size: var(--small);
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
  /* A new person: the words large and few, in the middle of the zone; the two actions stay at the bottom, where they always are. */
  .hello {
    display: grid;
    gap: var(--s3);
    margin: auto 0;
  }
  .welcome {
    max-width: 12ch;
    font-size: clamp(2rem, 100cqw / 9, 3.4rem);
    font-weight: 720;
    line-height: 1.02;
    text-wrap: balance;
  }
  .what {
    max-width: 36ch;
    font-size: 1.15rem;
    line-height: 1.4;
    text-wrap: pretty;
  }
  .try {
    min-height: 3.2rem;
    margin-top: var(--s2);
    border-radius: var(--r-main);
    font-size: 1.08rem;
  }
  @media (max-height: 700px) {
    .welcome {
      font-size: clamp(1.8rem, 100cqw / 11, 2.5rem);
    }
    .what {
      font-size: 1.05rem;
    }
  }
  .who span {
    text-wrap: balance;
  }
  /*
   * A low zone: first the air between the parts; then only the mode I am in says what it is (the
   * others say it as soon as one of their clocks is chosen).
   */
  @container clocks (max-height: 52rem) {
    .mode {
      padding: 0.5rem 0 0.4rem;
    }
    .times {
      margin-top: 0.1rem;
    }
  }
  /* A narrow zone is a low one sooner: its lines are shorter and there are more of them. */
  @container clocks (max-height: 44rem) or ((max-width: 22rem) and (max-height: 70rem)) {
    .mode {
      padding: 0.3rem 0 0.2rem;
    }
    .mode:not(.here) .about {
      display: none;
    }
    .times {
      margin-top: 0;
    }
    .times strong {
      font-size: 1.45rem;
    }
    .times .small strong {
      font-size: 1.15rem;
    }
    .chosen {
      margin-top: 0;
    }
    /* The star is its icon; its words stay for who cannot see it (`aria-label`, `title`). */
    .chosen .star span {
      display: none;
    }
  }
  /* Lower still: no mode says what it is, the answer in words stays. */
  @container clocks (max-height: 36rem) or ((max-width: 22rem) and (max-height: 47rem)) {
    .about {
      display: none;
    }
    .mode {
      padding: 0.15rem 0 0.1rem;
    }
  }
  /* A narrow zone: the clocks take the whole width, under the icon too, and stand closer. */
  @container clocks (max-width: 22rem) {
    .mode {
      grid-template-columns: 2.4rem minmax(0, 1fr);
    }
    .mode > :global(.icon) {
      width: 1.6rem;
      height: 1.6rem;
    }
    .times {
      grid-column: 1 / -1;
      gap: 0;
      margin-left: -0.45rem;
    }
    .times [role='radio'] {
      padding: 0 0.45rem;
    }
    .faster {
      margin: 0 0.1rem 0 0.45rem;
    }
    .more span.soft {
      display: none;
    }
    /* A favourite is its figures: its mode lights up below as soon as it is chosen. */
    .fav span {
      display: none;
    }
    .fields {
      grid-column: 1 / -1;
      gap: var(--s2) var(--s3);
    }
    /* «Secondi per mossa» takes two lines here: the two fields still stand on one line, at the bottom. */
    .fields label span {
      white-space: normal;
    }
  }

  /* On the phone the zone is as tall as what it holds: nothing to measure the height against. */
  :global(.narrow-layout) .clocks {
    flex: none;
    container-type: inline-size;
  }
  :global(.narrow-layout) .list {
    margin: var(--s4) 0;
  }
  :global(.narrow-layout) .who {
    margin: var(--s4) 0;
  }
</style>
