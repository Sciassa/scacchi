/**
 * Demo or real account.
 *
 * Every call to Lichess will go through one interface with two
 * implementations: the real one and a demo with recorded data. Without a
 * login the app can only run the demo; `?demo` forces it also for who is
 * logged in, so everything can be tried without touching the account.
 */
export type Mode = 'demo' | 'live';

export function demoRequested(search: string): boolean {
  return new URLSearchParams(search).has('demo');
}

export function currentMode(search: string = location.search, hasSession = false): Mode {
  return demoRequested(search) || !hasSession ? 'demo' : 'live';
}
