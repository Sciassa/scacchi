<script lang="ts">
  /*
   * A game in progress. The opponent on one side of the board, the player on
   * the other, each with a clock in very large type standing on a column of
   * light as tall as the time left. During a live game nothing here judges a
   * move: the light shows time, and only time (see the fair-play skill).
   */
  import { openProfile } from '../../profile/card.svelte';
  import { who } from '../../lichess/who.svelte';
  import { more } from '../../ui/more';
  import type { Color } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { replay, type Step } from '../../board/replay';
  import { timeLeft, untilNextTick } from '../../play/clock';
  import { cancelWait, challengeFriend, playComputer, seek } from '../../play/lobby.svelte';
  import { aheadBy, leadInWords, materialAt } from '../../play/material';
  import { opponentFor, parseControl, refusal } from '../../play/options';
  import { verdict } from '../../play/outcome';
  import {
    CHAT_MAX,
    abortGame,
    answerDraw,
    answerTakeback,
    claimDraw,
    claimVictory,
    leaveGame,
    offerDraw,
    onBoard,
    play,
    playMine,
    proposeTakeback,
    readChat,
    resign,
    sayInChat,
    setPremove,
    telling,
    type Game,
  } from '../../play/session.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { navKey, stepTo } from '../../ui/keys';
  import { hrefFor } from '../../ui/route';
  import { isLow } from '../../ui/light';
  import { light, type ColumnState } from '../../ui/light.svelte';
  import { stage } from '../../ui/stage.svelte';
  import Transport from '../../ui/Transport.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Captured from './Captured.svelte';
  import ClockFace from './ClockFace.svelte';
  import MoveList from './MoveList.svelte';

  let { game }: { game: Game } = $props();

  /** Changes only when another game takes this screen, not at every move. */
  const serial = $derived(game.serial);
  const me = $derived(game.me);
  const them = $derived(opposite(game.me));
  const toMove = $derived(game.ending ? null : game.turn);
  /** A game on Lichess, with everything a real game can do. */
  const real = $derived(game.id !== null);
  /** Until both sides have moved the game can still be called off. */
  const early = $derived(game.sans.length < 2);

  /* ---------- time ---------- */
  // Advances exactly when what a clock shows changes: one timer, no polling.
  let now = $state(performance.now());
  $effect(() => {
    const clock = game.clock;
    // The countdowns before the first move and for a claim count in seconds.
    const counting = game.firstMoveBy !== null || game.claimAt !== null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = (): void => {
      // A local copy: reading `now` here would make this effect depend on what it writes.
      const at = performance.now();
      now = at;
      const wait = untilNextTick(clock, at) ?? (counting ? 250 : null);
      if (wait) timer = setTimeout(tick, Math.min(wait, counting ? 250 : wait) + 4);
    };
    tick();
    return () => clearTimeout(timer);
  });
  const left = (color: Color): number => timeLeft(game.clock, color, now);
  const low = (color: Color): boolean => isLow(left(color), game.clock.initial);
  /** Under twenty seconds on my clock nothing lifts off the board: the pieces only slide. */
  const hurried = (): boolean => timeLeft(game.clock, game.me, Date.now()) < 20_000;
  const seconds = (until: number): number => Math.max(0, Math.ceil((until - now) / 1000));

  /* ---------- light: the two columns, and nothing else ---------- */
  $effect(() => {
    light.live = true;
    return () => {
      light.live = false;
      light.columns = null;
    };
  });
  $effect(() => {
    const clock = game.clock;
    const column = (color: Color): ColumnState => ({
      remaining: clock.remaining[color],
      total: clock.initial,
      running: clock.running === color,
      at: clock.at,
    });
    light.columns = { left: column(them), right: column(me) };
  });

  /* ---------- looking back at the moves already played ---------- */
  /**
   * How many moves of the game are on the board while I look back; null: the
   * game as it is now. Only positions that were on this board already: no
   * engine, no hint, nothing the game has not shown (see the fair-play
   * skill). Clocks, light, sounds and notices go on as if I were not looking.
   */
  let viewing = $state<number | null>(null);
  const total = $derived(game.sans.length);
  /** The game as positions. Read only when looking back: nothing is computed for a move that is just played. */
  const past = (): Step[] => {
    try {
      return replay(play.game?.sans ?? []);
    } catch {
      return [];
    }
  };
  /** The board as the game is now. */
  function showNow(): void {
    const current = play.game;
    if (current) stage.board?.setPosition(current.fen, current.lastMove, 'good');
  }
  /** `quick`: a key is being held down, and the positions go by without an animation each. */
  function look(to: number, quick = false): void {
    const board = stage.board;
    const current = play.game;
    if (!board || !current) return;
    const count = current.sans.length;
    const at = Math.max(0, Math.min(count, to));
    const from = viewing ?? count;
    if (at === from) return;
    const steps = past();
    const step = steps[at - 1];
    if (at > 0 && !step) return;
    viewing = at >= count ? null : at;
    // One move on from what the board shows is played; anything else is shown at once.
    if (step && !quick && at === from + 1 && board.fen === step.fenBefore) void board.play(step.move, 'good', { brief: true });
    else if (at >= count) showNow();
    else board.setPosition(step ? step.fen : (steps[0]?.fenBefore ?? current.fen), step?.move, 'good');
  }
  function backToGame(): void {
    if (viewing === null) return;
    viewing = null;
    showNow();
  }
  /**
   * Pieces taken and points of material, of the position on the board: the
   * one I am looking at when I look back. Counted on the pieces, nothing else.
   */
  const material = $derived.by(() => {
    if (viewing === null) return materialAt(game.fen);
    const steps = past();
    return materialAt(viewing > 0 ? (steps[viewing - 1]?.fen ?? game.fen) : (steps[0]?.fenBefore ?? game.fen));
  });
  // Another game: nothing of the one before is being looked at.
  $effect(() => {
    void serial;
    viewing = null;
  });

  /* ---------- board ---------- */
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    // A new game may arrive while this screen is still leaving with the old
    // one (another game, found at once): the board is taken again for it.
    void serial;
    // The position comes from the game only when this screen takes the board;
    // after that every move is played on it, one by one.
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera della partita');
      board.setOrientation(game.me);
      showNow();
    });
    const detach = attachInput(board, {
      // A position of the past is only looked at: nothing can be moved there.
      movable: () => {
        const current = play.game;
        return viewing === null && current && !current.ending && current.turn === current.me ? current.me : null;
      },
      onMove: (move, meta) => {
        const kind = playMine(move);
        if (kind) void board.play(move, kind, { ...meta, brief: true, lift: hurried() ? 'none' : 'shadow' });
        else showNow();
      },
      // While the opponent thinks, one move can be chosen in advance.
      premovable: () => {
        const current = play.game;
        return viewing === null && current && !current.ending && current.turn !== current.me ? current.me : null;
      },
      onPremove: setPremove,
    });
    // While I look back, the first touch on the board brings the game back and plays nothing.
    const onTouch = (e: PointerEvent): void => {
      if (viewing === null || e.button !== 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      backToGame();
    };
    board.host.addEventListener('pointerdown', onTouch, true);
    const forget = onBoard((event) => {
      if (event.type === 'sync') {
        // The position I am looking at is still one of the game: it stays.
        if (viewing !== null && viewing < (play.game?.sans.length ?? 0)) return;
        viewing = null;
        return showNow();
      }
      // A move arrives while I look back: the board goes to where the game was, and the move is played from there.
      if (viewing !== null) {
        viewing = null;
        const steps = past();
        const before = steps.at(-1);
        if (before) board.setPosition(before.fenBefore, steps.at(-2)?.move, 'good');
      }
      // A move may arrive while another one is still on its way: the new one starts at once.
      void board.play(event.move, event.kind, { brief: true, lift: hurried() ? 'none' : 'shadow' });
    });
    return () => {
      detach();
      forget();
      board.host.removeEventListener('pointerdown', onTouch, true);
      board.setPremove(null);
    };
  });
  // The move chosen in advance is of the game as it is now: on a position of the past it is not drawn.
  $effect(() => stage.board?.setPremove(viewing === null ? game.premove : null));

  // In one column the game starts from the top: the opponent, then the board.
  $effect(() => {
    if (document.documentElement.classList.contains('narrow-layout')) window.scrollTo(0, 0);
  });

  function onkeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return;
      if (viewing !== null) backToGame();
      else if (game.premove) setPremove(null);
      return;
    }
    const key = navKey(e);
    if (!key || key.second || key.step === 'toggle') return;
    e.preventDefault();
    look(stepTo(key.step, viewing ?? total, 0, total), key.held);
  }

  /* ---------- actions ---------- */
  // One thing at a time is told to Lichess: until it answers the other buttons of the game wait.
  const busy = $derived(telling.text !== '');
  // Resigning takes two presses: the first one only asks.
  let sure = $state(false);
  let sureTimer: ReturnType<typeof setTimeout> | undefined;
  function askResign(): void {
    if (sure) {
      clearTimeout(sureTimer);
      sure = false;
      resign();
      return;
    }
    sure = true;
    sureTimer = setTimeout(() => (sure = false), 4000);
  }
  $effect(() => () => clearTimeout(sureTimer));
  // Nothing of a game is carried into the next one.
  $effect(() => {
    void serial;
    sure = false;
    chatOpen = false;
    draft = '';
    sending = false;
    unsent = '';
  });

  let chatOpen = $state(false);
  function toggleChat(): void {
    chatOpen = !chatOpen;
    readChat();
  }
  /** What I am writing to the opponent, and what became of the last message. */
  let draft = $state('');
  let sending = $state(false);
  let unsent = $state('');
  let chatList: HTMLUListElement | undefined = $state();
  async function sendChat(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    sending = true;
    unsent = '';
    const of = serial;
    const why = await sayInChat(text);
    if (of !== serial) return;
    sending = false;
    unsent = why;
    // Taken by Lichess: the field is empty again. Refused: the words stay, to be sent again.
    if (!why) draft = '';
  }
  // The last message is the one in view, mine or theirs.
  $effect(() => {
    void game.chat.length;
    if (chatOpen) chatList?.scrollTo({ top: chatList.scrollHeight });
  });
  $effect(() => {
    if (chatOpen && game.unread) readChat();
  });

  const result = $derived(game.ending ? verdict(game.ending, me) : null);
  const points = $derived(
    game.ratingDiff === null ? '' : game.ratingDiff === 0 ? 'Punteggio invariato' : `${game.ratingDiff > 0 ? '+' : '−'}${Math.abs(game.ratingDiff)} punti`,
  );
  const vsComputer = $derived(real && game.opponentId === null);
  /** A game with moves is on Lichess and can be reviewed; one called off before it began is not. */
  const reviewable = $derived(real && game.id !== null && game.sans.length >= 2 && game.ending !== null && game.ending.reason !== 'aborted' && game.ending.reason !== 'no-start');

  /**
   * The clock of this game as one that can be asked for again from here, and
   * against whom: null for a game begun elsewhere with a clock this app
   * cannot play (a Bullet, half a minute).
   */
  const again = $derived.by(() => {
    const control = parseControl(game.control.id);
    if (!control) return null;
    const wanted = opponentFor(control, play.opponent, play.other);
    const opponent = wanted === 'friend' && !play.friend ? 'random' : wanted;
    return refusal(control, opponent) ? null : { control, opponent };
  });

  /** The same game again: same time, same kind, same sort of opponent. */
  function another(): void {
    const next = again;
    leaveGame();
    if (!next) return;
    play.control = next.control.id;
    if (next.opponent === 'computer') playComputer();
    else if (next.opponent === 'friend') challengeFriend(play.friend);
    else seek();
  }

  /** A rematch needs a clock a challenge can carry from here. */
  const canRematch = $derived.by(() => {
    const clock = parseControl(game.control.id);
    return clock !== null && refusal(clock, 'friend') === null;
  });

  /** A new challenge to who we have just played. */
  function rematch(): void {
    const { opponentId, control, rated } = game;
    if (!opponentId) return;
    const clock = parseControl(control.id);
    if (!clock || refusal(clock, 'friend')) return;
    leaveGame();
    cancelWait();
    play.control = clock.id;
    play.rated = rated;
    play.opponent = 'friend';
    play.friend = opponentId;
    challengeFriend(opponentId);
  }
