/**
 * Finding somebody to play with on Lichess: a random opponent, the
 * computer, a friend, and the challenges that arrive. The game itself
 * always comes from the stream of events (`gameStart`), whoever asked.
 */
import { untrack } from 'svelte';

import { playSound, primeSound } from '../board/sound';
import { auth } from '../lichess/auth.svelte';
import { hub, onEvent, onLost, onStatus, whenLive } from '../lichess/events.svelte';
import { LichessError, longPost, LongPostRefused, pauseLeft, request, type LongPost } from '../lichess/http.svelte';
import { whyNot } from '../lichess/why';
import { notify } from '../ui/notice.svelte';
import { go, route } from '../ui/router.svelte';
import { gameFinished, gameStarted, setKnown, setSeeking } from './assistance.svelte';
import { closeGame, liveGameId, onGameOver, openGame, setRatingDiff } from './live.svelte';
import { controlById, isUsername, refusal, type TimeControl } from './options';
import { leaveGame, play } from './session.svelte';

export interface Challenge {
  readonly id: string;
  readonly name: string;
  readonly rating: number | null;
  /** "10+0". */
  readonly time: string;
  readonly rated: boolean;
}

export const lobby: {
  /** What we are waiting for, if anything. */
  phase: 'idle' | 'seeking' | 'challenging' | 'starting';
  /** `Date.now()` when the wait began. */
  since: number;
  /** The friend being challenged. */
  friend: string;
  /** Why the last attempt ended without a game, in words for the player. */
  problem: string;
  /** Challenges received and not yet answered. */
  incoming: Challenge[];
  /** The challenge whose «Accetta» has been pressed, until Lichess answers and the game arrives. */
  accepting: string;
  /** Lichess said yes to it: the game is on its way. */
  accepted: boolean;
} = $state({ phase: 'idle', since: 0, friend: '', problem: '', incoming: [], accepting: '', accepted: false });

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw => (value && typeof value === 'object' ? (value as Raw) : {});
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Changes at every new attempt and every cancellation: an older one then knows it is no longer wanted. */
let epoch = 0;
let waiting: LongPost | null = null;
let challengeId = '';

const PROBLEMS = {
  offline: 'Non riesco a raggiungere Lichess. Controlla la connessione e riprova.',
  rate: 'Troppe richieste: Lichess chiede un minuto di pausa. Riprova tra poco.',
  scope: 'Manca il permesso per giocare. Esci e accedi di nuovo.',
  banned: 'Lichess ti ha sospeso per un po’ dalla ricerca, di solito dopo partite lasciate a metà. Riprova più tardi.',
  nobody: 'Nessun avversario per ora. Vuoi riprovare?',
} as const;

/** Why Lichess said no, in words for the player. The reason it gave is kept when we do not know it. */
function explain(status: number, reason: string, what: string): string {
  if (status === 0) return PROBLEMS.offline;
  if (status === 429) return PROBLEMS.rate;
  if (/ban|suspend|temporar|too many (aborted|games)/i.test(reason)) return PROBLEMS.banned;
  if (status === 403 || /scope|permission/i.test(reason)) return PROBLEMS.scope;
  return `Lichess non ha accettato ${what}${reason ? `: «${reason}»` : ''}.`;
}

function fail(problem: string): void {
  waiting = null;
  rest();
  lobby.problem = problem;
}

/** Nothing is being looked for: what waits for that (the engine) may go on. */
function rest(): void {
  lobby.phase = 'idle';
  setSeeking(false);
}

function begin(phase: 'seeking' | 'challenging' | 'starting'): number {
  waiting?.cancel();
  waiting = null;
  // Before anything leaves for Lichess: a game may come of this at any moment.
  setSeeking(true);
  lobby.phase = phase;
  lobby.since = Date.now();
  lobby.problem = '';
  // The sound of "game found" will come without a click: make it ready now.
  primeSound();
  return ++epoch;
}

/* ---------- a random opponent ---------- */

/**
 * Looks for an opponent with the chosen time. The stream of events must be
 * live first: that is where the game arrives. The request stays open while
 * we look; closing it withdraws the seek.
 *
 * Neither `color` nor `ratingRange` is sent: a rated seek with a standard
 * time and a random colour is offered by Lichess also to the quick-pairing pool.
 */
export function seek(): void {
  if (lobby.phase !== 'idle' || liveGameId()) return;
  const control = controlById(play.control);
  // What Lichess would refuse is never asked: a stranger only at Rapid and Classical.
  const no = refusal(control, 'random');
  if (no) return void (lobby.problem = no);
  void look(begin('seeking'), control, play.rated, false);
}

