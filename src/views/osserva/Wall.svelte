<script lang="ts">
  /*
   * A round on the wall: one game on the large board, with its players,
   * clocks and moves beside it, and all the others as small boards that fill
   * the rest of the width. A click on a small one swaps it with the large one.
   * Everything shown is what Lichess sent: positions, clocks, results, and its
   * own evaluation when the PGN carries one.
   */
  import { INITIAL_FEN } from 'chessops/fen';
  import { tick, untrack } from 'svelte';

  import { motion } from '../../board/motion';
  import { toItalian } from '../../board/notation';
  import { italianOf } from '../../openings/italian';
  import { pathOf, restOf } from '../../openings/route';
  import { inDemo } from '../../lichess/who.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import { aheadBy, leadInWords, LEVEL, materialAt } from '../../play/material';
  import { follow } from '../../ui/follow';
  import { more } from '../../ui/more';
  import { navKey, stepTo } from '../../ui/keys';
  import { fly } from '../../ui/fly';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import Retry from '../../ui/Retry.svelte';
  import { hrefFor } from '../../ui/route';
  import { remember } from '../../ui/router.svelte';
  import { stage } from '../../ui/stage.svelte';
  import Transport from '../../ui/Transport.svelte';
  import Waiting from '../../ui/Waiting.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';
  import { betweenColours } from '../../review/sentence';
  import { clockText, columnsFor, fullName, scoreOf, seenAt, squaresOf, type Player } from '../../watch/round';
  import { openRound, retryRound, swapOnWall, wall } from '../../watch/wall.svelte';
  import Tile from './Tile.svelte';

  let { roundId, gameId }: { roundId: string; gameId: string } = $props();

  $effect(() => {
    const id = roundId;
    // Going back to the list closes the round and its stream; another round replaces it.
    return untrack(() => openRound(id));
  });

  const bigId = $derived(gameId && wall.games[gameId] ? gameId : (wall.order[0] ?? ''));
  const big = $derived(bigId ? wall.games[bigId] : undefined);
  const small = $derived(wall.order.filter((id) => id !== bigId));
  const over = $derived(big !== undefined && big.result !== '*');
  /** How many half-moves of the large game are on the board. */
  const ply = $derived(big ? (wall.shown === null ? Math.max(0, big.ply) : Math.min(wall.shown, big.ucis.length)) : 0);
  const following = $derived(wall.shown === null);
  const toMove = $derived(big?.fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const metaOf = (p: Player, color: 'white' | 'black'): string => [p.title, p.rating, p.fed, color === 'white' ? 'Bianco' : 'Nero'].filter(Boolean).join(' · ');
  /** Who is ahead on material in the position on the large board: counted on its pieces, nothing asked. */
  const material = $derived(big ? materialAt(big.ucis.length > 0 ? seenAt(big.ucis, ply).fen : big.fen) : LEVEL);

  const rows = $derived(
    Array.from({ length: Math.ceil((big?.sans.length ?? 0) / 2) }, (_, i) => ({
      number: i + 1,
      white: big!.sans[i * 2]!,
      black: big!.sans[i * 2 + 1],
    })),
  );

  /** The first moves of a finished game, as far as an opening usually goes: the three ways open there. */
  const OPENING_PLIES = 12;
  const opening = $derived(over && big && big.sans.length > 0 && allowed('openings') ? hrefFor('aperture', ...restOf('white', pathOf(big.sans, OPENING_PLIES))) : '');
  /** Between two others no side is mine: the colours by name (`betweenColours`). */
  const verdict = $derived(big?.eval && allowed('eval') ? betweenColours(big.eval.mate !== undefined ? { mate: big.eval.mate } : { cp: big.eval.cp ?? 0 }) : '');
  const resultText = $derived(big?.result === '1-0' ? 'Ha vinto il Bianco.' : big?.result === '0-1' ? 'Ha vinto il Nero.' : big?.result === '½-½' ? 'Patta.' : '');

  /* ---------- the large board ---------- */
  let drawn: { id: string; ply: number; fen: string } | undefined;
  $effect(() => {
    const board = stage.board;
    if (!board) return;
    showLight({ type: 'ambient' });
    const game = big;
    const at = ply;
    untrack(() => {
      if (!game) {
        board.host.setAttribute('aria-label', 'Scacchiera');
        board.setOrientation('white');
        board.setPosition(INITIAL_FEN);
        drawn = undefined;
        return;
      }
      board.host.setAttribute('aria-label', `Scacchiera: ${fullName(game.white.name)} contro ${fullName(game.black.name)}`);
      board.setOrientation('white');
      // Until the moves arrive only the position is known.
      const seen = game.ucis.length > 0 ? seenAt(game.ucis, at) : { fen: game.fen, move: squaresOf(game.lastMove), mate: false };
      if (drawn && drawn.id === game.id && drawn.fen === seen.fen && board.fen === seen.fen) return;
      const kind = seen.mate ? 'mate' : 'good';
      const next = drawn && drawn.id === game.id && at === drawn.ply + 1 && board.fen === drawn.fen;
      const move = game.ucis.length > 0 ? seenAt(game.ucis, at).move : undefined;
      if (next && move && board.position.isLegal(move)) void board.play(move, kind, { brief: true, lift: 'plain' }).catch(() => board.setPosition(seen.fen, seen.move, kind));
      else board.setPosition(seen.fen, seen.move, kind);
      drawn = { id: game.id, ply: at, fen: seen.fen };
    });
  });

  /* ---------- looking back through the large game ---------- */
  function show(to: number): void {
    if (!big) return;
    const last = big.ucis.length;
    const at = Math.max(0, Math.min(last, to));
    wall.shown = at >= last ? null : at;
  }

  let list = $state<HTMLOListElement>();
  $effect(() => {
    void ply;
    void rows.length;
    const el = list;
    if (!el) return;
    void tick().then(() => {
      const here = el.querySelector<HTMLElement>('.here');
      if (!here) return void (el.scrollTop = 0);
      // Only the list scrolls: the page never moves for this.
      const top = here.offsetTop - el.offsetTop;
      if (top < el.scrollTop || top + here.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, top - el.clientHeight / 2);
    });
  });

  function onkeydown(e: KeyboardEvent): void {
    if (!big) return;
    const key = navKey(e);
    if (!key || key.second || key.step === 'toggle') return;
    e.preventDefault();
    show(stepTo(key.step, ply, 0, big.ucis.length));
  }

  /* ---------- the wall fills the room it has ---------- */
  let grid = $state<HTMLDivElement>();
  let room = $state({ width: 0, height: 0, rem: 16 });
  $effect(() => {
    const el = grid;
    if (!el) return;
    const measure = (): void => {
      const style = getComputedStyle(el);
      const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      room = { width: el.clientWidth - pad, height: el.clientHeight - pad, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) };
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  });
  const narrow = $derived(stage.frame?.narrow ?? false);
  const fit = $derived(
    columnsFor(small.length, {
      width: room.width,
      height: room.height,
      gap: room.rem * 0.5,
      rowGap: room.rem * 0.5,
      caption: room.rem * 3,
      min: room.rem * 6.6,
      max: room.rem * 20,
      comfortable: room.rem * 7.4,
    }),
  );

  /* ---------- a small board and the large one change places ---------- */
  const flights: (() => void)[] = [];
  const still = (): boolean => motion.calm || document.documentElement.classList.contains('narrow-layout');
  $effect(() => () => {
    for (const stop of flights) stop();
  });

  function choose(id: string, from: DOMRect): void {
    const leaving = big;
    const coming = wall.games[id];
    const frame = stage.frame;
    if (!leaving || !coming || id === leaving.id) return;
    swapOnWall(leaving.id, id);
    remember('osserva', roundId, id);
    if (still() || !frame) return;
    // One movement: the small board grows onto the large one while the large one shrinks into its place.
    const large = { left: frame.x, top: frame.y, width: frame.size };
    const seen = leaving.ucis.length > 0 ? seenAt(leaving.ucis, ply) : { fen: leaving.fen, move: undefined };
    for (const stop of flights.splice(0)) stop();
    flights.push(fly({ fen: seen.fen, orientation: 'white' }, large, from, true));
    flights.push(fly({ fen: coming.fen, orientation: 'white' }, from, large, true));
  }
</script>

<svelte:window {onkeydown} />

{#snippet player(p: Player, color: 'white' | 'black')}
  <div class={['player', { turn: !over && toMove === color }]} data-side={color}>
    <p class="name" title={fullName(p.name)}>{fullName(p.name)}</p>
    <p class="meta soft">
      {metaOf(p, color)}{#if aheadBy(material, color) > 0}<b class="wide lead" data-lead={aheadBy(material, color)} title="{leadInWords(material)}."><span aria-hidden="true">+{aheadBy(material, color)}</span><span class="sr-only">{leadInWords(material)}</span></b>{/if}
    </p>
    {#if big && over}
      <p class="clock wide" aria-label="Punti: {scoreOf(big.result, color)}">{scoreOf(big.result, color)}</p>
    {:else if p.clock !== undefined}
      <p class="clock wide" role="timer" aria-label="Orologio: {clockText(p.clock)}">
        {#each [...clockText(p.clock)] as char, i (i)}<span class={{ colon: char === ':' }} aria-hidden="true">{char}</span>{/each}
      </p>
    {:else}
      <p class="clock wide" aria-hidden="true">&nbsp;</p>
    {/if}
  </div>
{/snippet}

<section
  class="zone right wall"
  aria-label="Il turno"
  data-round={roundId}
  data-big={bigId}
  data-ply={ply}
  data-status={wall.status}
  data-trouble={wall.trouble}
  data-stream={wall.stream}
  data-moved={wall.moved}
  data-games={wall.order.length}
  in:zoneIn
  out:zoneOut
>
  <div class="cols">
    <div class="near" {@attach more}>
      <a class="quiet back" href={hrefFor('osserva')}><Icon name="arrow-left" />Trasmissioni</a>

      {#if wall.trouble === 'forbidden'}
        <h2 class="headline">Lichess non lo permette.</h2>
        <p class="say">Questo turno non è pubblico: qui si vedono solo le trasmissioni che Lichess dà a tutti.</p>
      {:else if wall.trouble === 'missing'}
        <h2 class="headline">Questo turno non c’è.</h2>
        {#if inDemo()}
          <p class="say">Nella demo c’è un solo turno registrato: quello in diretta nell’elenco.</p>
        {:else}
          <p class="say">Lichess non lo trova: forse l’indirizzo è cambiato, o la trasmissione è stata tolta.</p>
        {/if}
      {:else if wall.trouble === 'rate' && wall.status !== 'ready'}
        <h2 class="headline">Un momento.</h2>
        <p class="say">Troppe richieste: Lichess chiede una pausa di un minuto. Poi apro il turno, da solo.</p>
      {:else if wall.trouble === 'offline' && wall.status !== 'ready'}
        <h2 class="headline">Lichess non risponde.</h2>
        <p class="say">Il turno si legge da Lichess, e adesso non arriva. Riprovo da solo.</p>
        <Retry onclick={retryRound} />
      {:else if wall.trouble !== '' && wall.status !== 'ready'}
        <!-- Lichess did answer, with an error: nothing tries again by itself. -->
        <h2 class="headline">Lichess non lo manda.</h2>
        <p class="say">Ha risposto con un errore anche dopo tre tentativi: non dipende dalla tua rete. Riprova tra poco.</p>
        <Retry onclick={retryRound} />
      {:else if wall.status !== 'ready'}
        <!-- Being asked: the first time, or after «Riprova». -->
        <p class="say soft" role="status">Chiedo il turno a Lichess…</p>
        <Waiting purpose="watch" what="il turno" since={wall.since} onretry={retryRound} name="round" />
      {:else if wall.status === 'ready' && !big}
        <p class="tour soft">{wall.info?.tourName}</p>
        <h2 class="headline">{wall.info?.roundName}</h2>
        <p class="say">Lichess non ha ancora le partite di questo turno.</p>
      {:else}
        <!-- The round first: a long name of a tournament is what gets shortened. -->
        <p class="tour soft" title="{wall.info?.roundName ?? ''} · {wall.info?.tourName ?? ''}">{wall.info ? `${wall.info.roundName} · ${wall.info.tourName}` : ' '}</p>
        {#if big}
          {@render player(big.black, 'black')}
          <ol class="moves narrow" aria-label="Mosse" bind:this={list} {@attach more} {@attach follow}>
            {#each rows as row (row.number)}
              <li>
                <span class="n">{row.number}</span>
                <button type="button" class={{ here: ply === row.number * 2 - 1 }} aria-current={ply === row.number * 2 - 1 ? 'step' : undefined} onclick={() => show(row.number * 2 - 1)}>{toItalian(row.white)}</button>
                {#if row.black}
                  <button type="button" class={{ here: ply === row.number * 2 }} aria-current={ply === row.number * 2 ? 'step' : undefined} onclick={() => show(row.number * 2)}>{toItalian(row.black)}</button>
                {/if}
              </li>
            {/each}
          </ol>
          {@render player(big.white, 'white')}
          <div class="steps">
            <Transport
              label="Le mosse della partita"
              canBack={ply > 0}
              canForward={!following}
              onback={() => show(ply - 1)}
              onforward={() => show(ply + 1)}
              onstart={() => show(0)}
              onend={() => show(Infinity)}
            />
          </div>

          <div class="foot">
            <p class="state" role="status">
              {#if wall.stream === 'down'}
                Connessione persa, sto riprovando.
              {:else if !following}
                <button type="button" class="quiet" onclick={() => show(Infinity)}><Icon name="caret-right" />{over ? 'Vai alla fine' : 'Torna alla diretta'}</button>
              {:else if over}
                {resultText}
              {:else if wall.stream === 'live'}
                In diretta.
              {:else}
                &nbsp;
              {/if}
            </p>
            {#if verdict}<p class="soft opening">Valutazione di Lichess: <span class="wide">{verdict}</span></p>{/if}
            {#if big.opening}<p class="soft opening" title={italianOf(big.opening)}>{italianOf(big.opening)}</p>{/if}
            <p class="links">
              {#if opening}<a class="quiet" href={opening}><Icon name="tree-structure" />Le tre vie su questa apertura</a>{/if}
              {#if big.url}<a class="quiet" href={big.url} target="_blank" rel="noopener noreferrer"><Icon name="arrow-up-right" />Apri su Lichess</a>{/if}
            </p>
          </div>
        {/if}
      {/if}
    </div>

    <div
      class="grid"
      {@attach more}
      role="group"
      aria-label="Le altre partite"
      data-cols={fit.cols}
      data-fits={fit.fits}
      bind:this={grid}
      style:grid-template-columns={narrow ? undefined : `repeat(${fit.cols}, minmax(0, ${fit.side}px))`}
    >
      {#each small as id (id)}
        <Tile {id} onchoose={choose} />
      {/each}
    </div>
  </div>
</section>

<style>
  /* Beside the player who is ahead on material, and only there. */
  .lead {
    margin-left: 0.7em;
    color: var(--ink);
    font-weight: 700;
  }
  .cols {
    display: flex;
    flex: 1 1 0;
    gap: clamp(1rem, 3.2cqw, 2.8rem);
    min-height: 0;
  }
  /* When the window is too low for all of it the column scrolls, and says so (`ui/more.ts`); the list of moves gives way first. */
  .near {
    display: flex;
    flex: 0 0 clamp(14.5rem, 27cqw, 21rem);
    flex-direction: column;
    gap: var(--s2);
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: none;
  }
  .near > :global(*) {
    flex: none;
  }
  .grid {
    display: grid;
    flex: 1 1 0;
    grid-template-columns: repeat(auto-fill, minmax(8.4rem, 1fr));
    align-content: start;
    justify-content: space-between;
    gap: 0.5rem;
    overflow-y: auto;
    min-width: 0;
    /* Room for the ring of the board under the pointer or the focus. */
    padding: 5px;
    scrollbar-width: thin;
  }
  .back {
    align-self: flex-start;
  }
  /* The name of a tournament is as long as its organisers made it: it takes a second line, it is never cut. */
  .tour {
    min-height: 1.3em;
    line-height: 1.3;
    text-wrap: balance;
  }
  .headline {
    font-size: clamp(2rem, 11cqw, 3.4rem);
    font-weight: 740;
    line-height: 1;
    text-wrap: balance;
  }
  .say {
    max-width: 34ch;
    font-size: 1.12rem;
    line-height: 1.35;
    text-wrap: pretty;
  }
  .player {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-size: clamp(1.25rem, 7cqw, 1.7rem);
    font-weight: 700;
    line-height: 1.15;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
  .clock {
    height: 1.1em;
    /* The first digit stands in a cell wider than itself: it is pulled back to the edge of the names. */
    margin-left: -0.07em;
    color: var(--soft);
    font-size: clamp(2.2rem, 13cqw, 3.5rem);
    font-weight: 700;
    line-height: 1.1;
    white-space: nowrap;
  }
  .player.turn .clock,
  .clock[aria-label^='Punti'] {
    color: var(--ink);
  }
  .clock span {
    display: inline-block;
    width: 0.8em;
    text-align: center;
  }
  .clock .colon {
    width: 0.34em;
  }
  .moves {
    flex: 1 1 0;
    overflow-y: auto;
    min-height: 3.9rem;
    margin: var(--s2) 0;
    padding: 0;
    border-block: 1px solid var(--line);
    font-size: 1.12rem;
    line-height: 1.95;
    list-style: none;
    scrollbar-width: none;
  }
  .moves li {
    display: grid;
    grid-template-columns: 2.6rem 5.6rem 5.6rem;
  }
  .moves .n {
    color: var(--soft);
  }
  .moves button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--soft);
    font: inherit;
    font-weight: 560;
    text-align: left;
    cursor: pointer;
  }
  .moves button:hover,
  .moves .here {
    color: var(--ink);
  }
  .moves .here {
    font-weight: 760;
  }
  /* Through the moves of the large game: small, under the player at the bottom. */
  .steps :global(.b.icon) {
    width: 2.4rem;
    min-height: 2.4rem;
    border-radius: 0.7rem;
  }
  .foot {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .state {
    min-height: var(--hit);
    display: flex;
    align-items: center;
    font-weight: 620;
  }
  .opening {
    line-height: 1.3;
    text-wrap: pretty;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s4);
    min-height: var(--hit);
  }

  /* A low window: the clocks and the air give way, so that what is said under the game stays in view. */
  @media (max-height: 700px) {
    .clock {
      font-size: clamp(1.9rem, 10cqw, 2.5rem);
    }
    .moves {
      margin: var(--s1) 0;
      line-height: 1.7;
    }
    .state,
    .links {
      min-height: 2.2rem;
    }
  }

  /* A zone too narrow for both: the game first, the wall below it. */
  @container (max-width: 27rem) {
    .cols {
      flex-direction: column;
    }
    .near {
      flex: none;
    }
    .moves {
      flex: none;
      height: 7.8rem;
    }
    .grid {
      flex: 1 1 12rem;
    }
  }
  :global(.narrow-layout) .cols {
    flex-direction: column;
  }
  :global(.narrow-layout) .near {
    flex: none;
  }
  :global(.narrow-layout) .moves {
    flex: none;
    height: 7.8rem;
  }
  :global(.narrow-layout) .grid {
    flex: none;
    overflow: visible;
  }
</style>
