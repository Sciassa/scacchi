/**
 * Who is logged in. The token lives in this browser's localStorage and
 * nowhere else: never in an address, a log or an error message.
 *
 * Lichess has no refresh tokens: when a token stops working we forget it
 * and ask to log in again.
 */
import { addressOf, connectSession, LichessError, request, send, slot } from './http.svelte';
import { whyNot } from './why';
import { authorizeUrl, challengeFor, randomString, readReturn, redirectUri, withoutReturn } from './pkce';
import { demoRequested } from './mode';
import { ALL_SCOPES, CLIENT_ID, SCOPES, type Scope } from './config';

export interface Rating {
  readonly rating: number;
  /** True while Lichess still considers the rating a guess. */
  readonly provisional: boolean;
}

export interface Me {
  readonly id: string;
  readonly username: string;
  readonly ratings: Readonly<Partial<Record<RatedSpeed, Rating>>>;
}

const STORE = 'scacchi:lichess';
const PENDING = 'scacchi:oauth';

export const auth: {
  me: Me | null;
  /** What the token may do. A token from before the other sections can only play. */
  scopes: readonly string[];
  /** True between the return from Lichess and the token. */
  busy: boolean;
  /** «Accedi» has been pressed and the browser is on its way to Lichess. */
  going: boolean;
  /** «Esci» has been confirmed and Lichess is being told to forget the token. */
  leaving: boolean;
  /** Why the last attempt failed, in words for the user. Empty when all is well. */
  problem: string;
} = $state({ me: null, scopes: [], busy: false, going: false, leaving: false, problem: '' });

let token: string | null = null;
let leaving = false;
const onChange: (() => void)[] = [];

/** Calls `listener` whenever somebody logs in or out. */
export function onSessionChange(listener: () => void): () => void {
  onChange.push(listener);
  return () => void onChange.splice(onChange.indexOf(listener) >>> 0, 1);
}

export const loggedIn = (): boolean => token !== null;

/** True when the token has every one of these permissions. */
export const can = (...scopes: readonly Scope[]): boolean => scopes.every((scope) => auth.scopes.includes(scope));

/** Lichess said the token lacks these, whatever we believed: remember it, so the section asks. */
export function scopesMissing(...scopes: readonly Scope[]): void {
  auth.scopes = auth.scopes.filter((scope) => !scopes.includes(scope as Scope));
  save();
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The speeds Gioca offers: the rating of each is shown beside its clocks. */
const RATED_SPEEDS = ['blitz', 'rapid', 'classical'] as const;
export type RatedSpeed = (typeof RATED_SPEEDS)[number];

/** Keeps of an account only what the app shows, whatever Lichess sent. */
export function readMe(value: unknown): Me | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { id?: unknown; username?: unknown; perfs?: unknown; ratings?: unknown };
  const id = str(raw.id);
  if (!id) return null;
  const source = (raw.perfs ?? raw.ratings ?? {}) as Record<string, unknown>;
  const ratings: Partial<Record<RatedSpeed, Rating>> = {};
  for (const key of RATED_SPEEDS) {
    const perf = source[key] as { rating?: unknown; prov?: unknown; provisional?: unknown } | undefined;
    if (perf && typeof perf.rating === 'number' && Number.isFinite(perf.rating)) {
      ratings[key] = { rating: Math.round(perf.rating), provisional: perf.prov === true || perf.provisional === true };
    }
  }
  return { id, username: str(raw.username) || id, ratings };
}

function save(): void {
  try {
    if (token) localStorage.setItem(STORE, JSON.stringify({ token, me: auth.me, scopes: auth.scopes }));
    else localStorage.removeItem(STORE);
  } catch {
    // Storage is full or forbidden: the login lasts as long as the page.
  }
}

function forget(problem = ''): void {
  const was = token !== null;
  token = null;
  auth.me = null;
  auth.scopes = [];
  auth.problem = problem;
  save();
  if (was) for (const listener of onChange) listener();
}

function accept(next: string, me: Me, scopes: readonly string[]): void {
  token = next;
  auth.me = me;
  auth.scopes = scopes;
  auth.problem = '';
  save();
  for (const listener of onChange) listener();
}

function load(): void {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { token?: unknown; me?: unknown; scopes?: unknown } | null;
    const me = readMe(raw?.me);
    if (raw && typeof raw.token === 'string' && raw.token && me) {
      token = raw.token;
      auth.me = me;
      // Saved before the other sections existed: it was asked only what playing needs.
      auth.scopes = Array.isArray(raw.scopes) ? raw.scopes.filter((scope): scope is string => typeof scope === 'string') : [...SCOPES];
    }
  } catch {
    token = null;
  }
}

async function fetchMe(): Promise<Me> {
  const me = readMe(await request('/api/account'));
  if (!me) throw new LichessError('refused', 0);
  return me;
}

/** Asks Lichess again who we are: ratings change after every game. */
export async function refreshAccount(): Promise<void> {
  if (!token) return;
  try {
    const me = await fetchMe();
    if (!token) return;
    auth.me = me;
    save();
  } catch {
    // A 401 has already logged us out; anything else keeps what we knew.
  }
}

/**
 * Sends the user to Lichess to grant the permissions: all of them, so it
 * happens once. Who is already logged in keeps the old token until the new
 * one arrives: if they say no, everything they had goes on working.
 */