async function look(mine: number, control: TimeControl, rated: boolean, again: boolean): Promise<void> {
  await whenLive();
  if (mine !== epoch) return;
  // Ours to cancel from this very moment, whatever Lichess has said so far.
  const post = (waiting = longPost('/api/board/seek', { rated, time: control.minutes, increment: control.increment }));
  try {
    await post.started;
  } catch (error) {
    if (mine !== epoch) return;
    const refused = error instanceof LongPostRefused ? error : new LongPostRefused(0, '');
    return fail(explain(refused.status, refused.reason, 'la ricerca'));
  }
  if (mine !== epoch) return post.cancel();
  await post.done;
  if (mine !== epoch) return;
  waiting = null;
  // Closed by Lichess: either the game is about to arrive, or the seek expired.
  await sleep(2500);
  if (mine !== epoch || lobby.phase !== 'seeking') return;
  // Expired: once more by ourselves, then it is the player's call.
  if (!again) return look(mine, control, rated, true);
  fail(PROBLEMS.nobody);
}

/* ---------- the computer ---------- */

/** A game against the computer of Lichess. `clock.limit` is in seconds. */
export function playComputer(): void {
  if (lobby.phase !== 'idle' || liveGameId()) return;
  const control = controlById(play.control);
  const no = refusal(control, 'computer');
  if (no) return void (lobby.problem = no);
  const mine = begin('starting');
  request<{ id?: unknown }>('/api/challenge/ai', {
    method: 'POST',
    priority: 'game',
    form: { level: play.level, 'clock.limit': control.minutes * 60, 'clock.increment': control.increment },
  }).then(
    (answer) => {
      // The game also arrives on the stream of events; whichever comes first opens it.
      if (mine === epoch && typeof answer?.id === 'string') found(answer.id);
    },
    (error: unknown) => {
      if (mine !== epoch) return;
      const refused = error instanceof LichessError ? error : new LichessError('network', 0);
      fail(explain(refused.kind === 'rate' ? 429 : refused.status, refused.reason, 'la partita'));
    },
  );
}

/* ---------- a friend ---------- */

const DECLINED: Readonly<Record<string, string>> = {
  generic: 'non accetta sfide in questo momento',
  later: 'non può adesso: riprova più tardi',
  toofast: 'trova questo tempo troppo veloce',
  tooslow: 'trova questo tempo troppo lento',
  timecontrol: 'non accetta sfide con questo tempo',
  rated: 'preferisce una partita classificata',
  casual: 'preferisce un’amichevole',
  standard: 'in questo momento non accetta partite standard',
  variant: 'in questo momento non accetta partite standard',
  nobot: 'non accetta sfide dai bot',
  onlybot: 'accetta sfide solo dai bot',
};

/** Challenges a person by username. The request stays open to keep the challenge alive. */
export function challengeFriend(name: string, color?: 'white' | 'black'): void {
  if (lobby.phase !== 'idle' || liveGameId()) return;
  const friend = name.trim();
  if (!isUsername(friend)) {
    lobby.problem = 'Scrivi il nome utente del tuo amico su Lichess.';
    return;
  }
  if (friend.toLowerCase() === auth.me?.id) {
    lobby.problem = 'Quello sei tu: scrivi il nome utente di un’altra persona.';
    return;
  }
  const control = controlById(play.control);
  const no = refusal(control, 'friend');
  if (no) return void (lobby.problem = no);
  const mine = begin('challenging');
  lobby.friend = friend;
  challengeId = '';
  void (async () => {
    await whenLive();
    if (mine !== epoch) return;
    let answer = '';
    const post = (waiting = longPost(
      `/api/challenge/${encodeURIComponent(friend)}`,
      { rated: play.rated, 'clock.limit': control.minutes * 60, 'clock.increment': control.increment, keepAliveStream: true, ...(color ? { color } : {}) },
      (value) => {
        const line = obj(value);
        if (typeof line.id === 'string') challengeId = line.id;
        if (typeof line.done === 'string') answer = line.done;
      },
    ));
    try {
      await post.started;
    } catch (error) {
      if (mine !== epoch) return;
      const refused = error instanceof LongPostRefused ? error : new LongPostRefused(0, '');
      return fail(refused.status === 404 ? `Non trovo «${friend}» su Lichess.` : explain(refused.status, refused.reason, 'la sfida'));
    }
    if (mine !== epoch) return post.cancel();
    const how = await post.done;
    if (mine !== epoch) return;
    waiting = null;
    if (answer === 'accepted') return;
    // A refusal is explained by the stream of events; give it a moment to arrive.
    await sleep(1500);
    if (mine !== epoch || lobby.phase !== 'challenging') return;
    fail(answer === 'declined' ? `${friend} ha rifiutato la sfida.` : how === 'broken' ? PROBLEMS.offline : `La sfida a ${friend} non è più valida.`);
  })();
}

