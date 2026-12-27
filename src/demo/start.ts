/**
 * Turns the demo on: from here on the request queue is answered by the
 * sample Lichess, and what the app remembers goes to an archive of its own.
 *
 * The sample (games, puzzles, openings: more than half a megabyte) is loaded
 * only when the demo is used, never by who has logged in.
 */
import type { Transport } from '../lichess/http.svelte';
import { DEMO_ME } from '../lichess/who.svelte';
import type { SampleLichess, SampleState } from './lichess';

const KEY = 'scacchi:demo';

let loading: Promise<{ sample: SampleLichess; transport: (fallback?: Transport) => Transport }> | null = null;

function stored(): Partial<SampleState> {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SampleState> | null;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function load(): NonNullable<typeof loading> {
  loading ??= Promise.all([import('./lichess'), import('./transport')]).then(([{ SampleLichess }, { sampleTransport }]) => {
    // The games are always "of these days": the moment they are dated from is not kept.
    const { anchor: _old, ...state } = stored();
    const sample: SampleLichess = new SampleLichess({
      me: { id: DEMO_ME.id, name: DEMO_ME.username },
      state,
      changed: () => {
        try {
          localStorage.setItem(KEY, JSON.stringify(sample.state));
        } catch {
          // No room: the demo starts again from the beginning next time.
        }
      },
    });
    return { sample, transport: (fallback) => sampleTransport(sample, fallback ? { fallback } : {}) };
  });
  return loading;
}

/** The sample Lichess of this browser, for what is not a request: the analysis that "arrives", the reset. */
export const demoLichess = async (): Promise<SampleLichess> => (await load()).sample;

/**
 * The transport of the demo. With `fallback`, what the sample does not know
 * (the login itself) goes on to the network; without, nothing ever leaves.
 */
export function demoTransport(fallback?: Transport): Transport {
  let ready: Transport | null = null;
  return async (url, init) => {
    // The login is never the sample's business: no need to load it for that.
    if (fallback && /\/api\/(token|account)(\?|$)/.test(url)) return fallback(url, init);
    return (ready ??= (await load()).transport(fallback))(url, init);
  };
}

/** Forgets what was done in the demo: studies made, puzzles solved, analyses arrived. */
export function resetDemo(): void {
  localStorage.removeItem(KEY);
  loading = null;
}