export async function login(): Promise<void> {
  auth.problem = '';
  auth.going = true;
  try {
    const verifier = randomString();
    const state = randomString(16);
    sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, back: location.hash, scopes: ALL_SCOPES }));
    location.assign(authorizeUrl(redirectUri(), await challengeFor(verifier), state, ALL_SCOPES));
  } catch {
    auth.going = false;
    auth.problem = 'Questo browser non permette l’accesso sicuro a Lichess. Prova con un browser aggiornato.';
  }
}

const PROBLEMS = {
  denied: 'Non hai dato il permesso su Lichess: senza non si può giocare da qui. Puoi riprovare quando vuoi.',
  deniedMore: 'Non hai dato il permesso in più su Lichess. Tutto il resto continua a funzionare; puoi riprovare quando vuoi.',
  interrupted: 'L’accesso si è interrotto a metà. Riprova.',
  expired: 'Il codice di accesso è scaduto o è già stato usato. Riprova.',
  offline: 'Non riesco a raggiungere Lichess. Controlla la connessione e riprova.',
  rate: 'Troppe richieste: Lichess chiede una pausa di un minuto. Riprova tra poco.',
  token: 'L’accesso a Lichess non è più valido. Accedi di nuovo.',
} as const;

/**
 * Called once, before anything reads the address. If Lichess has just sent
 * the user back, the code leaves the address at once and the user returns
 * to the section they were in; the exchange for a token goes on meanwhile.
 */
export function startSession(): void {
  connectSession({
    token: () => token,
    unauthorized: () => {
      if (!leaving) forget(PROBLEMS.token);
    },
  });
  load();
  // Back from Lichess without having answered (the browser shows the page it had kept): the button is itself again.
  addEventListener('pageshow', () => (auth.going = false));
  // Another tab logged in or out: follow it.
  addEventListener('storage', (e) => {
    if (e.key !== STORE) return;
    const had = token;
    token = null;
    auth.me = null;
    auth.scopes = [];
    load();
    if (had !== token) for (const listener of onChange) listener();
  });

  const back = readReturn(location.search);
  const pending = takePending();
  if (!back) {
    // The demo asks nothing to Lichess, not even with an account in this browser.
    if (token && !demoRequested(location.search)) void refreshAccount();
    return;
  }

  const hash = typeof pending?.back === 'string' && pending.back.startsWith('#') ? pending.back : location.hash;
  history.replaceState(null, '', location.pathname + withoutReturn(location.search) + hash);

  if (back.type === 'error') {
    auth.problem = back.error !== 'access_denied' ? PROBLEMS.interrupted : token ? PROBLEMS.deniedMore : PROBLEMS.denied;
    return;
  }
  const verifier = typeof pending?.verifier === 'string' ? pending.verifier : '';
  if (!verifier || pending?.state !== back.state) {
    // A reload half way, or an answer that is not to our question.
    auth.problem = PROBLEMS.interrupted;
    return;
  }
  const scopes = Array.isArray(pending?.scopes) ? pending.scopes.filter((scope): scope is string => typeof scope === 'string') : [...SCOPES];
  void exchange(back.code, verifier, scopes);
}

/** Tells Lichess to forget a token that has just been replaced. Nobody waits for the answer. */
function revoke(old: string): void {
  void slot(() => send(addressOf('/api/token'), { method: 'DELETE', headers: { Authorization: `Bearer ${old}` } }).catch(() => undefined));
}

async function exchange(code: string, verifier: string, scopes: readonly string[]): Promise<void> {
  const before = token;
  auth.busy = true;
  try {
    const answer = await request<{ access_token?: unknown }>('/api/token', {
      method: 'POST',
      form: {
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri(),
        client_id: CLIENT_ID,
      },
    });
    if (typeof answer?.access_token !== 'string' || !answer.access_token) throw new LichessError('refused', 400);
    token = answer.access_token;
    try {
      accept(token, await fetchMe(), scopes);
      if (before && before !== token) revoke(before);
    } catch (error) {
      const offline = error instanceof LichessError && error.kind === 'network';
      forget(offline ? PROBLEMS.offline : PROBLEMS.token);
    }
  } catch (error) {
    // The token we had, if any, is still good.
    token = before;
    auth.problem = !(error instanceof LichessError)
      ? PROBLEMS.offline
      : error.kind === 'rate'
        ? PROBLEMS.rate
        : error.kind === 'refused'
          ? error.status >= 500
            ? whyNot(error, 'completare l’accesso')
            : error.status === 400
              ? PROBLEMS.expired
              : `Lichess non ha completato l’accesso (errore ${error.status}). Riprova.`
          : PROBLEMS.offline;
  } finally {
    auth.busy = false;
  }
}

function takePending(): { verifier?: unknown; state?: unknown; back?: unknown; scopes?: unknown } | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null') as unknown;
    sessionStorage.removeItem(PENDING);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Revokes the token on Lichess, then forgets it here whatever Lichess answered.
 * Returns why Lichess could not be told, or null if it was: out of here one is all the same.
 */
export async function logout(): Promise<LichessError | null> {
  if (!token || leaving) return null;
  leaving = true;
  auth.leaving = true;
  try {
    await request('/api/token', { method: 'DELETE', timeout: 5000 });
    return null;
  } catch (error) {
    // Offline or already revoked: the local copy goes all the same.
    return error instanceof LichessError && error.kind !== 'auth' ? error : null;
  } finally {
    leaving = false;
    auth.leaving = false;
    forget();
  }
}