/** Stops looking, or withdraws the challenge. If a game arrives all the same, the game wins. */
export function cancelWait(): void {
  epoch++;
  waiting?.cancel();
  waiting = null;
  if (lobby.phase === 'challenging' && challengeId) {
    const friend = lobby.friend;
    request(`/api/challenge/${challengeId}/cancel`, { method: 'POST', priority: 'game' }).catch((error: unknown) => {
      // Not there any more: there is nothing left to withdraw. Anything else is said: the challenge may still be open.
      if (error instanceof LichessError && (error.status === 404 || error.kind === 'auth' || error.kind === 'cancelled')) return;
      notify(`${whyNot(error, 'ritirare la sfida')} ${friend ? `${friend} può ancora accettarla` : 'Può ancora essere accettata'}: la trovi su Lichess.`, 8000);
    });
  }
  challengeId = '';
  rest();
  lobby.problem = '';
}

/* ---------- challenges received ---------- */

function readChallenge(raw: Raw): Challenge | null {
  const control = obj(raw.timeControl);
  const from = obj(raw.challenger);
  const id = str(raw.id);
  // Only what can be played from here: standard chess, with a clock, Rapid or slower.
  if (!id || str(obj(raw.variant).key) !== 'standard' || control.type !== 'clock') return null;
  if (!['rapid', 'classical'].includes(str(raw.speed))) return null;
  return {
    id,
    name: str(from.name) || str(from.id) || 'Anonimo',
    rating: typeof from.rating === 'number' ? from.rating : null,
    time: str(control.show) || `${Number(control.limit) / 60}+${Number(control.increment)}`,
    rated: raw.rated === true,
  };
}

const drop = (id: string): void => {
  lobby.incoming = lobby.incoming.filter((c) => c.id !== id);
  if (lobby.accepting === id) {
    lobby.accepting = '';
    lobby.accepted = false;
  }
};

/** How long the game of an accepted challenge may take to arrive before we say it did not. */
const ARRIVAL = 10_000;

export function acceptChallenge(id: string): void {
  if (liveGameId() || lobby.accepting) return;
  primeSound();
  // A game is about to start: the engine ends before the answer leaves.
  setSeeking(true);
  const settle = (): void => {
    if (lobby.phase === 'idle') setSeeking(false);
  };
  // The row stays, and says what is happening, until the game arrives or Lichess says no.
  lobby.accepting = id;
  lobby.accepted = false;
  lobby.problem = '';
  request(`/api/challenge/${id}/accept`, { method: 'POST', priority: 'game' }).then(
    () => {
      if (lobby.accepting !== id) return;
      lobby.accepted = true;
      // The game arrives on the stream of events and closes everything by itself.
      setTimeout(() => {
        settle();
        if (lobby.accepting !== id) return;
        drop(id);
        lobby.problem = 'Sfida accettata, ma la partita non è arrivata qui. Guarda su Lichess se è cominciata.';
      }, ARRIVAL);
    },
    (error: unknown) => {
      drop(id);
      settle();
      const refused = error instanceof LichessError ? error : new LichessError('network', 0);
      lobby.problem = refused.status === 404 ? 'Quella sfida non c’è più.' : explain(refused.kind === 'rate' ? 429 : refused.status, refused.reason, 'la sfida');
    },
  );
}

export function declineChallenge(id: string): void {
  const from = lobby.incoming.find((c) => c.id === id)?.name ?? '';
  drop(id);
  request(`/api/challenge/${id}/decline`, { method: 'POST', priority: 'game' }).catch((error: unknown) => {
    // Gone already: nothing to refuse. Anything else is said: on Lichess the challenge is still waiting.
    if (error instanceof LichessError && (error.status === 404 || error.kind === 'auth' || error.kind === 'cancelled')) return;
    notify(`${whyNot(error, 'rifiutare la sfida')}${from ? ` ${from} la vede ancora aperta.` : ''}`, 8000);
  });
}

/* ---------- what Lichess tells us ---------- */

/** A game of ours has started, here or anywhere else: it goes on the board. */
function found(id: string): void {
  if (liveGameId() === id) return;
  // Whatever we were waiting for, this is it.
  epoch++;
  waiting?.cancel();
  waiting = null;
  challengeId = '';
  rest();
  lobby.problem = '';
  lobby.incoming = [];
  lobby.accepting = '';
  lobby.accepted = false;
  // The demo, or a game already over, leaves the board.
  if (play.game) leaveGame();
  openGame(id);
  playSound('found');
  go('gioca');
}

let started = false;