</script>

<svelte:window {onkeydown} />

<section class={['zone left them', { go: toMove === them }]} aria-label="Avversario" in:zoneIn out:zoneOut>
  <p class="ask name" style:--n={Math.max(9, game.players[them].name.length)}>
    {#if game.players[them].ai}{game.players[them].name}{:else}<button type="button" class="who" title="Il profilo di {game.players[them].name}" onclick={() => openProfile(game.players[them].name, game.speed ?? 'rapid')}>{game.players[them].name}</button>{/if}
  </p>
  <p class="soft">{game.players[them].rating ?? ''}{game.players[them].provisional ? '?' : ''}</p>
  <Captured color={me} roles={material.lost[me]} lead={aheadBy(material, them)} said={leadInWords(material, me)} />
  <div class="end">
    <ClockFace ms={left(them)} label="Tempo dell’avversario" active={toMove === them} low={low(them)} />
  </div>
</section>

<section class={['zone right mine', { go: toMove === me }]} aria-label="La tua partita" data-game={game.id ?? 'demo'} in:zoneIn out:zoneOut>
  <MoveList sans={game.sans} shown={viewing ?? total} onpick={(count) => look(count)} />
  <!--
    The moves already played can be looked at again, at any moment. While a
    past position is on the board that is said, with the one way back.
  -->
  <div class={['past', { back: viewing !== null }]} data-viewing={viewing ?? ''}>
    <Transport
      label="Le mosse già giocate"
      canBack={(viewing ?? total) > 0}
      canForward={viewing !== null}
      onback={() => look((viewing ?? total) - 1)}
      onforward={() => look((viewing ?? total) + 1)}
      onstart={() => look(0)}
      onend={backToGame}
    />
    {#if viewing !== null}
      <p class="where" role="status">{viewing === 0 ? 'Posizione iniziale' : `Mossa ${viewing} di ${total}`}</p>
      <button type="button" class="b primary" onclick={backToGame}><Icon name="arrow-u-up-left" />{game.ending ? 'Torna alla fine' : 'Torna alla partita'}</button>
    {/if}
  </div>
  <div class="self">
    <Captured color={them} roles={material.lost[them]} lead={aheadBy(material, me)} said={leadInWords(material, me)} />
    <p class="ask name" style:--n={Math.max(9, game.players[me].name.length)}>
      <button type="button" class="who" title="Il tuo profilo" onclick={() => openProfile(who().username, game.speed ?? 'rapid')}>{game.players[me].name}</button>
    </p>
    <p class="soft">
      {game.players[me].rating ?? ''}{game.players[me].provisional ? '?' : ''}{#if real}{game.players[me].rating ? ' · ' : ''}{game.control.label}
        {game.rated ? 'classificata' : 'amichevole'}{/if}
    </p>
  </div>
  {#if game.ending}
    <div class="result" role="status">
      <p class="headline wide">{result?.headline}</p>
      <p>{result?.detail}</p>
      {#if points}<p class="points wide">{points}</p>{/if}
    </div>
    {#if real}
      <div class="next">
        {#if reviewable}
          <!-- The game is over: looking at it again comes first, the next one stays beside it. -->
          <a class="b primary main" href={hrefFor('rivedi', game.id ?? '')}>Rivedi</a>
          <button type="button" class="b" onclick={another}>{again ? `Un’altra ${game.control.label}` : 'Nuova partita'}</button>
        {:else}
          <button type="button" class="b primary main" onclick={another}>{again ? `Un’altra ${game.control.label}` : 'Nuova partita'}</button>
        {/if}
      </div>
      <div class="after">
        {#if !vsComputer && canRematch}
          <button type="button" class="quiet" onclick={rematch}><Icon name="arrows-down-up" />Rivincita</button>
        {/if}
        <button type="button" class="quiet" onclick={leaveGame}><Icon name="skip-back" />Cambia tempo</button>
        <a class="quiet" href="https://lichess.org/{game.id}/{me}" target="_blank" rel="noopener noreferrer">
          <Icon name="arrow-up-right" />Apri su Lichess
        </a>
      </div>
    {:else}
      <div class="next">
        <button type="button" class="b primary main" onclick={leaveGame}>Nuova partita</button>
      </div>
      <div class="after">
        <!-- The game of the demo is not on Lichess: what can be reviewed are the example games. -->
        <a class="quiet" href={hrefFor('rivedi')}><Icon name="binoculars" />Rivedi una partita d’esempio</a>
      </div>
    {/if}
  {:else}
    <ClockFace ms={left(me)} label="Il tuo tempo" active={toMove === me} low={low(me)} />

    <!-- What is asked of me and what I can ask: with two requests at once in a low window it scrolls, the requests first. -->
    <div class="asks" {@attach more}>
    <div class="status">
      {#if game.offline}
        <p class="line" role="status"><Icon name="wifi-slash" />Connessione persa, sto riprovando</p>
      {/if}
      {#if game.firstMoveBy !== null}
        <p class="line" role="status">
          {#if toMove === me}
            Hai {seconds(game.firstMoveBy)} secondi per la prima mossa, poi la partita si annulla
          {:else}
            L’avversario ha {seconds(game.firstMoveBy)} secondi per la prima mossa
          {/if}
        </p>
      {/if}
      {#if game.claimAt !== null}
        <div class="offer" role="group" aria-label="Avversario assente">
          {#if seconds(game.claimAt) > 0}
            <p>L’avversario ha lasciato la partita. Potrai reclamare la vittoria tra {seconds(game.claimAt)} secondi</p>
          {:else}
            <p>L’avversario ha lasciato la partita</p>
            <button type="button" class="b primary" disabled={busy} onclick={claimVictory}>Reclama la vittoria</button>
          {/if}
        </div>
      {/if}
      {#if game.drawable}
        <div class="offer" role="group" aria-label="Patta da reclamare">
          <p>
            {game.drawable === 'repetition' ? 'La stessa posizione per la terza volta' : 'Cinquanta mosse senza catture né spinte di pedone'}
          </p>
          <button type="button" class="b" disabled={busy} onclick={claimDraw}>Reclama la patta</button>
        </div>
      {/if}
      {#if game.draw === 'theirs'}
        <div class="offer" role="group" aria-label="Proposta di patta">
          <p>L’avversario propone la patta</p>
          <button type="button" class="b primary" disabled={busy} onclick={() => answerDraw(true)}>Accetta</button>
          <button type="button" class="b" disabled={busy} onclick={() => answerDraw(false)}>Rifiuta</button>
        </div>
      {:else if game.draw === 'mine'}
        <p class="line" role="status"><Icon name="handshake" />Hai proposto la patta</p>
      {/if}
      {#if game.takeback === 'theirs'}
        <div class="offer" role="group" aria-label="Richiesta di riprendere la mossa">
          <p>L’avversario chiede di riprendere la mossa</p>
          <button type="button" class="b primary" disabled={busy} onclick={() => answerTakeback(true)}>Accetta</button>
          <button type="button" class="b" disabled={busy} onclick={() => answerTakeback(false)}>Rifiuta</button>
        </div>
      {:else if game.takeback === 'mine'}
        <p class="line" role="status"><Icon name="arrow-u-up-left" />Hai chiesto di riprendere la mossa</p>
      {/if}
      <!-- A button of the game has been pressed: what is being told to Lichess, until it answers. -->
      {#if telling.text}
        <p class="line telling" role="status">{telling.text}</p>
      {/if}
    </div>

    <div class="actions">
      {#if real && early}
        <button type="button" class="b" disabled={busy} onclick={abortGame}><Icon name="x-circle" />Annulla partita</button>
      {:else}
        <button type="button" class="b" disabled={busy || game.draw === 'mine'} onclick={offerDraw}><Icon name="handshake" />Patta</button>
        {#if real}
          <button type="button" class="b" disabled={busy || game.takeback === 'mine'} onclick={proposeTakeback}>
            <Icon name="arrow-u-up-left" />Riprendi
          </button>
        {/if}
        <button type="button" class="b" disabled={busy} onclick={askResign} aria-live="polite">
          <Icon name="flag" />{sure ? 'Confermi? Abbandona' : 'Abbandona'}
        </button>
      {/if}
      {#if real && !vsComputer}
        <button type="button" class="quiet chat-toggle" aria-expanded={chatOpen} onclick={toggleChat}>
          <Icon name="chat-circle" active={game.unread > 0} />Chat{#if game.unread > 0}<span class="sr-only">, {game.unread} nuovi messaggi</span><i class="unread" aria-hidden="true"></i>{/if}
        </button>
      {/if}
    </div>
    {#if chatOpen}
      <ul class="chat" aria-label="Chat con l’avversario" bind:this={chatList} {@attach more}>
        {#each game.chat as message, i (i)}
          <li class={{ own: message.mine }}><b>{message.mine ? 'tu' : message.from}</b> {message.text}</li>
        {:else}
          <li class="soft">Nessun messaggio</li>
        {/each}
      </ul>
      <form class="write" onsubmit={sendChat}>
        <input type="text" bind:value={draft} maxlength={CHAT_MAX} autocomplete="off" enterkeyhint="send" placeholder="Scrivi all’avversario" aria-label="Messaggio per l’avversario" aria-describedby={unsent ? 'chat-unsent' : undefined} />
        <button type="submit" class="b" disabled={sending || draft.trim() === ''}><Icon name="paper-plane-right" />{sending ? 'Invio…' : 'Invia'}</button>
      </form>
      {#if unsent}<p class="soft unsent" id="chat-unsent" role="status">{unsent}</p>{/if}
    {/if}
    </div>
  {/if}
</section>

<style>
  /*
   * The side to move stands on a bright column: there every text is primary.
   * The strength of the column is chosen so that this text keeps AA (ui/light.ts).
   */
  .zone.go {
    --soft: var(--ink);
  }
  /* A name is as long as its owner chose: it gets smaller before it would leave its zone. */
  .name {
    font-size: clamp(max(13px, 0.9rem), 100cqw / (var(--n) * 0.68), 1.75rem);
    overflow-wrap: anywhere;
  }
  .them :global(.taken) {
    margin-top: var(--s2);
  }
  .end {
    margin-top: auto;
  }
  .mine {
    gap: 0;
  }
  .self {
    margin-top: var(--s4);
  }
  /* Looking back: the steps are always there, small; what is being looked at is said beside them. */
  .past {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s3);
    margin-top: var(--s2);
  }
  .past :global(.b.icon) {
    width: 2.4rem;
    min-height: 2.4rem;
    border-radius: 0.7rem;
  }
  .past .where {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .past > .b {
    min-height: 2.4rem;
    padding-inline: 0.9rem;
    border-radius: 0.7rem;
  }
  .mine > :global(.clock) {
    margin: 1.3rem 0 1.2rem;
  }
  /*
   * Under the clock: what is going on, and the buttons of the game. It gives way before anything
   * leaves the window: an opponent who has left and a request to take a move back, together, in
   * a laptop window, do not push «Abbandona» and the chat out. It scrolls, and its edge says so.
   * The room around it keeps the focus rings from being clipped.
   */
  .asks {
    flex: 0 1 auto;
    min-height: 3.4rem;
    margin: -0.3rem;
    padding: 0.3rem;
    overflow-y: auto;
    scrollbar-width: none;
  }
  /* What is going on besides the moves: one calm line each, under the clock. */
  .status {
    display: grid;
    gap: var(--s2);
    margin-bottom: var(--s3);
  }
  .status:empty {
    display: none;
  }
  .line {
    display: flex;
    align-items: center;
    gap: var(--s2);
    font-size: 1.05rem;
    text-wrap: balance;
  }
  .line :global(.icon) {
    flex: none;
  }
  .offer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2);
  }
  .offer p {
    flex: 1 1 100%;
    font-size: 1.15rem;
    font-weight: 600;
    text-wrap: balance;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2);
  }
  .chat-toggle {
    position: relative;
  }
  /* A message has arrived: a small dot, nothing that asks to be read now. */
  .unread {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--board-light);
  }
  .chat {
    display: grid;
    gap: var(--s1);
    max-height: 7rem;
    margin-top: var(--s3);
    overflow-y: auto;
    font-size: 1rem;
    overflow-wrap: anywhere;
  }
  .chat .own b {
    color: var(--soft);
  }
  /* The field takes the room, «Invia» keeps its own width. */
  .write {
    display: flex;
    gap: var(--s2);
    margin-top: var(--s2);
  }
  .write input {
    flex: 1 1 0;
    min-width: 0;
  }
  .write .b {
    flex: none;
  }
  .unsent {
    margin-top: var(--s1);
    font-size: 0.95rem;
  }
  .points {
    font-weight: 640;
  }
  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: var(--s3);
  }
  /* The main action takes the room, what stays beside it keeps its own width and the same height. */
  .next > :global(.b.main) {
    flex: 1 1 9rem;
    width: auto;
  }
  .next > :global(.b:not(.main)) {
    flex: none;
    padding-inline: var(--s5);
    border-radius: var(--r-main);
  }
  .after {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2) var(--s4);
    margin-top: var(--s4);
  }

  .result {
    margin: 1.3rem 0 1.7rem;
  }
  .headline {
    font-size: min(5.4rem, 100cqw / 5.2);
    font-weight: 720;
    line-height: 1;
    white-space: nowrap;
  }
  .result p + p {
    margin-top: var(--s3);
    font-size: 1.32rem;
  }

  /*
   * A low window (a laptop with the bars of the browser): the result and the actions after it
   * give way, so that the last of them, «Apri su Lichess», is still on the screen.
   */
  @media (max-height: 680px) {
    .mine > :global(.clock) {
      margin: 0.8rem 0 0.8rem;
    }
    .self {
      margin-top: var(--s3);
    }
    .result {
      margin: 0.7rem 0 0.9rem;
    }
    .headline {
      font-size: min(3.6rem, 100cqw / 5.2);
    }
    .result p + p {
      margin-top: var(--s2);
      font-size: 1.1rem;
    }
    .next > :global(.b) {
      min-height: 3.2rem;
    }
    .after {
      margin-top: var(--s3);
    }
  }

  /*
   * One column: the opponent above the board, the player right below it,
   * each as a line with the name on one side and the clock on the other.
   * Moves and actions follow.
   */
  :global(.narrow-layout) .them,
  :global(.narrow-layout) .mine {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: end;
    gap: 0 var(--s4);
  }
  :global(.narrow-layout) .them {
    order: -1;
  }
  /* Beside the clock there is less room than the zone is wide. */
  :global(.narrow-layout) .name {
    font-size: clamp(13px, (100cqw - 12.5rem) / (var(--n) * 0.68), 1.4rem);
  }
  :global(.narrow-layout) .them > * {
    grid-column: 1;
  }
  :global(.narrow-layout) .end {
    grid-area: 1 / 2 / span 3 / 3;
    margin: 0;
  }
  :global(.narrow-layout) .self {
    margin: 0;
  }
  :global(.narrow-layout) .mine > :global(.clock) {
    margin: 0;
  }
  :global(.narrow-layout) .mine > :global(.moves),
  :global(.narrow-layout) .past,
  :global(.narrow-layout) .actions,
  :global(.narrow-layout) .status,
  :global(.narrow-layout) .chat,
  :global(.narrow-layout) .after,
  :global(.narrow-layout) .result,
  :global(.narrow-layout) .next {
    grid-column: 1 / -1;
    order: 1;
    margin-top: var(--s4);
  }
  :global(.narrow-layout) .result {
    margin-bottom: 0;
  }
  /* In one column the page itself scrolls: the box steps aside and its contents take their places in the grid. */
  :global(.narrow-layout) .asks {
    display: contents;
  }
</style>
