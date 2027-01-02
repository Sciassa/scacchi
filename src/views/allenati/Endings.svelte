<script lang="ts">
  /*
   * Perfect endings. The tablebase of Lichess knows how every position with
   * seven pieces or fewer ends: each square a piece can go to carries what
   * the move comes to, and the opponent answers with the best defence.
   * Everything said here is an answer of the tablebase, or the rules.
   */
  import { more } from '../../ui/more';
  import { Chess } from 'chessops/chess';
  import { makeFen, parseFen } from 'chessops/fen';
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';

  import { attachInput } from '../../board/input';
  import { motion } from '../../board/motion';
  import { toItalian } from '../../board/notation';
  import { LichessError } from '../../lichess/http.svelte';
  import { inDemo } from '../../lichess/who.svelte';
  import { allowed } from '../../play/assistance.svelte';
  import { allGames, archive } from '../../review/archive.svelte';
  import { bestReply, endingsOf, entryFor, FAMOUS, moveSays, resultsFrom, resultTone, saysOf, type Ending, type Result, type Table } from '../../train/endings';
  import { askTable } from '../../train/table';
  import Icon from '../../ui/Icon.svelte';
  import { paced } from '../../ui/pace.svelte';
  import { showLight } from '../../ui/light.svelte';
  import Retry from '../../ui/Retry.svelte';
  import Waiting from '../../ui/Waiting.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  let { id }: { id?: string | undefined } = $props();

  /* ---------- which endings there are ---------- */
  let mine = $state.raw<Ending[]>([]);
  $effect(() => {
    void archive.list.length;
    let current = true;
    void allGames().then((games) => {
      if (current) mine = endingsOf(games).slice(0, 12);
    });
    return () => (current = false);
  });
  const ending = $derived([...FAMOUS, ...mine].find((entry) => entry.id === id) ?? (id === undefined || FAMOUS.some((entry) => entry.id === id) ? FAMOUS[0]! : null));
  const open = $derived(allowed('tablebase'));

  /* ---------- the position, and what the tablebase says of it ---------- */
  interface Played {
    readonly fen: string;
    readonly san: string;
    readonly mine: boolean;
  }
  let fen = $state('');
  let table = $state.raw<Table | null>(null);
  let status = $state<'asking' | 'ready' | 'unknown' | 'offline' | 'rate' | 'failed' | 'over'>('asking');
  let played = $state.raw<Played[]>([]);
  let said = $state('');
  let asked = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const at = (position: string): Chess => Chess.fromSetup(parseFen(position).unwrap()).unwrap();
  const turn = $derived(fen ? at(fen).turn : 'white');
  const myTurn = $derived(ending !== null && turn === ending.me);

  function overText(pos: Chess): string {
    if (pos.isCheckmate()) return `Scacco matto: vince il ${pos.turn === 'white' ? 'Nero' : 'Bianco'}.`;
    if (pos.isStalemate()) return 'Stallo: è patta.';
    if (pos.isInsufficientMaterial()) return 'Materiale insufficiente: è patta.';
    return '';
  }

  async function ask(position: string): Promise<void> {
    const mineNow = ++asked;
    fen = position;
    table = null;
    const pos = at(position);
    if (pos.isEnd()) {
      status = 'over';
      said = overText(pos);
      return;
    }
    status = 'asking';
    try {
      const found = await askTable(position);
      if (mineNow !== asked) return;
      table = found;
      status = found ? 'ready' : 'unknown';
      // The opponent is to move: the first move of the tablebase, its best defence.
      if (found && ending && pos.turn !== ending.me) answer(found, position);
    } catch (error) {
      if (mineNow !== asked) return;
      status = !(error instanceof LichessError) ? 'failed' : error.kind === 'rate' ? 'rate' : error.kind === 'network' ? 'offline' : 'failed';
    }
  }

  function answer(found: Table, position: string): void {
    const reply = bestReply(found);
    const board = stage.board;
    if (!reply || !board) return;
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        const pos = at(position);
        pos.play(reply.move);
        played = [...played, { fen: position, san: reply.san, mine: false }];
        void board.play(reply.move, pos.isCheckmate() ? 'mate' : 'good');
        void ask(makeFen(pos.toSetup()));
      },
      motion.calm ? 0 : paced(520),
    );
  }

  function onMove(move: NormalMove, meta: { dropped: boolean }): void {
    const board = stage.board;
    if (!board || !table || !ending) return;
    const entry = entryFor(table, move);
    const pos = at(fen);
    if (!pos.isLegal(move)) return;
    pos.play(move);
    const san = toItalian(entry?.san ?? '');
    said = entry ? moveSays(table.result, entry.result, san) : '';
    played = [...played, { fen, san: entry?.san ?? '', mine: true }];
    void board.play(move, pos.isCheckmate() ? 'mate' : 'good', meta);
    void ask(makeFen(pos.toSetup()));
  }

  function start(from: Ending): void {
    const board = stage.board;
    if (!board) return;
    clearTimeout(timer);
    played = [];
    said = '';
    board.host.setAttribute('aria-label', 'Scacchiera del finale');
    board.setOrientation(from.me);
    board.setPosition(from.fen);
    showLight({ type: 'ambient' });
    if (open) void ask(from.fen);
    else fen = from.fen;
  }

  /** Takes back my last move, and the answer to it. */
  function back(): void {
    const board = stage.board;
    const last = played.findLastIndex((entry) => entry.mine);
    if (!board || last < 0) return;
    clearTimeout(timer);
    const to = played[last]!.fen;
    played = played.slice(0, last);
    said = '';
    board.setPosition(to);
    void ask(to);
  }

  $effect(() => {
    const board = stage.board;
    const from = ending;
    void open;
    if (!board || !from) return;
    untrack(() => start(from));
    return () => {
      asked++;
      clearTimeout(timer);
    };
  });

  // Each square my piece can go to says what the move comes to.
  $effect(() => {
    const board = stage.board;
    const found = table;
    const from = ending;
    if (!board || !found || !from || status !== 'ready' || !myTurn) return;
    board.setVerdicts((target) => {
      const result: Result | undefined = resultsFrom(found, target.move.from).get(target.move.to);
      const tone = result ? resultTone(result) : 'unknown';
      return tone === 'unknown' ? null : tone;
    });
    const detach = attachInput(board, { movable: () => from.me, onMove });
    return () => {
      detach();
      board.setVerdicts(null);
      board.clearTargets();
    };
  });

  const line = $derived(played.map((entry) => toItalian(entry.san)).join(' '));