/** Listens to the stream of events. Call once. */
export function startLobby(): void {
  if (started) return;
  started = true;

  onGameOver(() => {
    rest();
  });

  onEvent((event) => {
    const game = obj(event.game);
    const challenge = obj(event.challenge);
    switch (event.type) {
      case 'gameStart': {
        const id = str(game.gameId) || str(game.id);
        if (!id) return;
        gameStarted(id, str(game.speed));
        // The demo beside an account only keeps watch: the game is played elsewhere.
        if (guard) return;
        // Correspondence, and games this client cannot play, stay on Lichess;
        // they still count for fair play.
        if (str(game.speed) === 'correspondence' || obj(game.compat).board === false) return;
        if (liveGameId()) return;
        found(id);
        return;
      }
      case 'gameFinish': {
        const id = str(game.gameId) || str(game.id);
        gameFinished(id);
        if (typeof game.ratingDiff === 'number') setRatingDiff(id, game.ratingDiff);
        return;
      }
      case 'challenge': {
        if (guard) return;
        // Our own challenges come back on the stream too.
        if (challenge.direction === 'out' || str(obj(challenge.challenger).id) === auth.me?.id) return;
        const read = readChallenge(challenge);
        if (!read || lobby.incoming.some((c) => c.id === read.id)) return;
        lobby.incoming = [...lobby.incoming, read];
        // Never during a game: the challenge waits in Gioca until it is over.
        // In Gioca it is on screen already; elsewhere a notice says where to answer.
        if (!liveGameId() && route.current.view !== 'gioca') notify(`${read.name} ti sfida a una ${read.time}: rispondi in Gioca.`, 7000);
        return;
      }
      case 'challengeCanceled':
        drop(str(challenge.id));
        return;
      case 'challengeDeclined': {
        drop(str(challenge.id));
        if (lobby.phase !== 'challenging' || (challengeId && challengeId !== str(challenge.id))) return;
        const why = DECLINED[str(challenge.declineReasonKey)] ?? 'ha rifiutato la sfida';
        epoch++;
        waiting?.cancel();
        fail(`${lobby.friend} ${why}.`);
        return;
      }
    }
  });

  // While the stream is live Lichess tells us of every game in progress, and
  // sends them all again when it opens: they are its first lines, and until
  // they have had the time to arrive nobody knows (`SETTLE`). The lists start
  // empty and fill meanwhile. The game on the board is never forgotten.
  onStatus((live) => {
    clearTimeout(settling);
    settled = false;
    if (!loggedIn && !guard) return;
    setKnown(false, live);
    const current = guard ? null : liveGameId();
    if (live && current) gameStarted(current, 'rapid');
    if (!live) return;
    settling = setTimeout(() => {
      settled = hub.live;
      if (settled && (loggedIn || guard)) setKnown(true);
    }, SETTLE);
  });

  // Between the return from Lichess and the token an account is arriving, and
  // nobody knows yet whether it is playing: nothing that helps starts meanwhile.
  $effect.root(() => {
    $effect(() => {
      const arriving = auth.busy;
      untrack(() => {
        if (!loggedIn && !guard) setKnown(!arriving, !arriving);
      });
    });
  });

  // This tab stops being the one that plays: everything here lets go.
  onLost(() => {
    // The demo has nothing of the account to let go of.
    if (guard) return;
    epoch++;
    waiting?.cancel();
    waiting = null;
    rest();
    lobby.incoming = [];
    lobby.accepting = '';
    lobby.accepted = false;
    if (play.game?.id) {
      closeGame();
      leaveGame();
    }
  });
}

let loggedIn = false;
/** The demo, in a browser where an account is saved: its games are watched, and nothing else. */
let guard = false;

/**
 * How long after the stream of events opens its word counts. Lichess reads
 * the games in progress before it answers and sends them as the first lines,
 * right behind the headers; but nothing marks the end of them, and with no
 * game going on nothing comes at all. Without this wait, at every opening
 * there would be a moment in which a game played elsewhere is not known yet,
 * and an engine could start in it.
 */
export const SETTLE = 400;
let settled = false;
let settling: ReturnType<typeof setTimeout> | undefined;
/** The stream is live and has had the time to say what is going on. */
const told = (): boolean => hub.live && settled;

/**
 * Somebody logged in or out. With nobody logged in there is no game to
 * protect; with somebody, what is going on is known only while the stream
 * of events is live and has said its first lines. `watching`: this is the demo, but an account is saved
 * in the browser, and a game of it closes the demo too.
 */
export function sessionChanged(on: boolean, watching = false): void {
  loggedIn = on;
  guard = watching && !on;
  if (on) {
    setKnown(told());
    return;
  }
  if (guard) setKnown(told());
  // An account that is arriving (the code is being exchanged for a token) may be playing: until it is here, nothing is known.
  else setKnown(!auth.busy, !auth.busy);
  lobby.incoming = [];
  lobby.accepting = '';
  lobby.accepted = false;
  lobby.problem = '';
  epoch++;
  waiting?.cancel();
  waiting = null;
  rest();
  if (play.game?.id) {
    closeGame();
    leaveGame();
  }
}

/** Seconds still to wait after a 429, for the screen. */
export const pauseSeconds = (): number => Math.ceil(pauseLeft() / 1000);
