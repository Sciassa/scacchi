/**
 * Waiting for an analysis. Only the Lichess site can ask its computers to
 * analyse a game: the app opens the game there, in a window beside this
 * one, and then asks Lichess for the game again (when the player comes
 * back here, and every ten seconds) until the analysis is in it. After
 * three minutes it stops asking by itself: Lichess analyses one game at a
 * time and has a daily limit, so it may simply take longer.
 */
import { LichessError } from '../lichess/http.svelte';
import { inDemo } from '../lichess/who.svelte';
import { fetchGame } from './archive.svelte';
import type { StoredGame } from './game';

export const POLL = 10_000;
export const GIVE_UP = 180_000;
/** In the demo there is no site to press a button on: the analysis arrives by itself after this long. */
export const DEMO_ARRIVES = 6_000;

export const waiting: {
  /** The game whose analysis is awaited. */
  id: string | null;
  /** `asking` while it checks by itself, `late` once it has stopped. */
  state: 'idle' | 'asking' | 'late';
  /** Lichess could not be reached at the last check. */
  offline: boolean;
} = $state({ id: null, state: 'idle', offline: false });

let timers: ReturnType<typeof setTimeout>[] = [];
let arrived: ((game: StoredGame) => void) | null = null;
let checking = false;

function clear(): void {
  for (const timer of timers) clearTimeout(timer);
  timers = [];
}

/** Stops waiting: the screen was left, or the analysis is here. */
export function stopWaiting(): void {
  clear();
  arrived = null;
  waiting.id = null;
  waiting.state = 'idle';
  waiting.offline = false;
}

/**
 * Who is told when the analysis arrives. The screen of the game sets it and
 * takes it away when it leaves: the waiting itself goes on, and the list
 * learns of the analysis from the archive.
 */
export function onAnalysis(tell: ((game: StoredGame) => void) | null): void {
  arrived = tell;
}

/** Asks Lichess once whether the analysis is there. */
export async function checkAnalysis(): Promise<void> {
  const id = waiting.id;
  if (!id || checking) return;
  checking = true;
  try {
    const game = await fetchGame(id);
    if (waiting.id !== id) return;
    waiting.offline = false;
    if (game?.analysis) {
      const tell = arrived;
      stopWaiting();
      tell?.(game);
    }
  } catch (error) {
    if (waiting.id !== id) return;
    // Refused because a game is on (or Lichess has not said yet): nothing is asked, and the next turn tries again.
    if (error instanceof LichessError && error.kind === 'forbidden') return;
    waiting.offline = error instanceof LichessError && error.kind === 'network';
  } finally {
    checking = false;
  }
}

/** Where the Lichess window opens: the right half of the screen, so that both stay in view. */
export function besideFeatures(screenWidth: number, screenHeight: number, left = 0, top = 0): string {
  const width = Math.round(Math.max(480, Math.min(1100, screenWidth * 0.42)));
  return `popup=yes,width=${width},height=${Math.round(screenHeight)},left=${Math.round(left + screenWidth - width)},top=${Math.round(top)}`;
}

/** The page of a game on Lichess, from the side of who played it. */
export const lichessGameUrl = (game: Pick<StoredGame, 'id' | 'me'>): string => `https://lichess.org/${game.id}/${game.me}`;

/**
 * Begins to wait for the analysis of `game`. With an account it opens the
 * game on Lichess, where the analysis is asked for; `onArrived` is called
 * once, with the game as Lichess now gives it.
 */
export function awaitAnalysis(game: Pick<StoredGame, 'id' | 'me'>, onArrived: (game: StoredGame) => void, open = true): void {
  stopWaiting();
  waiting.id = game.id;
  waiting.state = 'asking';
  arrived = onArrived;
  if (inDemo()) {
    timers.push(
      setTimeout(() => {
        void import('../demo/start').then(async ({ demoLichess }) => {
          (await demoLichess()).analyse(game.id);
          void checkAnalysis();
        });
      }, DEMO_ARRIVES),
    );
  } else if (open) {
    const screen = window.screen as Screen & { availLeft?: number; availTop?: number };
    window.open(lichessGameUrl(game), 'scacchi-lichess', besideFeatures(screen.availWidth, screen.availHeight, screen.availLeft ?? 0, screen.availTop ?? 0));
  }
  for (let at = POLL; at < GIVE_UP; at += POLL) timers.push(setTimeout(() => void checkAnalysis(), at));
  timers.push(
    setTimeout(() => {
      void checkAnalysis().then(() => {
        if (waiting.id === game.id) waiting.state = 'late';
      });
    }, GIVE_UP),
  );
}

/** "Check again": one more look, after the app has stopped looking by itself. */
export async function checkAgain(): Promise<void> {
  await checkAnalysis();
}

// Coming back to this window is the moment the analysis has most likely been asked for.
if (typeof document !== 'undefined') {
  const back = (): void => {
    if (waiting.id && document.visibilityState === 'visible') void checkAnalysis();
  };
  document.addEventListener('visibilitychange', back);
  window.addEventListener('focus', back);
}
