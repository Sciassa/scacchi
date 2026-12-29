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
  import { AI_LEVELS, controlById, inQuickPool, MAX_FAVOURITES, MAX_INCREMENT, MAX_MINUTES, NEAREST_RAPID, opponentFor, OPPONENTS, parseControl, PROPOSED, refusal, speedOf, SPEEDS, type Opponent, type TimeControl } from '../../play/options';
  import { ownChoices, play, rememberChoices, startDemoGame } from '../../play/session.svelte';
  import Icon from '../../ui/Icon.svelte';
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
  /**
   * How wide a clock is in the wide face, in ems: a 1 is narrow, the other digits are not
   * («30+20» is a fifth wider than «15+10»). The favourites size themselves on this.
   */
  const widthOf = (label: string): number => [...label].reduce((sum, c) => sum + (c === '1' ? 0.47 : c === '+' ? 0.62 : 0.74), 0) * 1.04;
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
  type Category = (typeof SPEEDS)[number];
  const categoryOf = (c: TimeControl): Category => SPEEDS.find((speed) => speed === speedOf(c.minutes, c.increment)) ?? 'Blitz';
  let category = $state<Category>(categoryOf(controlById(play.control)));
  const proposed = $derived(PROPOSED[category]);
  const listed = $derived([...proposed.main, ...proposed.faster]);
  /** A clock of mine, neither proposed nor a favourite: it is shown on the row of «Scegli tu». */
  const own = $derived(!Object.values(PROPOSED).some((group) => [...group.main, ...group.faster].some((c) => c.id === control.id)) && !starred(control.id));
  /** The two fields are open: only when I ask for them. A clock of mine already chosen is said on their row. */
  let choosing = $state(false);
  // svelte-ignore state_referenced_locally
  let minutes = $state(control.minutes);
  // svelte-ignore state_referenced_locally
  let seconds = $state(control.increment);

  /** Chooses a clock. The category shown follows it; the fields of «Scegli tu» too. */
  function choose(id: string): void {
    const next = parseControl(id);
    if (!next) return;
    play.control = next.id;
    if (next.speed !== 'Bullet') category = categoryOf(next);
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

  function start(): void {
    if (cannot) return;
    if (opponent.id === 'random') seek();
    else if (opponent.id === 'computer') playComputer();
    else challengeFriend(play.friend);
  }
</script>

{#snippet starOf(c: TimeControl)}
  <button type="button" class="star" aria-pressed={starred(c.id)} aria-label={starName(c)} title={starName(c)} disabled={waiting} onclick={() => star(c.id)}>
    <Icon name="star" active={starred(c.id)} />
  </button>
{/snippet}

<section class={['zone left', { waiting }]} aria-labelledby="ask-time" in:zoneIn out:zoneOut>
  <h2 class="ask" id="ask-time">Quanto tempo hai?</h2>
  <div class="clocks">
    {#if favourites.length > 0}
      <p class="soft over" id="favourites">I tuoi preferiti</p>
      <div class={['favourites', { many: favourites.length > 2 }]} role="radiogroup" aria-labelledby="favourites">
        {#each favourites as option, i (option.id)}
          <div class={['fav', { long: option.label.length > 5 }]} style:--w={widthOf(option.label)}>
            <button
              type="button"
              role="radio"
              aria-checked={control.id === option.id}
              tabindex={control.id === option.id || (i === 0 && !favourites.some((f) => f.id === control.id)) ? 0 : -1}
              disabled={waiting}
              onclick={() => choose(option.id)}
              onkeydown={(e) => roveRadio(e, i, favourites.length, (n) => choose(favourites[n]!.id))}
            >
              <strong class="wide">{option.label}</strong>
              <span>{option.speed}{real ? rating(option.speed) : ''}</span>
            </button>
            {@render starOf(option)}
          </div>
        {/each}
      </div>
    {/if}
    {#if noRoom}<p class="soft room" role="status">Al massimo {MAX_FAVOURITES} preferiti: per aggiungerne un altro togline uno.</p>{/if}

    <Segmented label="Categoria" options={SPEEDS.map((speed) => ({ id: speed, name: speed }))} value={category} onchange={(id) => !waiting && ((category = id), (choosing = false))} />

    {#if !choosing}
      <div class="list" role="radiogroup" aria-label="Tempi {category}">
        {#each proposed.main as option, i (option.id)}
          <div class="row">
            <button
              type="button"
              role="radio"
              aria-checked={control.id === option.id}
              tabindex={control.id === option.id || (i === 0 && !listed.some((c) => c.id === control.id)) ? 0 : -1}
              disabled={waiting}
              onclick={() => choose(option.id)}
              onkeydown={(e) => roveRadio(e, i, listed.length, (n) => choose(listed[n]!.id))}
            >
              <strong class="wide">{option.label}</strong>
            </button>
            {@render starOf(option)}
          </div>
        {/each}
        {#if proposed.faster.length > 0}
          <div class="faster">
            <p class="soft">Più veloci</p>
            <div class="quick">
            {#each proposed.faster as option, i (option.id)}
              <div class="row small">
                <button
                  type="button"
                  role="radio"
                  aria-checked={control.id === option.id}
                  tabindex={control.id === option.id ? 0 : -1}
                  disabled={waiting}
                  onclick={() => choose(option.id)}
                  onkeydown={(e) => roveRadio(e, proposed.main.length + i, listed.length, (n) => choose(listed[n]!.id))}
                >
                  <strong class="wide">{option.label}</strong>
                </button>
                {@render starOf(option)}
              </div>
            {/each}
            </div>
          </div>
        {/if}
      </div>
    {/if}

    <div class={['own', { open: choosing }]}>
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
          {#if written}{@render starOf(written)}{/if}
          <p class="says" role="status">
            {#if written}
              <b class="wide">{written.label}</b> è {written.speed}{real ? rating(written.speed) : ''}.
            {:else}
              Serve almeno un minuto, o qualche secondo per mossa.
            {/if}
          </p>
        </div>
      {/if}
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
   * The clocks: my favourites very large, then the category and its few
   * clocks, then my own. A column that takes the height there is and gives
   * it first to the favourites.
   */
  .clocks {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    /* The height is known to what is inside: in a low zone the list gives way, air first. */
    container: clocks / size;
  }
  .over {
    margin-top: var(--s5);
    font-size: 1rem;
  }
  .clocks > :global(.seg) {
    flex: none;
  }
  .favourites {
    display: grid;
    margin: var(--s1) 0 var(--s6);
  }
  .favourites.many {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 var(--s5);
  }
  .fav,
  .row {
    display: flex;
    align-items: center;
    min-width: 0;
  }
  .fav [role='radio'],
  .row [role='radio'] {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 1.2rem;
    min-width: 0;
    text-align: left;
    /* Unchosen clocks are the same ink, dimmed: only opacity changes. */
    opacity: 0.56;
    transition: opacity var(--quick);
  }
  .fav [role='radio'] {
    padding: 0.2rem 0;
  }
  .fav strong {
    font-size: min(5.1rem, (100cqw - 1rem) / 7.4);
    font-weight: 760;
    line-height: 1.08;
    white-space: nowrap;
  }
  /* A wider clock is written smaller, in a line as tall as the others': what is under them stays on one line. */
  .many .fav strong {
    font-size: min(3.1rem, ((100cqw - 1.5rem) / 2 - 2.4rem) / max(3.1, var(--w, 3.1)));
    line-height: calc(min(3.1rem, ((100cqw - 1.5rem) / 2 - 2.4rem) / 3.1) * 1.08);
  }
  /* A clock of my own can be long ("120+30"): it gives up some size, not its place. */
  .fav.long strong {
    font-size: min(3.6rem, (100cqw - 1rem) / 10.5);
  }
  .many .fav.long strong {
    font-size: min(2.3rem, ((100cqw - 1.5rem) / 2 - 2.4rem) / 4.2);
    line-height: calc(min(3.1rem, ((100cqw - 1.5rem) / 2 - 2.4rem) / 3.1) * 1.08);
  }
  .fav span {
    font-size: 1.1rem;
  }
  .many .fav span {
    flex-basis: 100%;
    font-size: 1rem;
  }
  [role='radio']:hover,
  [role='radio']:focus-visible,
  [role='radio'][aria-checked='true'] {
    opacity: 1;
  }
  .star {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--hit);
    height: var(--hit);
    margin-right: -0.6rem;
    color: var(--soft);
  }
  .star :global(.icon) {
    width: 1.35rem;
    height: 1.35rem;
  }
  .star:hover,
  .star[aria-pressed='true'] {
    color: var(--ink);
  }
  .room {
    margin-bottom: var(--s3);
    font-size: var(--small);
  }
  .list {
    margin-top: var(--s4);
  }
  .row {
    border-top: 1px solid var(--line);
  }
  .row [role='radio'] {
    min-height: max(var(--hit), 3.6rem);
    align-items: center;
  }
  .row strong {
    font-size: 1.75rem;
    font-weight: 760;
    line-height: 1.1;
  }
  /*
   * The quicker clocks, smaller: each with its star right beside it, in columns that end where
   * the stars above end. In a narrow zone a clock that does not fit goes below, in its column.
   */
  .faster {
    display: flex;
    align-items: start;
    gap: 0 var(--s4);
    border-top: 1px solid var(--line);
  }
  .faster p {
    display: flex;
    flex: none;
    align-items: center;
    min-height: var(--hit);
    font-size: 1rem;
  }
  .quick {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(auto-fit, minmax(6.4rem, 1fr));
    min-width: 0;
  }
  .row.small {
    justify-content: flex-end;
    border-top: 0;
  }
  .row.small [role='radio'] {
    flex: none;
    min-height: var(--hit);
  }
  .row.small strong {
    font-size: 1.25rem;
  }
  .own {
    border-block: 1px solid var(--line);
  }
  .own.open {
    margin-top: var(--s4);
  }
  .more {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s4);
    width: 100%;
    min-height: max(var(--hit), 3.6rem);
    align-content: center;
    text-align: left;
  }
  .more strong {
    font-size: 1.1rem;
    font-weight: 600;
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
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
    align-items: end;
    gap: var(--s2) var(--s4);
    padding-bottom: var(--s3);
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
  /* In the column of the stars above it. */
  .fields .star {
    margin: 0 -0.6rem 0 0;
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
  .says b {
    font-weight: 760;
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
  /* A low zone: first the air between the parts, then the height of the rows, then the favourites side by side. */
  @container clocks (max-height: 46rem) {
    .over {
      margin-top: var(--s3);
    }
    .favourites {
      margin-bottom: var(--s4);
    }
    .list {
      margin-top: var(--s3);
    }
    .row [role='radio'],
    .more {
      min-height: var(--hit);
    }
    .row strong {
      font-size: 1.5rem;
    }
  }
  @container clocks (max-height: 37rem) {
    .over {
      margin-top: var(--s2);
    }
    .favourites {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 var(--s3);
      margin-bottom: var(--s2);
    }
    .fav [role='radio'] {
      padding: 0;
    }
    .list {
      margin-top: var(--s2);
    }
    .fav strong {
      font-size: min(2.6rem, ((100cqw - 0.75rem) / 2 - 2.4rem) / 3.1);
    }
    .fav.long strong {
      font-size: min(2rem, ((100cqw - 0.75rem) / 2 - 2.4rem) / 4.2);
    }
    .fav span {
      flex-basis: 100%;
      margin-top: -0.15rem;
      font-size: 1rem;
    }
    /* The label on a line of its own, the clocks under it in as many columns as fit. */
    .faster {
      display: block;
    }
    .faster p {
      min-height: 0;
      margin-top: var(--s2);
    }
    .quick {
      grid-template-columns: repeat(auto-fit, minmax(5.6rem, 1fr));
    }
  }

  /* A very narrow zone (a window beside another): the three categories keep their places in narrower type. */
  @container (max-width: 16.5rem) {
    .clocks > :global(.seg) {
      font-size: max(13px, 0.9rem);
      font-stretch: 88%;
    }
  }
  /* A narrow zone: the name of each speed goes under its time, on every favourite alike. */
  @container (max-width: 23rem) {
    .fav span {
      flex-basis: 100%;
      margin-top: -0.15rem;
    }
    .favourites.many {
      gap: 0 var(--s3);
    }
  }

  /* On the phone the zone is as tall as what it holds: nothing to measure the height against. */
  :global(.narrow-layout) .clocks {
    flex: none;
    container-type: inline-size;
  }
  :global(.narrow-layout) .who {
    margin: var(--s4) 0;
  }
  :global(.narrow-layout) .fav strong {
    font-size: 2.5rem;
  }
  :global(.narrow-layout) .many .fav strong {
    font-size: 1.9rem;
  }
</style>
