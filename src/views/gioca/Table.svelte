<script lang="ts">
  /*
   * A game in progress. The opponent on one side of the board, the player on
   * the other, each with a clock in very large type standing on a column of
   * light as tall as the time left. During a live game nothing here judges a
   * move: the light shows time, and only time (see the fair-play skill).
   */
  import type { Color } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { timeLeft, untilNextSecond } from '../../play/clock';
  import { leaveGame, offerDraw, onOpponentMove, play, playMine, resign, type Ending, type Game } from '../../play/session.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { isLow } from '../../ui/light';
  import { light, type ColumnState } from '../../ui/light.svelte';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import Captured from './Captured.svelte';
  import ClockFace from './ClockFace.svelte';
  import MoveList from './MoveList.svelte';

  let { game }: { game: Game } = $props();

  const me = $derived(game.me);
  const them = $derived(opposite(game.me));
  const toMove = $derived(game.ending ? null : game.turn);

  /* ---------- time ---------- */
  // Advances exactly when a shown second changes: one timer, no polling.
  let now = $state(performance.now());
  $effect(() => {
    const clock = game.clock;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = (): void => {
      // A local copy: reading `now` here would make this effect depend on what it writes.
      const at = performance.now();
      now = at;
      const wait = clock && untilNextSecond(clock, at);
      if (wait) timer = setTimeout(tick, wait + 4);
    };
    tick();
    return () => clearTimeout(timer);
  });
  const left = (color: Color): number => (game.clock ? timeLeft(game.clock, color, now) : 0);
  const low = (color: Color): boolean => !!game.clock && isLow(left(color), game.clock.initial);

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
    // Correspondence counts days: the column is the time for this move.
    const days = (game.control.days ?? 0) * 86_400_000;
    const column = (color: Color): ColumnState =>
      clock
        ? { remaining: clock.remaining[color], total: clock.initial, running: clock.running === color, at: clock.at }
        : { remaining: days, total: days, running: toMove === color, at: performance.now() };
    light.columns = { left: column(them), right: column(me) };
  });

  /* ---------- board ---------- */
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    // The position comes from the game only when this screen takes the board;
    // after that every move is played on it, one by one.
    untrack(() => {
      board.host.setAttribute('aria-label', 'Scacchiera della partita');
      board.setOrientation(game.me);
      board.setPosition(game.fen, game.lastMove, 'good');
    });
    const detach = attachInput(board, {
      movable: () => {
        const current = play.game;
        return current && !current.ending && current.turn === current.me ? current.me : null;
      },
      onMove: (move, meta) => {
        const kind = playMine(move);
        if (kind) void board.play(move, kind, meta);
        else if (play.game) board.setPosition(play.game.fen, play.game.lastMove, 'good');
      },
    });
    const forget = onOpponentMove((move, kind) => void board.play(move, kind));
    return () => {
      detach();
      forget();
    };
  });

  // In one column the game starts from the top: the opponent, then the board.
  $effect(() => {
    if (document.documentElement.classList.contains('narrow-layout')) window.scrollTo(0, 0);
  });

  /* ---------- actions ---------- */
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

  const HEADLINE: Readonly<Record<'won' | 'lost' | 'drawn', string>> = { won: 'Hai vinto', lost: 'Hai perso', drawn: 'Patta' };
  const result = $derived(game.ending ? outcome(game.ending) : null);
  function outcome(ending: Ending): { headline: string; detail: string } {
    const result = ending.winner === null ? 'drawn' : ending.winner === me ? 'won' : 'lost';
    const detail = {
      mate: 'Scacco matto',
      resign: result === 'won' ? 'L’avversario ha abbandonato' : 'Hai abbandonato',
      time: result === 'won' ? 'L’avversario ha finito il tempo' : 'Hai finito il tempo',
      stalemate: 'Stallo',
      draw: 'Materiale insufficiente per dare matto',
    }[ending.reason];
    return { headline: HEADLINE[result], detail };
  }
</script>

<section class={['zone left them', { go: toMove === them }]} aria-label="Avversario" in:zoneIn out:zoneOut>
  <p class="ask">{game.players[them].name}</p>
  <p class="soft">{game.players[them].rating}</p>
  <Captured color={me} roles={game.lost[me]} />
  <div class="end">
    {#if game.clock}
      <ClockFace ms={left(them)} label="Tempo dell’avversario" active={toMove === them} low={low(them)} />
    {:else}
      <p class={['days wide', { active: toMove === them }]}>{game.control.label}</p>
      <p class="soft">per ogni mossa</p>
    {/if}
  </div>
</section>

<section class={['zone right mine', { go: toMove === me }]} aria-label="La tua partita" in:zoneIn out:zoneOut>
  <MoveList sans={game.sans} />
  <div class="self">
    <Captured color={them} roles={game.lost[them]} />
    <p class="ask">{game.players[me].name}</p>
    <p class="soft">{game.players[me].rating}</p>
  </div>
  {#if game.ending}
    <div class="result" role="status">
      <p class="headline wide">{result?.headline}</p>
      <p>{result?.detail}</p>
    </div>
    <button type="button" class="b primary main" onclick={leaveGame}>Nuova partita</button>
  {:else}
    {#if game.clock}
      <ClockFace ms={left(me)} label="Il tuo tempo" active={toMove === me} low={low(me)} />
    {:else}
      <div>
        <p class={['days wide', { active: toMove === me }]}>{game.control.label}</p>
        <p class="soft">per ogni mossa</p>
      </div>
    {/if}
    <div class="actions">
      <button type="button" class="b" onclick={offerDraw}><Icon name="handshake" />Patta</button>
      <button type="button" class="b" onclick={askResign} aria-live="polite">
        <Icon name="flag" />{sure ? 'Confermi? Abbandona' : 'Abbandona'}
      </button>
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
  .mine > :global(.clock),
  .mine > div:has(.days) {
    margin: 1.3rem 0 1.7rem;
  }
  .days {
    color: var(--soft);
    font-size: min(5.4rem, 100cqw / 4.6);
    font-weight: 640;
    line-height: 1;
    white-space: nowrap;
  }
  .days.active {
    color: var(--ink);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2);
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
  :global(.narrow-layout) .mine > :global(.clock),
  :global(.narrow-layout) .mine > div:has(.days) {
    margin: 0;
  }
  :global(.narrow-layout) .mine > :global(.moves),
  :global(.narrow-layout) .actions,
  :global(.narrow-layout) .result,
  :global(.narrow-layout) .mine > :global(.b.main) {
    grid-column: 1 / -1;
    order: 1;
    margin-top: var(--s4);
  }
  :global(.narrow-layout) .result {
    margin-bottom: 0;
  }
</style>
