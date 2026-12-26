/**
 * Demo or real account.
 *
 * Every call to Lichess will go through one interface with two
 * implementations: the real one and a demo with recorded data. Until the
 * login exists (phase 1) the app always runs in demo mode; `?demo` forces it
 * also afterwards, so new features can be tried without an account.
 */
export type Mode = 'demo' | 'live';

export function demoRequested(search: string): boolean {
  return new URLSearchParams(search).has('demo');
}

export function currentMode(search: string = location.search, hasSession = false): Mode {
  return demoRequested(search) || !hasSession ? 'demo' : 'live';
}
