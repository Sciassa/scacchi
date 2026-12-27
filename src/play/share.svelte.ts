/**
 * What is going on, told from one tab to the others.
 *
 * Lichess allows one stream of events for a token, so only one tab of this
 * browser holds it (`events.svelte.ts`). That tab knows of every game of the
 * account; the others would know nothing and stay closed. Here the one that
 * holds the stream tells the rest whatever changes, and answers who asks.
 *
 * It is what keeps the demo honest when an account is saved in the browser:
 * a game played in another tab closes the engine and every aid there too.
 * And a tab that plays takes the stream by itself from one that only keeps
 * watch for the demo, which never takes it from anybody.
 *
 * Nothing but the state of `assistance` travels: no token, no moves.
 */
import { hub, playHere } from '../lichess/events.svelte';

import { follow, ownWatch, type Watch } from './assistance.svelte';

const CHANNEL = 'scacchi:watch';

interface Told {
  readonly type: 'watch';
  readonly watch: Watch;
  /** The tab that speaks holds the stream only to keep watch for the demo. */
  readonly guard: boolean;
}

const strings = (value: unknown): string[] | null => (Array.isArray(value) && value.every((item) => typeof item === 'string') ? (value as string[]) : null);

/** What another tab said, if it has the right shape. Anything else is ignored. */
export function readTold(data: unknown): Told | null {
  if (!data || typeof data !== 'object') return null;
  const { type, watch, guard } = data as Record<string, unknown>;
  if (type !== 'watch' || !watch || typeof watch !== 'object') return null;
  const { known, live, correspondence, seeking } = watch as Record<string, unknown>;
  const games = strings(live);
  const slow = strings(correspondence);
  if (typeof known !== 'boolean' || !games || !slow) return null;
  return { type: 'watch', watch: { known, live: games, correspondence: slow, seeking: seeking === true }, guard: guard === true };
}

let started = false;
/** True when this tab follows the account only to protect the demo. */
let guarding = false;

/** Says whether this tab keeps watch for the demo, or plays. */
export function setGuarding(on: boolean): void {
  guarding = on;
}

/** Call once at startup. Without BroadcastChannel a tab that does not hold the stream stays closed, as before. */
export function startSharing(): void {
  if (started || typeof BroadcastChannel !== 'function') return;
  started = true;
  const channel = new BroadcastChannel(CHANNEL);
  const tell = (): void => channel.postMessage({ type: 'watch', watch: ownWatch(), guard: guarding } satisfies Told);

  channel.addEventListener('message', (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (data && typeof data === 'object' && (data as { type?: unknown }).type === 'ask') {
      if (hub.holds) tell();
      return;
    }
    const said = readTold(data);
    if (!said || !hub.elsewhere) return;
    // Who plays comes before who only keeps watch: the stream changes hands, and this tab will know by itself.
    if (said.guard && !guarding) playHere();
    else follow(said.watch);
  });

  $effect.root(() => {
    // The tab that holds the stream tells the others whatever changes.
    $effect(() => {
      const mine = ownWatch();
      if (hub.holds && mine) tell();
    });
    // A tab that does not hold it asks; one that takes it over knows by itself from then on.
    $effect(() => {
      if (hub.elsewhere) channel.postMessage({ type: 'ask' });
      else follow(null);
    });
  });
}
