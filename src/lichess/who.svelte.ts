/**
 * Whose games, puzzles and openings the app is showing: the account that
 * logged in, or the sample player of the demo. The sections ask here and do
 * not know which of the two it is.
 */
import { auth, type Me } from './auth.svelte';
import { demoRequested } from './mode';

/** The sample player. The numbers are those of `SampleLichess.account()`. */
export const DEMO_ME: Me = {
  id: 'tu',
  username: 'Tu',
  ratings: { rapid: { rating: 1823, provisional: false }, classical: { rating: 1790, provisional: false } },
};

const forced = typeof location !== 'undefined' && demoRequested(location.search);

/** True when the data are the sample ones: `?demo`, or nobody logged in. */
export const inDemo = (): boolean => forced || auth.me === null;

export const who = (): Me => (inDemo() ? DEMO_ME : auth.me!);
