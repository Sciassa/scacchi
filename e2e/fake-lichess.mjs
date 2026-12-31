/**
 * A stand-in for lichess.org, for the browser checks only: it is never part
 * of the published site. It follows the official specification
 * (https://github.com/lichess-org/api, doc/specs) in the names of the fields,
 * their types and their units, and it refuses what Lichess refuses: requests
 * without a token, illegal moves, moves out of turn, two requests at once.
 *
 * It speaks HTTPS with a certificate made on the spot, so that Chromium can
 * be told that `lichess.org` lives here and the production build, with its
 * Content-Security-Policy, runs unchanged against it.
 *
 * Everything a test needs to steer (the opponent, the network, the answers)
 * is a method or a field of the object returned by `startFakeLichess`.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import { kingCastlesTo, makeUci, opposite, parseUci } from 'chessops/util';
import { castlingSide } from 'chessops/chess';

import { loadSample } from './sample.mjs';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Origin, Authorization, If-Modified-Since, Cache-Control, Content-Type',
  'access-control-allow-methods': 'OPTIONS, GET, POST, PUT, DELETE',
  vary: 'Origin',
};
/** What each host really allows, read from the real ones: the tablebase takes no `Authorization` at all. */
const CORS_OF = {
  lichess: CORS,
  explorer: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Accept, If-Modified-Since, Cache-Control, X-Requested-With, Authorization', 'access-control-allow-methods': 'GET, OPTIONS' },
  tablebase: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Accept,If-Modified-Since,Cache-Control,X-Requested-With', 'access-control-allow-methods': 'GET, OPTIONS' },
};
const HOSTS = { 'lichess.org': 'lichess', 'explorer.lichess.org': 'explorer', 'tablebase.lichess.org': 'tablebase' };
export const BASE_SCOPES = ['board:play', 'challenge:read', 'challenge:write'];
/** What the app asks for at login. The Studies are not among them: nothing of the app lives there any more. */
export const ALL_SCOPES = [...BASE_SCOPES, 'puzzle:read', 'puzzle:write'];
/** The permissions Lichess knows: a token may hold more than the app asks for. */
const SCOPES = new Set([...ALL_SCOPES, 'study:read', 'study:write']);
const ID = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const randomId = (n) => Array.from(randomBytes(n), (b) => ID[b % ID.length]).join('');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function certificate() {
  const dir = mkdtempSync(join(tmpdir(), 'fake-lichess-'));
  try {
    execFileSync(
      'openssl',
      [
        'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
        '-keyout', join(dir, 'key.pem'), '-out', join(dir, 'cert.pem'),
        '-subj', '/CN=lichess.org', '-addext', 'subjectAltName=DNS:lichess.org,DNS:explorer.lichess.org,DNS:tablebase.lichess.org',
      ],
      { stdio: 'ignore' },
    );
    return { key: readFileSync(join(dir, 'key.pem')), cert: readFileSync(join(dir, 'cert.pem')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Real-time speed as Lichess computes it: estimated length of a game in seconds. */
function speedOf(limit, increment) {
  const total = limit + 40 * increment;
  if (total < 30) return 'ultraBullet';
  if (total < 180) return 'bullet';
  if (total < 480) return 'blitz';
  if (total < 1500) return 'rapid';
  return 'classical';
}

export async function startFakeLichess() {
  const tls = certificate();
  const { SampleLichess, scopeFor } = await loadSample();
  /** @type {any} */
  const fake = {
    port: 0,
    /** 'grant' or 'deny': what the person does on the authorization page. */
    oauth: 'grant',
    account: {
      id: 'tester',
      username: 'Tester',
      perfs: {
        blitz: { games: 40, rating: 1455, rd: 75, prog: -3 },
        rapid: { games: 120, rating: 1512, rd: 60, prog: 4 },
        classical: { games: 3, rating: 1480, rd: 150, prog: 0, prov: true },
      },
    },
    /** Other people on the site. */
    users: {
      amica: { id: 'amica', name: 'Amica', rating: 1490 },
      rivale: { id: 'rivale', name: 'Rivale', rating: 1540 },
    },
    /** Token to the permissions it was given. */
    tokens: new Map(),
    codes: new Map(),
    /** Every request answered: { method, path, status, at, auth }. */
    log: [],
    /** Requests that arrived while another one of the same token was in flight. */
    overlaps: 0,
    /** Milliseconds every answer is held back: a number, or [min, max]. */
    latency: 0,
    /** Milliseconds between the empty lines of a stream. */
    keepAlive: 7000,
    /** Milliseconds of silence before a seek or a kept-alive challenge answers at all: 10 000 on the real site. */
    firstWord: 0,
    /** Time for the first move of a game against a person. */
    firstMoveMs: 30_000,
    /** Write castling as "king takes rook" in `moves`, as Lichess may. */
    castlingAsRook: false,
    /** The computer answers by itself, with any legal move. */
    aiAuto: false,
    rules: [],
    losing: [],
    games: new Map(),
    challenges: new Map(),
    seeks: new Set(),
    seeksCancelled: 0,
    streams: new Set(),
    authorizeRequests: [],
    /** Paths whose preflight was answered 404, as Lichess does outside `/api/`. Must stay empty. */
    refusedPreflights: [],
    /** The most requests ever in flight together, over the three hosts: must stay 1. */
    together: 0,
    /** Milliseconds between two versions of an answer that arrives in pieces (the player's openings). */
    pace: 400,
    /** Games per second in the export of the player's games; 0 for all at once. */
    gamesPerSecond: 0,
    /** Cut the next export of games after this many lines, once. */
    cutGamesAfter: 0,
    /** Milliseconds between two moves of the broadcast; 0 leaves them to `fake.broadcastMove()`. */
    movePace: 0,
    /** If set, what the next login grants, whatever was asked: a person can untick permissions. */
    grant: null,
  };
  const sampleMe = () => ({ id: fake.account.id, name: fake.account.username });
  /** A new sample Lichess: the games, puzzles, openings and studies behind the data endpoints. */
  fake.useSample = (options = {}) => (fake.sample = new SampleLichess({ me: sampleMe(), ...options }));
  fake.useSample();
  /** A token Lichess knows, with these permissions: for a browser that logged in before the others existed. */
  fake.issueToken = (scopes = BASE_SCOPES) => {
    const token = `lio_${randomId(64)}`;
    fake.tokens.set(token, new Set(scopes));
    return token;
  };

  /* ---------- steering the answers ---------- */

  /**
   * The next request matching `match` (a RegExp on "METHOD /path") gets
   * `action` instead of its normal treatment:
   *   { status, body }  an answer
   *   'drop'            the connection dies before the request is handled
   *   'dropAfter'       the request is handled, then the connection dies
   *   'hang'            no answer at all
   *   { wait }          the normal answer, after so many milliseconds
   * A match that needs the query too (the explorer: which position) is tested
   * against "METHOD /path?query" when it contains a question mark.
   */
  fake.once = (match, action, times = 1) => fake.rules.push({ match, action, times });

  const takeRule = (line, full) => {
    const rule = fake.rules.find((r) => r.match.test(r.match.source.includes('\\?') ? full : line));
    if (rule && --rule.times <= 0) fake.rules.splice(fake.rules.indexOf(rule), 1);
    return rule?.action;
  };

  /* ---------- streams ---------- */

  function openStream(req, res, kind, extra = {}) {
    // The real Lichess says nothing about a seek for ten seconds: not even
    // the headers. `fake.firstWord` is that silence, in milliseconds.
    const silent = (kind === 'seek' || kind === 'challenge') && fake.firstWord > 0;
    let started = false;
    const held = [];
    const start = () => {
      if (started || res.destroyed) return;
      started = true;
      res.writeHead(200, { ...CORS, 'content-type': 'application/x-ndjson', 'cache-control': 'no-cache' });
      res.flushHeaders();
      for (const line of held.splice(0)) res.write(line);
    };
    const write = (line) => (started ? res.write(line) : held.push(line));
    let opening;
    if (silent) {
      // Accepted and waiting: from here on it no longer counts as a request in flight.
      res.release?.();
      opening = setTimeout(start, fake.firstWord);
    } else start();
    const stream = {
      kind,
      res,
      stalled: false,
      closed: false,
      queue: [],
      ...extra,
      send(value) {
        if (stream.closed || stream.stalled) return;
        const line = `${JSON.stringify(value)}\n`;
        if (!fake.latency) return void write(line);
        // A slow network delays what Lichess says too, and keeps its order.
        const [min, max] = Array.isArray(fake.latency) ? fake.latency : [fake.latency, fake.latency];
        stream.due = Math.max(stream.due ?? 0, Date.now() + min + Math.random() * (max - min));
        stream.queue.push({ line, due: stream.due });
        if (stream.queue.length === 1) drain();
      },
      end() {
        if (stream.closed) return;
        // What was said before the end still has to arrive, however slow the network.
        if (stream.queue.length) return void setTimeout(() => stream.end(), 5);
        stream.closed = true;
        clearInterval(stream.timer);
        clearTimeout(opening);
        fake.streams.delete(stream);
        start();
        res.end();
      },
      /** The connection breaks, as when the network goes away. */
      cut() {
        if (stream.closed) return;
        stream.closed = true;
        clearInterval(stream.timer);
        clearTimeout(opening);
        fake.streams.delete(stream);
        res.destroy();
      },
    };
    // One line at a time, each when it is due: two timers could swap them.
    const drain = () => {
      const next = stream.queue[0];
      if (!next) return;
      setTimeout(() => {
        stream.queue.shift();
        if (!stream.closed && !stream.stalled) write(next.line);
        drain();
      }, Math.max(0, next.due - Date.now()));
    };
    stream.timer = setInterval(() => {
      if (!stream.stalled && started) res.write('\n');
    }, fake.keepAlive);
    // The response, not the request: the request of a POST "closes" as soon as its body is read.
    res.on('close', () => {
      if (stream.closed) return;
      stream.closed = true;
      clearInterval(stream.timer);
      clearTimeout(opening);
      fake.streams.delete(stream);
      stream.onClientClose?.();
    });
    fake.streams.add(stream);
    return stream;
  }

  fake.open = (kind) => [...fake.streams].filter((s) => s.kind === kind);
  /** Breaks every open stream of a kind (or all of them). */
  fake.cut = (kind) => {
    for (const s of [...fake.streams]) if (!kind || s.kind === kind) s.cut();
  };
  /** The streams stay open but nothing arrives any more, not even the empty lines. */
  fake.stall = (kind) => {
    for (const s of fake.streams) if (!kind || s.kind === kind) s.stalled = true;
  };
  const emit = (value) => {
    for (const s of fake.open('event')) s.send(value);
  };

  /* ---------- games ---------- */

  const me = () => ({ id: fake.account.id, name: fake.account.username });
  const colorOfMe = (game) => (game.white.id === fake.account.id ? 'white' : 'black');

  function timeOf(game, color, now = Date.now()) {
    const running = game.status === 'started' && game.moves.length >= 2 && game.pos.turn === color;
    return Math.max(0, Math.round(game.time[color] - (running ? now - game.lastAt : 0)));
  }

  function stateOf(game) {
    const now = Date.now();
    const state = {
      type: 'gameState',
      moves: game.moves.join(' '),
      wtime: timeOf(game, 'white', now),
      btime: timeOf(game, 'black', now),
      winc: game.increment,
      binc: game.increment,
      status: game.status,
      wdraw: game.draw === 'white',
      bdraw: game.draw === 'black',
      wtakeback: game.takeback === 'white',
      btakeback: game.takeback === 'black',
    };
    if (game.winner) state.winner = game.winner;
    if (game.status === 'started' && game.moves.length < 2 && game.expirable) {
      state.expiration = { idleMillis: now - game.lastAt, millisToMove: fake.firstMoveMs };
    }
    return state;
  }

  const playerJson = (p) =>
    p.aiLevel ? { aiLevel: p.aiLevel } : { id: p.id, name: p.name, title: null, rating: p.rating, ...(p.provisional ? { provisional: true } : {}) };

  function fullOf(game) {
    return {
      type: 'gameFull',
      id: game.id,
      variant: { key: 'standard', name: 'Standard', short: 'Std' },
      clock: { initial: game.initial, increment: game.increment },
      speed: game.speed,
      perf: { name: game.speed === 'classical' ? 'Classical' : game.speed[0].toUpperCase() + game.speed.slice(1) },
      rated: game.rated,
      createdAt: game.createdAt,
      white: playerJson(game.white),
      black: playerJson(game.black),
      initialFen: 'startpos',
      state: stateOf(game),
    };
  }

  const STATUS_ID = { created: 10, started: 20, aborted: 25, mate: 30, resign: 31, stalemate: 32, timeout: 33, draw: 34, outoftime: 35, cheat: 36, noStart: 37, unknownFinish: 38 };

  function eventInfo(game) {
    const mine = colorOfMe(game);
    const them = game[opposite(mine)];
    const info = {
      fullId: game.id + 'wxyz',
      gameId: game.id,
      fen: makeFen(game.pos.toSetup()),
      color: mine,
      lastMove: game.moves.at(-1) ?? '',
      source: game.source,
      status: { id: STATUS_ID[game.status] ?? 20, name: game.status },
      variant: { key: 'standard', name: 'Standard' },
      speed: game.speed,
      perf: game.speed,
      rating: game[mine].rating,
      rated: game.rated,
      hasMoved: game.moves.length > (mine === 'white' ? 0 : 1),
      opponent: them.aiLevel
        ? { id: null, username: `Stockfish level ${them.aiLevel}`, ai: them.aiLevel }
        : { id: them.id, username: them.name, rating: them.rating },
      isMyTurn: game.status === 'started' && game.pos.turn === mine,
      secondsLeft: Math.round(timeOf(game, mine) / 1000),
      // Bullet cannot be played through the Board API: such a game exists only on the site.
      compat: { bot: false, board: game.speed !== 'bullet' && game.speed !== 'ultraBullet' },
      id: game.id,
    };
    if (game.winner) info.winner = game.winner;
    return info;
  }

  const gameStreams = (game) => fake.open('game').filter((s) => s.gameId === game.id);
  const broadcast = (game) => {
    const state = stateOf(game);
    for (const s of gameStreams(game)) s.send(state);
  };

  function armFlag(game) {
    clearTimeout(game.flagTimer);
    if (game.status !== 'started') return;
    if (game.moves.length < 2) {
      if (!game.expirable) return;
      game.flagTimer = setTimeout(() => finish(game, game.noStartStatus ?? 'aborted', null), fake.firstMoveMs - (Date.now() - game.lastAt));
      return;
    }
    const side = game.pos.turn;
    game.flagTimer = setTimeout(() => finish(game, 'outoftime', opposite(side)), timeOf(game, side) + 1);
  }

  /** Three times the same position, or fifty moves with no capture and no pawn move. */
  function claimable(game) {
    const pos = Chess.default();
    const key = () => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
    const seen = new Map([[key(), 1]]);
    for (const uci of game.moves) {
      pos.play(normalizeMove(pos, parseUci(uci)));
      seen.set(key(), (seen.get(key()) ?? 0) + 1);
    }
    return seen.get(key()) >= 3 || pos.halfmoves >= 100;
  }

  /** A finished game the way `/game/export` and `/api/games/user` give it: it has no analysis yet. */
  function exported(game) {
    const pos = Chess.default();
    const sans = game.moves.map((uci) => makeSanAndPlay(pos, normalizeMove(pos, parseUci(uci))));
    const side = (color) => {
      const player = game[color];
      if (player.aiLevel) return { aiLevel: player.aiLevel };
      const diff = game.ratingDiff === undefined ? undefined : color === colorOfMe(game) ? game.ratingDiff : -game.ratingDiff;
      // The sample keeps its owner as a placeholder and names them when it answers.
      return { user: { name: player.name, id: player.id === fake.account.id ? '@me' : player.id }, rating: player.rating, ...(diff !== undefined ? { ratingDiff: diff } : {}) };
    };
    return {
      id: game.id,
      rated: game.rated,
      variant: 'standard',
      speed: game.speed,
      perf: game.speed,
      createdAt: game.createdAt,
      lastMoveAt: game.lastAt,
      status: game.status,
      source: game.source,
      players: { white: side('white'), black: side('black') },
      ...(game.winner ? { winner: game.winner } : {}),
      moves: sans.join(' '),
      // Centiseconds left to the mover after each move, as Lichess writes them.
      clocks: game.moves.map((_, i) => game.clockLog[i] ?? Math.round(game.initial / 10)),
      clock: { initial: game.initial / 1000, increment: game.increment / 1000, totalTime: game.initial / 1000 + (40 * game.increment) / 1000 },
    };
  }

  function finish(game, status, winner) {
    if (game.status !== 'started') return;
    const now = Date.now();
    game.time = { white: timeOf(game, 'white', now), black: timeOf(game, 'black', now) };
    game.lastAt = now;
    game.status = status;
    game.winner = winner ?? undefined;
    game.draw = null;
    game.takeback = null;
    clearTimeout(game.flagTimer);
    clearTimeout(game.aiTimer);
    broadcast(game);
    for (const s of gameStreams(game)) s.end();
    const info = eventInfo(game);
    if (game.rated && status !== 'aborted' && status !== 'noStart') {
      const mine = colorOfMe(game);
      const diff = winner === mine ? 7 : winner ? -8 : 0;
      game.ratingDiff = diff;
      if (!fake.withoutRatingDiff) {
        info.ratingDiff = diff;
        info.opponent.ratingDiff = -diff;
      }
    }
    emit({ type: 'gameFinish', game: info });
    // From now on the game is in the archive of the account. An aborted one is thrown away.
    if (status !== 'aborted' && game.speed !== 'correspondence') fake.sample.games.add(exported(game));
  }

  /** A move of either side. Returns null, or the reason it is refused. */
  function applyMove(game, color, uci) {
    if (game.status !== 'started' || game.pos.turn !== color) return 'Not your turn, or game already over';
    const parsed = parseUci(uci);
    if (!parsed || !('from' in parsed)) return `Invalid UCI: ${uci}`;
    const move = normalizeMove(game.pos, parsed);
    if (!game.pos.isLegal(move)) return `Piece on ${uci.slice(0, 2)} cannot move to ${uci.slice(2, 4)}`;
    const now = Date.now();
    if (game.moves.length >= 2) game.time[color] = timeOf(game, color, now) + game.increment;
    const side = castlingSide(game.pos, move);
    const written = side && !fake.castlingAsRook ? makeUci({ from: move.from, to: kingCastlesTo(color, side) }) : makeUci(move);
    game.pos.play(move);
    game.moves.push(written);
    game.clockLog[game.moves.length - 1] = Math.round(game.time[color] / 10);
    game.lastAt = now;
    game.draw = null;
    game.takeback = null;
    if (game.pos.isCheckmate()) finish(game, 'mate', color);
    else if (game.pos.isStalemate()) finish(game, 'stalemate', null);
    else if (game.pos.isInsufficientMaterial()) finish(game, 'draw', null);
    else {
      armFlag(game);
      broadcast(game);
      if (fake.aiAuto && game[game.pos.turn].aiLevel) scheduleAi(game);
    }
    return null;
  }

  function scheduleAi(game) {
    clearTimeout(game.aiTimer);
    game.aiTimer = setTimeout(() => {
      if (game.status !== 'started') return;
      const moves = [];
      for (const [from, dests] of game.pos.allDests()) for (const to of dests) moves.push({ from, to });
      const move = moves[Math.floor(Math.random() * moves.length)];
      if (move) applyMove(game, game.pos.turn, makeUci(move));
    }, 250 + Math.random() * 350);
  }

  function rebuild(game, moves) {
    game.pos = Chess.default();
    game.moves = [];
    for (const uci of moves) {
      const move = normalizeMove(game.pos, parseUci(uci));
      game.pos.play(move);
      game.moves.push(uci);
    }
  }

  /**
   * Starts a game for the tester. `color` is the tester's side; `opponent` a
   * user of the site, or { aiLevel }.
   */
  fake.startGame = ({ color = 'white', opponent = fake.users.rivale, limit = 600, increment = 0, rated = true, source = 'lobby', id = randomId(8), time, moves = [], speed } = {}) => {
    const mine = { id: fake.account.id, name: fake.account.username, rating: fake.account.perfs.rapid.rating };
    const game = {
      id,
      white: color === 'white' ? mine : opponent,
      black: color === 'white' ? opponent : mine,
      rated,
      source,
      // A game by correspondence started on the site: only its speed matters here.
      speed: speed ?? speedOf(limit, increment),
      initial: limit * 1000,
      increment: increment * 1000,
      time: { white: time?.white ?? limit * 1000, black: time?.black ?? limit * 1000 },
      createdAt: Date.now(),
      lastAt: Date.now(),
      status: 'started',
      winner: undefined,
      draw: null,
      takeback: null,
      expirable: !opponent.aiLevel && speed !== 'correspondence',
      moves: [],
      clockLog: [],
      pos: Chess.default(),
    };
    rebuild(game, moves);
    fake.games.set(id, game);
    armFlag(game);
    emit({ type: 'gameStart', game: eventInfo(game) });
    if (fake.aiAuto && game[game.pos.turn].aiLevel) scheduleAi(game);
    return game;
  };

  const need = (id) => {
    const game = fake.games.get(id);
    if (!game) throw new Error(`No game ${id}`);
    return game;
  };

  /** The opponent of the tester plays a move. Throws if it is not legal. */
  fake.move = (id, uci) => {
    const game = need(id);
    const refusal = applyMove(game, opposite(colorOfMe(game)), uci);
    if (refusal) throw new Error(`Opponent move ${uci} refused: ${refusal}`);
  };

  /** What the opponent can do besides moving. */
  fake.opponent = (id) => {
    const game = need(id);
    const them = opposite(colorOfMe(game));
    return {
      offerDraw: () => offerDraw(game, them),
      declineDraw: () => declineDraw(game, them),
      proposeTakeback: () => proposeTakeback(game, them),
      declineTakeback: () => declineTakeback(game, them),
      resign: () => finish(game, 'resign', opposite(them)),
      /** Leaves the game: after `seconds` the tester may claim the win. */
      gone: (seconds) => {
        game.goneAt = Date.now() + seconds * 1000;
        for (const s of gameStreams(game)) s.send({ type: 'opponentGone', gone: true, claimWinInSeconds: seconds });
      },
      back: () => {
        game.goneAt = undefined;
        for (const s of gameStreams(game)) s.send({ type: 'opponentGone', gone: false });
      },
      chat: (text) => {
        for (const s of gameStreams(game)) s.send({ type: 'chatLine', room: 'player', username: game[them].name ?? 'Stockfish', text });
      },
    };
  };
  /** What the clocks of Lichess say right now, in milliseconds. */
  fake.clock = (id) => {
    const game = need(id);
    const now = Date.now();
    return { white: timeOf(game, 'white', now), black: timeOf(game, 'black', now) };
  };
  /** Lichess itself ends the game. */
  fake.finish = (id, status, winner = null) => finish(need(id), status, winner);

  function offerDraw(game, color) {
    if (game.status !== 'started') return 'Game already over';
    if (game.draw === opposite(color)) finish(game, 'draw', null);
    else {
      game.draw = color;
      broadcast(game);
    }
    return null;
  }
  function declineDraw(game, color) {
    if (game.draw === opposite(color) || game.draw === color) {
      game.draw = null;
      broadcast(game);
    }
    return null;
  }
  function proposeTakeback(game, color) {
    if (game.status !== 'started') return 'Game already over';
    if (game.takeback === opposite(color)) {
      // Back to the last position in which the proposer was to move.
      const proposer = opposite(color);
      const drop = game.pos.turn === proposer ? 2 : 1;
      const now = Date.now();
      game.time = { white: timeOf(game, 'white', now), black: timeOf(game, 'black', now) };
      rebuild(game, game.moves.slice(0, Math.max(0, game.moves.length - drop)));
      game.lastAt = now;
      game.takeback = null;
      armFlag(game);
    } else {
      if (game.moves.length === 0) return 'No move to take back';
      game.takeback = color;
    }
    broadcast(game);
    return null;
  }
  function declineTakeback(game, color) {
    if (game.takeback) {
      void color;
      game.takeback = null;
      broadcast(game);
    }
    return null;
  }

  /* ---------- seeks and challenges ---------- */

  /** Somebody accepts the tester's seek: the game starts and the seek closes. */
  fake.pair = (options = {}) => {
    const seek = [...fake.seeks][0];
    if (!seek) throw new Error('No seek to pair');
    fake.seeks.delete(seek);
    const game = fake.startGame({ limit: seek.time * 60, increment: seek.increment, rated: seek.rated, source: 'lobby', ...options });
    seek.stream.end();
    return game;
  };
  /** The seek ends without an opponent. */
  fake.expireSeek = () => {
    for (const seek of [...fake.seeks]) {
      fake.seeks.delete(seek);
      seek.stream.end();
    }
  };

  function challengeJson(c, direction) {
    return {
      id: c.id,
      url: `https://lichess.org/${c.id}`,
      status: c.status,
      challenger: { id: c.challenger.id, name: c.challenger.name, rating: c.challenger.rating, title: null, online: true },
      destUser: { id: c.dest.id, name: c.dest.name, rating: c.dest.rating, title: null, online: true },
      variant: { key: 'standard', name: 'Standard', short: 'Std' },
      rated: c.rated,
      speed: speedOf(c.limit, c.increment),
      timeControl: { type: 'clock', limit: c.limit, increment: c.increment, show: `${c.limit / 60}+${c.increment}` },
      color: 'random',
      finalColor: c.finalColor,
      perf: { icon: '', name: 'Rapid' },
      direction,
    };
  }

  /** Somebody challenges the tester. */
  fake.challengeMe = ({ from = fake.users.amica, limit = 600, increment = 0, rated = false, finalColor = 'black' } = {}) => {
    const mine = { ...me(), rating: fake.account.perfs.rapid.rating };
    const c = { id: randomId(8), status: 'created', challenger: from, dest: mine, limit, increment, rated, finalColor };
    fake.challenges.set(c.id, c);
    emit({ type: 'challenge', challenge: challengeJson(c, 'in'), compat: { bot: false, board: true } });
    return c;
  };
  /** The challenger changes their mind. */
  fake.cancelChallenge = (id) => {
    const c = fake.challenges.get(id);
    if (!c || c.status !== 'created') return;
    c.status = 'canceled';
    emit({ type: 'challengeCanceled', challenge: challengeJson(c, 'in') });
  };
  /** The person challenged by the tester answers. */
  fake.answerChallenge = (id, accept, reason = 'generic') => {
    const c = fake.challenges.get(id);
    if (!c || c.status !== 'created') throw new Error(`No pending challenge ${id}`);
    if (accept) {
      c.status = 'accepted';
      fake.startGame({ id: c.id, color: c.finalColor, opponent: c.dest, limit: c.limit, increment: c.increment, rated: c.rated, source: 'friend' });
      c.stream?.send({ done: 'accepted' });
    } else {
      c.status = 'declined';
      const text = { generic: "I'm not accepting challenges at the moment.", later: "This is not the right time for me, please ask again later.", tooslow: 'This time control is too slow for me, please challenge again with a faster game.' }[reason];
      emit({ type: 'challengeDeclined', challenge: { ...challengeJson(c, 'out'), declineReason: text, declineReasonKey: reason } });
      c.stream?.send({ done: 'declined' });
    }
    c.stream?.end();
  };

  /* ---------- HTTP ---------- */

  const readForm = async (req) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    return new URLSearchParams(text);
  };
  const send = (res, status, body, headers = {}) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    res.writeHead(status, { ...CORS, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers });
    res.end(text);
  };
  const tokenOf = (req) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    return fake.tokens.has(token) ? token : null;
  };

  const inFlight = new Map();
  let flying = 0;
  /** Which requests were in flight together, when more than one was: to say which, when a check fails. */
  const flyingNow = new Set();
  fake.whichTogether = [];

  /** Writes an answer of the sample Lichess, pieces and pauses included. */
  async function sendSample(req, res, answer, cors) {
    const headers = { ...cors, ...(answer.headers ?? {}) };
    if (answer.status === 204) {
      res.writeHead(204, headers);
      return res.end();
    }
    if (answer.lines) {
      res.writeHead(answer.status, { ...headers, 'content-type': 'application/x-ndjson' });
      const isGames = req.url.startsWith('/api/games/user/');
      // The connection falls only on an answer long enough to be cut there.
      const cut = isGames && answer.lines.length > fake.cutGamesAfter ? fake.cutGamesAfter : 0;
      if (cut) fake.cutGamesAfter = 0;
      const gap = answer.paced ? fake.pace : isGames && fake.gamesPerSecond ? 1000 / fake.gamesPerSecond : 0;
      let written = 0;
      for (const line of answer.lines) {
        if (res.destroyed) return;
        if (cut && written === cut) return void req.socket.destroy();
        // Half a line now and half later, as a network does.
        const text = `${JSON.stringify(line)}\n`;
        res.write(text.slice(0, text.length >> 1));
        if (gap && written > 0) await sleep(gap);
        res.write(text.slice(text.length >> 1));
        written++;
      }
      return res.end();
    }
    if (answer.text !== undefined) {
      res.writeHead(answer.status, { ...headers, 'content-type': answer.type ?? 'text/plain' });
      return res.end(answer.text);
    }
    return send(res, answer.status, answer.json ?? {}, answer.headers ?? {});
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'https://lichess.org');
    const path = url.pathname;
    const host = HOSTS[(req.headers.host ?? '').split(':')[0]] ?? 'lichess';
    const line = `${req.method} ${path}`;
    const entry = { method: req.method, path, host, query: url.search, status: 0, at: Date.now(), auth: Boolean(req.headers.authorization) };
    res.on('finish', () => (entry.status = res.statusCode));

    if (req.method === 'OPTIONS') {
      // Lichess answers a preflight only under `/api/` and for `.pgn` (lila, `HttpRequestHandler`
      // and `HTTPRequest.isApiOrApp`): anywhere else it is a 404, and the browser never sends
      // the request that carries the token.
      if (host === 'lichess' && !path.startsWith('/api/') && !path.endsWith('.pgn')) {
        fake.refusedPreflights.push(path);
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(204, { ...CORS_OF[host], 'access-control-max-age': '86400' });
      return res.end();
    }
    fake.log.push(entry);

    /* The authorization page: the only thing here that is not the API. */
    if (req.method === 'GET' && path === '/oauth') {
      const q = url.searchParams;
      fake.authorizeRequests.push(Object.fromEntries(q));
      const redirect = q.get('redirect_uri') ?? '';
      const scopes = (q.get('scope') ?? '').split(' ').filter(Boolean);
      const wrong =
        q.get('response_type') !== 'code' ? 'response_type' :
        !q.get('client_id') ? 'client_id' :
        !/^https?:\/\//.test(redirect) || redirect.includes('#') || redirect.includes('?') ? 'redirect_uri' :
        q.get('code_challenge_method') !== 'S256' ? 'code_challenge_method' :
        !/^[A-Za-z0-9_-]{43}$/.test(q.get('code_challenge') ?? '') ? 'code_challenge' :
        scopes.some((s) => !SCOPES.has(s)) ? 'scope' :
        !q.get('state') ? 'state' : null;
      if (wrong) {
        res.writeHead(400, { 'content-type': 'text/plain' });
        return res.end(`invalid_request: ${wrong}`);
      }
      const back = new URL(redirect);
      if (fake.oauth === 'deny') {
        back.searchParams.set('error', 'access_denied');
        back.searchParams.set('error_description', 'user cancelled authorization');
      } else {
        const code = `liu_${randomId(24)}`;
        fake.codes.set(code, { challenge: q.get('code_challenge'), redirect, client: q.get('client_id'), scopes: fake.grant ?? scopes, at: Date.now() });
        back.searchParams.set('code', code);
      }
      back.searchParams.set('state', q.get('state'));
      res.writeHead(302, { location: back.href });
      return res.end();
    }

    let rule = takeRule(line, `${req.method} ${decodeURIComponent(req.url)}`);
    // A browser sends again by itself a request whose connection broke: what
    // was lost stays lost for a moment, so that the client has to notice.
    const lost = fake.losing.find((l) => l.line === line && Date.now() < l.until);
    if (!rule && lost) rule = 'drop';
    else if (rule === 'drop' || rule === 'dropAfter') fake.losing.push({ line, until: Date.now() + 150 });
    if (rule === 'playedButRefused') {
      // The move was played, but the answer got lost and the request came again: Lichess now says no.
      const m = /^\/api\/board\/game\/(\w+)\/move\/(\w+)$/.exec(path);
      const game = fake.games.get(m[1]);
      applyMove(game, colorOfMe(game), m[2]);
      return send(res, 400, { error: 'Not your turn, or game already over' });
    }
    if (rule === 'drop') return void req.socket.destroy();
    if (rule === 'hang') return;
    if (rule && typeof rule === 'object' && rule.wait) await sleep(rule.wait);
    else if (rule && typeof rule === 'object') return send(res, rule.status, rule.body ?? { error: 'Too many requests. Wait and retry.' });
    if (rule === 'dropAfter') {
      // Lichess gets the request and acts on it; the answer never arrives.
      res.writeHead = () => res;
      res.write = () => true;
      res.end = () => {
        req.socket.destroy();
        return res;
      };
    }

    if (fake.latency) {
      const [min, max] = Array.isArray(fake.latency) ? fake.latency : [fake.latency, fake.latency];
      await sleep(min + Math.random() * (max - min));
      // Whoever asked gave up while the request was on its way: it never reaches Lichess.
      // (Counted as arrived, it would stay "in flight" for ever: its connection has already closed.)
      if (res.destroyed || req.socket.destroyed) return;
    }

    if (req.method === 'POST' && path === '/api/token') {
      const form = await readForm(req);
      const code = fake.codes.get(form.get('code'));
      fake.codes.delete(form.get('code'));
      const verifier = form.get('code_verifier') ?? '';
      const hash = createHash('sha256').update(verifier).digest('base64url');
      const fresh = code && Date.now() - code.at < (fake.codeLifetime ?? 60_000);
      if (form.get('grant_type') !== 'authorization_code' || !fresh || hash !== code.challenge || form.get('redirect_uri') !== code.redirect || form.get('client_id') !== code.client) {
        return send(res, 400, { error: 'invalid_grant', error_description: 'authorization code invalid, expired or consumed' });
      }
      // Lichess tokens may be long: this one is.
      const token = `lio_${randomId(520)}`;
      fake.tokens.set(token, new Set(code.scopes));
      return send(res, 200, { token_type: 'Bearer', access_token: token, expires_in: 31_536_000 });
    }

    const token = tokenOf(req);
    const isStream = req.method === 'GET' && host === 'lichess' && (path === '/api/stream/event' || path.startsWith('/api/board/game/stream/') || path.startsWith('/api/stream/broadcast/'));
    if (!isStream) {
      // The app promises one request at a time over all three hosts: counted here, whoever asks.
      fake.together = Math.max(fake.together, ++flying);
      flyingNow.add(line);
      res.on('close', () => flyingNow.delete(line));
      if (flying > 1) fake.whichTogether.push([...flyingNow].join(' + '));
      let landed = false;
      const land = () => {
        if (!landed) flying--;
        landed = true;
      };
      res.on('close', land);
      res.landed = land;
    }

    if (host !== 'lichess') {
      const cors = CORS_OF[host];
      // The explorer of the masters is open; the other two want a token and say so with a page, not with JSON.
      if (host === 'explorer' && path !== '/masters' && !token) {
        res.writeHead(401, { ...cors, 'content-type': 'text/html' });
        return res.end('<html><head><title>401 Authorization Required</title></head><body><center><h1>401 Authorization Required</h1></center><hr><center>nginx</center></body></html>');
      }
      const answer = fake.sample.answer({ method: req.method, host, path, query: url.searchParams, body: '' });
      if (!answer) {
        res.writeHead(404, cors);
        return res.end();
      }
      return sendSample(req, res, answer, cors);
    }

    // The rounds of a public broadcast are given to anyone. A token, if one comes with the request,
    // must hold the permission to read Studies: so the app asks for them without one.
    const round = req.method === 'GET' && (/^\/api\/(stream\/)?broadcast\/round\/\w+\.pgn$/.test(path) || /^\/api\/broadcast\/[^/]+\/[^/]+\/\w+$/.test(path));
    const anonymous = round && !req.headers.authorization;
    if (!token && !anonymous) return send(res, 401, { error: req.headers.authorization ? 'No such token' : 'Missing authorization header' });
    const may = (scope) => anonymous || fake.tokens.get(token).has(scope);
    const who = anonymous ? 'anonymous' : token;

    if (!isStream) {
      // One request at a time, as Lichess asks. The long answers of a seek
      // and of a challenge count only until they start.
      if (inFlight.get(who)) {
        fake.overlaps++;
        return send(res, 429, { error: 'Too many requests. Wait and retry.' });
      }
      inFlight.set(who, true);
      const release = () => inFlight.set(who, false);
      res.release = release;
      res.on('close', release);
      const flush = res.flushHeaders.bind(res);
      res.flushHeaders = () => {
        release();
        res.landed?.();
        flush();
      };
    }

    let m;
    if (req.method === 'DELETE' && path === '/api/token') {
      fake.tokens.delete(token);
      res.writeHead(204, CORS);
      return res.end();
    }
    if (req.method === 'GET' && path === '/api/account') return send(res, 200, fake.account);

    /* Games, puzzles, broadcasts: the sample Lichess answers, after the permission is checked. */
    const live = req.method === 'GET' && /^\/api\/stream\/broadcast\/round\/(\w+)\.pgn$/.exec(path);
    if (live && !may('study:read')) return send(res, 403, { error: 'Missing scope: study:read' });
    if (live && live[1] === fake.sample.broadcast.roundId) {
      res.writeHead(200, { ...CORS, 'content-type': 'application/x-chess-pgn', 'cache-control': 'no-cache' });
      for (const board of fake.sample.broadcast.boards) res.write(`${fake.sample.broadcast.pgn(board)}\n\n`);
      const watcher = { kind: 'broadcast', res, closed: false, end: () => (watcher.closed || ((watcher.closed = true), clearInterval(watcher.timer), fake.streams.delete(watcher), res.end())) };
      if (fake.movePace) watcher.timer = setInterval(() => fake.broadcastMove(), fake.movePace);
      fake.streams.add(watcher);
      res.on('close', () => watcher.end());
      return;
    }
    {
      const wanted = { method: req.method, host, path, query: url.searchParams, body: '' };
      const scope = scopeFor(wanted);
      const sampled = /^\/api\/(games\/(user|export\/_ids)|puzzle|cloud-eval|broadcast|user\/[\w-]+(\/rating-history)?$|crosstable\/)/.test(path);
      if (sampled) {
        if (scope && !may(scope)) return send(res, 403, { error: `Missing scope: ${scope}` });
        if (req.method !== 'GET') for await (const chunk of req) wanted.body += chunk;
        entry.body = wanted.body;
        const answer = fake.sample.answer(wanted);
        if (answer) return sendSample(req, res, answer, CORS);
      }
    }
    if (req.method === 'GET' && path === '/api/account/playing') {
      const playing = [...fake.games.values()].filter((g) => g.status === 'started').map(eventInfo);
      return send(res, 200, { nbMyTurn: playing.filter((g) => g.isMyTurn).length, nowPlaying: playing });
    }

    if (req.method === 'GET' && path === '/api/stream/event') {
      // One stream per token: a new one closes the one before.
      for (const old of fake.open('event')) old.end();
      const stream = openStream(req, res, 'event');
      for (const c of fake.challenges.values()) if (c.status === 'created' && c.dest.id === fake.account.id) stream.send({ type: 'challenge', challenge: challengeJson(c, 'in'), compat: { bot: false, board: true } });
      for (const game of fake.games.values()) if (game.status === 'started') stream.send({ type: 'gameStart', game: eventInfo(game) });
      return;
    }

    if (req.method === 'GET' && (m = /^\/api\/board\/game\/stream\/(\w+)$/.exec(path))) {
      const game = fake.games.get(m[1]);
      if (!game) return send(res, 404, { error: 'Not found.' });
      const stream = openStream(req, res, 'game', { gameId: game.id });
      stream.send(fullOf(game));
      if (game.goneAt) stream.send({ type: 'opponentGone', gone: true, claimWinInSeconds: Math.max(0, Math.ceil((game.goneAt - Date.now()) / 1000)) });
      if (game.status !== 'started') stream.end();
      return;
    }

    if (req.method === 'POST' && path === '/api/board/seek') {
      const form = await readForm(req);
      const time = Number(form.get('time'));
      const increment = Number(form.get('increment'));
      if (!form.has('time') || !form.has('increment') || !(time >= 0 && time <= 180) || !(increment >= 0 && increment <= 180)) {
        return send(res, 400, { error: 'Invalid time control' });
      }
      const speed = speedOf(time * 60, increment);
      if (speed !== 'rapid' && speed !== 'classical') return send(res, 400, { error: 'Only rapid, classical and correspondence can be played with the Board API' });
      const seek = { time, increment, rated: form.get('rated') === 'true', color: form.get('color'), ratingRange: form.get('ratingRange'), at: Date.now() };
      seek.stream = openStream(req, res, 'seek');
      seek.stream.onClientClose = () => {
        if (fake.seeks.delete(seek)) fake.seeksCancelled++;
      };
      fake.seeks.add(seek);
      fake.lastSeek = seek;
      return;
    }

    if (req.method === 'POST' && path === '/api/challenge/ai') {
      const form = await readForm(req);
      const level = Number(form.get('level'));
      const limit = Number(form.get('clock.limit'));
      const increment = Number(form.get('clock.increment') ?? 0);
      if (!Number.isInteger(level) || level < 1 || level > 8) return send(res, 400, { error: 'level: must be between 1 and 8' });
      if (!form.has('clock.limit') || !(limit >= 0 && limit <= 10_800) || !(increment >= 0 && increment <= 60)) return send(res, 400, { error: 'Invalid clock' });
      const asked = form.get('color');
      const color = asked === 'white' || asked === 'black' ? asked : (fake.aiColor ?? (Math.random() < 0.5 ? 'white' : 'black'));
      // The Board API plays the computer from Blitz up: a Bullet is refused, as on Lichess.
      if (['ultraBullet', 'bullet'].includes(speedOf(limit, increment))) return send(res, 400, { error: 'Game incompatible with Board API' });
      const game = fake.startGame({ color, opponent: { aiLevel: level }, limit, increment, rated: false, source: 'ai', time: fake.aiTime });
      fake.lastAi = { level, limit, increment, color: asked };
      return send(res, 201, {
        id: game.id, variant: { key: 'standard', name: 'Standard', short: 'Std' }, speed: game.speed, perf: game.speed, rated: false,
        fen: makeFen(game.pos.toSetup()), turns: 0, source: 'ai', status: { id: 20, name: 'started' }, createdAt: game.createdAt, player: color, fullId: game.id + 'wxyz',
      });
    }

    if (req.method === 'POST' && (m = /^\/api\/challenge\/(\w+)\/(accept|decline|cancel)$/.exec(path))) {
      const c = fake.challenges.get(m[1]);
      if (!c || c.status !== 'created') return send(res, 404, { error: 'Not found.' });
      if (m[2] === 'accept') {
        c.status = 'accepted';
        fake.startGame({ id: c.id, color: c.finalColor, opponent: c.challenger, limit: c.limit, increment: c.increment, rated: c.rated, source: 'friend' });
      } else if (m[2] === 'decline') {
        c.status = 'declined';
        fake.lastDecline = (await readForm(req)).get('reason');
      } else {
        c.status = 'canceled';
        c.stream?.send({ done: 'canceled' });
        c.stream?.end();
      }
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && (m = /^\/api\/challenge\/([\w-]+)$/.exec(path))) {
      const form = await readForm(req);
      const dest = fake.users[m[1].toLowerCase()];
      if (!dest) return send(res, 404, { error: 'Not found.' });
      const limit = Number(form.get('clock.limit'));
      const increment = Number(form.get('clock.increment'));
      if (!form.has('clock.limit') || !form.has('clock.increment') || !(limit >= 0 && limit <= 10_800) || !(increment >= 0 && increment <= 60)) return send(res, 400, { error: 'Invalid clock' });
      if (['ultraBullet', 'bullet'].includes(speedOf(limit, increment))) return send(res, 400, { error: 'Game incompatible with Board API' });
      const mine = { ...me(), rating: fake.account.perfs.rapid.rating };
      const c = { id: randomId(8), status: 'created', challenger: mine, dest, limit, increment, rated: form.get('rated') === 'true', finalColor: fake.challengeColor ?? 'white' };
      fake.challenges.set(c.id, c);
      fake.lastChallenge = c;
      if (form.get('keepAliveStream') !== 'true') return send(res, 200, challengeJson(c, 'out'));
      c.stream = openStream(req, res, 'challenge');
      c.stream.send(challengeJson(c, 'out'));
      c.stream.onClientClose = () => {
        if (c.status === 'created') c.status = 'canceled';
      };
      return;
    }

    // A message in the chat of a game. Like Lichess, it comes back on the stream of the game, to its writer too.
    if (req.method === 'POST' && (m = /^\/api\/board\/game\/(\w+)\/chat$/.exec(path))) {
      const game = fake.games.get(m[1]);
      if (!game) return send(res, 404, { error: 'Not found.' });
      const form = await readForm(req);
      const room = form.get('room');
      const text = (form.get('text') ?? '').trim();
      if ((room !== 'player' && room !== 'spectator') || !text || text.length > 140) return send(res, 400, { error: 'Invalid chat message' });
      fake.said.push({ game: game.id, room, text });
      for (const s of gameStreams(game)) s.send({ type: 'chatLine', room, username: me().name, text });
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && (m = /^\/api\/board\/game\/(\w+)\/(.+)$/.exec(path))) {
      const game = fake.games.get(m[1]);
      if (!game) return send(res, 404, { error: 'Not found.' });
      const mine = colorOfMe(game);
      const [action, arg] = m[2].split('/');
      let refusal = `No such action: ${action}`;
      if (action === 'move') refusal = applyMove(game, mine, arg ?? '');
      else if (game.status !== 'started') refusal = 'Not your turn, or game already over';
      else if (action === 'abort') {
        refusal = game.moves.length < 2 ? null : 'Cannot abort a game that has started';
        if (!refusal) finish(game, 'aborted', null);
      } else if (action === 'resign') {
        refusal = null;
        finish(game, 'resign', opposite(mine));
      } else if (action === 'draw') refusal = arg === 'yes' ? offerDraw(game, mine) : declineDraw(game, mine);
      else if (action === 'takeback') refusal = arg === 'yes' ? proposeTakeback(game, mine) : declineTakeback(game, mine);
      else if (action === 'claim-draw') {
        refusal = claimable(game) ? null : 'No draw to claim';
        if (!refusal) finish(game, 'draw', null);
      } else if (action === 'claim-victory') {
        refusal = game.goneAt && Date.now() >= game.goneAt ? null : 'The opponent is still there';
        if (!refusal) finish(game, 'timeout', mine);
      }
      return refusal ? send(res, 400, { error: refusal }) : send(res, 200, { ok: true });
    }

    return send(res, 404, { error: 'Not found.' });
  }

  const server = createServer(tls, (req, res) => {
    handle(req, res).catch((error) => {
      console.error('fake lichess:', error);
      if (!res.headersSent) send(res, 500, { error: 'fake lichess crashed' });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  fake.port = server.address().port;

  /** One more move on one board of the broadcast, sent to whoever watches: false when the round is over. */
  fake.broadcastMove = () => {
    const pgn = fake.sample.broadcast.step();
    if (pgn === null) return false;
    for (const watcher of fake.open('broadcast')) watcher.res.write(`${pgn}\n\n`);
    return true;
  };

  /** Requests of the log matching "METHOD /path". */
  fake.calls = (match) => fake.log.filter((e) => match.test(`${e.method} ${e.path}`));
  /** Forgets games, challenges and logs between two tests. The tokens stay. */
  /** What the account wrote in the chat of its games. */
  fake.said = [];
  fake.reset = () => {
    fake.refusedPreflights.length = 0;
    fake.said.length = 0;
    for (const game of fake.games.values()) {
      clearTimeout(game.flagTimer);
      clearTimeout(game.aiTimer);
    }
    for (const s of [...fake.streams]) s.end();
    fake.games.clear();
    fake.challenges.clear();
    fake.seeks.clear();
    fake.aiTime = undefined;
    fake.rules.length = 0;
    fake.log.length = 0;
    fake.overlaps = 0;
    fake.together = 0;
    fake.whichTogether.length = 0;
    fake.pace = 400;
    fake.gamesPerSecond = 0;
    fake.cutGamesAfter = 0;
    fake.movePace = 0;
    fake.grant = null;
    fake.useSample();
    fake.losing = [];
    fake.seeksCancelled = 0;
    fake.latency = 0;
    fake.keepAlive = 7000;
    fake.firstWord = 0;
    fake.firstMoveMs = 30_000;
    fake.castlingAsRook = false;
    fake.aiAuto = false;
    fake.oauth = 'grant';
    fake.withoutRatingDiff = false;
    fake.aiColor = undefined;
    fake.challengeColor = undefined;
  };
  fake.close = () =>
    new Promise((resolve) => {
      fake.reset();
      server.closeAllConnections();
      server.close(resolve);
    });

  return fake;
}