</script>

<section class="zone left endings" aria-label="Finali" in:zoneIn out:zoneOut>
  <a class="quiet back" href={hrefFor('allenati')}><Icon name="arrow-left" />Allenati</a>
  <nav aria-label="Posizioni celebri">
    <p class="soft head">Posizioni celebri</p>
    {#each FAMOUS as entry (entry.id)}
      <a href={hrefFor('allenati', 'finali', entry.id)} class={{ on: entry.id === ending?.id }} aria-current={entry.id === ending?.id ? 'page' : undefined}>
        <b>{entry.name}</b><span class="soft">{entry.about}</span>
      </a>
    {/each}
  </nav>
  {#if mine.length > 0}
    <nav class="games" aria-label="Dalle tue partite" {@attach more}>
      <p class="soft head">Dalle tue partite</p>
      {#each mine as entry (entry.id)}
        <a href={hrefFor('allenati', 'finali', entry.id)} class={{ on: entry.id === ending?.id }} aria-current={entry.id === ending?.id ? 'page' : undefined}>
          <b data-name title={entry.name}>{entry.name}</b><span class="soft">{entry.about}</span>
        </a>
      {/each}
    </nav>
  {/if}
</section>

<section class="zone right endings" aria-label="Cosa dice la tablebase" data-ending={ending?.id ?? ''} data-status={open ? status : 'closed'} data-turn={myTurn ? 'mine' : 'theirs'} in:zoneIn out:zoneOut>
  <div class="says" aria-live="polite">
    {#if !ending}
      <h2 class="big">Questo finale non c’è.</h2>
      <p class="soft">Forse viene da una partita che non è più in questo browser.</p>
    {:else if !open}
      <h2 class="big">Chiusi, per ora.</h2>
      <p class="then">Hai una partita per corrispondenza in corso: finché dura, la tablebase resta chiusa per ogni posizione.</p>
    {:else}
      <p class="soft kind">{ending.name} · {ending.about}</p>
      {#if status === 'over'}
        <h2 class="big">{said}</h2>
      {:else if status === 'unknown'}
        <h2 class="big">Da qui la tablebase non risponde.</h2>
        <p class="then">
          {#if inDemo()}La demo conosce solo le linee registrate da Lichess. Con un account risponde per ogni posizione fino a sette pezzi.{:else}Lichess non ha questa posizione.{/if}
        </p>
      {:else if status === 'offline' || status === 'rate'}
        <h2 class="big">{status === 'rate' ? 'Una pausa di un minuto.' : 'La tablebase non risponde.'}</h2>
        <p class="then">{status === 'rate' ? 'Troppe richieste: Lichess chiede di aspettare.' : 'Controlla la rete e riprova.'}</p>
        <Retry onclick={() => void ask(fen)} />
      {:else if status === 'failed'}
        <h2 class="big">La tablebase ha risposto con un errore.</h2>
        <p class="then">Non dipende dalla tua rete, né dalla posizione. Riprova tra poco.</p>
        <Retry onclick={() => void ask(fen)} />
      {:else if table && myTurn}
        <h2 class="big">{saysOf(table, turn)}</h2>
      {:else}
        <h2 class="big dim">{myTurn ? 'Chiedo alla tablebase…' : 'Risponde la difesa migliore.'}</h2>
        {#if myTurn}<Waiting purpose="tablebase" what="la risposta della tablebase" onretry={() => void ask(fen)} name="tablebase" />{/if}
      {/if}
      {#if status !== 'over'}<p class="then said" role="status">{said}</p>{/if}

      {#if line}<p class="line narrow" aria-label="Mosse giocate">{line}</p>{/if}

      <ul class="legend soft" aria-label="I segni sulle case">
        <li><i class="win">+</i>vince</li>
        <li><i class="draw">=</i>patta</li>
        <li><i class="loss">−</i>perde</li>
      </ul>
      <p class="soft note">Scegli un pezzo: ogni casa d’arrivo porta l’esito della mossa secondo la tablebase di Lichess.</p>

      <div class="acts">
        <button type="button" class="b" onclick={back} disabled={!played.some((entry) => entry.mine)}><Icon name="arrow-u-up-left" />Indietro</button>
        <button type="button" class="b" onclick={() => ending && start(ending)} disabled={played.length === 0}><Icon name="arrow-counter-clockwise" />Ricomincia</button>
      </div>
      {#if ending.gameId}
        <a class="quiet" href={hrefFor('rivedi', ending.gameId, ending.ply ?? 1)}><Icon name="eye" />Apri la partita</a>
      {/if}
    {/if}
  </div>
</section>

<style>
  .left.endings {
    gap: var(--s4);
    overflow: hidden;
  }
  nav {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  nav.games {
    flex: 1 1 0;
    overflow-y: auto;
    /* Its rows reach a little beyond the text at both sides: the room for that is the list's own, or it would scroll sideways too. */
    padding-inline: 0.8rem;
    margin-inline: -0.8rem;
  }
  nav.games a {
    margin-inline: 0;
  }
  .head {
    padding-bottom: var(--s2);
    font-size: max(13px, 0.95rem);
  }
  nav a {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    padding: 0.6rem 0.8rem;
    margin-inline: -0.8rem;
    border-radius: var(--r-control);
    text-decoration: none;
  }
  nav a b {
    overflow: hidden;
    font-size: 1.12rem;
    font-weight: 620;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  nav a span {
    font-size: max(13px, 0.92rem);
    text-wrap: pretty;
  }
  nav a:hover {
    background: var(--fill);
  }
  nav a.on {
    background: var(--fill-2);
  }
  .right.endings {
    justify-content: center;
  }
  .says {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s3);
    max-width: 30rem;
  }
  .kind {
    font-size: 1.05rem;
    text-wrap: pretty;
  }
  .big {
    min-height: 2.1em;
    font-size: clamp(1.8rem, 11cqw, 3.2rem);
    font-weight: 720;
    line-height: 1.05;
    text-wrap: balance;
  }
  .dim {
    color: var(--soft);
  }
  .then {
    max-width: 32ch;
    font-size: 1.25rem;
    line-height: 1.3;
    text-wrap: pretty;
  }
  .said {
    min-height: 2.6em;
    font-weight: 560;
  }
  .line {
    max-width: 34ch;
    max-height: 4.4em;
    overflow: hidden;
    font-size: 1.15rem;
    line-height: 1.45;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2) var(--s4);
    margin: var(--s2) 0 0;
    padding: 0;
    list-style: none;
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  .legend i {
    display: inline-grid;
    place-items: center;
    width: 1.7rem;
    height: 1.7rem;
    border-radius: 26%;
    color: #000;
    font-style: normal;
    font-weight: 780;
  }
  .legend .win {
    background: var(--tb-win);
  }
  .legend .draw {
    background: var(--tb-draw);
  }
  .legend .loss {
    background: var(--tb-loss);
    color: #fff;
  }
  .note {
    max-width: 36ch;
    font-size: max(13px, 0.95rem);
    text-wrap: pretty;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2);
    margin-top: var(--s3);
  }
  :global(.narrow-layout) .left.endings {
    padding-bottom: 0;
  }
  :global(.narrow-layout) nav.games {
    display: none;
  }
  :global(.narrow-layout) .big,
  :global(.narrow-layout) .said {
    min-height: 0;
  }
</style>
