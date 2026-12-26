/** Reactive preferences, kept in localStorage and applied to the page. */
import { applyMotionLevel } from '../board/motion';
import { applyPieceSet } from '../board/pieces';
import { setSoundEnabled, setSoundVolume } from '../board/sound';
import { readableOn, textOnLight } from '../ui/color';
import { glowFor } from '../ui/light';
import { DEFAULT_PREFS, parsePrefs, PREFS_KEY, sanitizePrefs, type Prefs } from './prefs';

function read(): Prefs {
  try {
    return parsePrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    // Storage blocked: the app still works, with defaults.
    return { ...DEFAULT_PREFS };
  }
}

export const prefs: Prefs = $state(read());

/** True while the operating system asks for reduced motion. */
export const system = $state({ reducedMotion: false });

export function resetPrefs(): void {
  // The music link is not part of the look: "back to defaults" keeps it.
  Object.assign(prefs, DEFAULT_PREFS, { musicUrl: prefs.musicUrl });
}

/** Call once at startup: applies preferences now and whenever they change. */
export function initPrefs(): void {
  const query = matchMedia('(prefers-reduced-motion: reduce)');
  system.reducedMotion = query.matches;
  query.addEventListener('change', (e) => (system.reducedMotion = e.matches));

  // Another tab changed the preferences: follow it, instead of overwriting
  // its choice with ours at the next change.
  addEventListener('storage', (e) => {
    if (e.key === PREFS_KEY || e.key === null) Object.assign(prefs, read());
  });

  $effect.root(() => {
    $effect(() => {
      const root = document.documentElement;
      root.style.setProperty('--board-light', prefs.light);
      root.style.setProperty('--board-dark', prefs.dark);
      // Coordinates take the colour of the other squares, pushed until it reads.
      root.style.setProperty('--coord-on-light', readableOn(prefs.light, prefs.dark));
      root.style.setProperty('--coord-on-dark', readableOn(prefs.dark, prefs.light));
      root.classList.toggle('no-coords', !prefs.coords);
      // The whole app wears the board: the main action takes the light squares,
      // the light beside the board takes the dark ones, as strong as text allows.
      root.style.setProperty('--on-light', textOnLight(prefs.light));
      const glow = glowFor(prefs.dark);
      root.style.setProperty('--glow-rest', String(glow.rest));
      root.style.setProperty('--glow-idle', String(glow.idle));
      root.style.setProperty('--glow-active', String(glow.active));
    });
    $effect(() => {
      // Interface transitions follow the same switch as the board effects.
      document.documentElement.classList.toggle('calm', system.reducedMotion || prefs.motion === 'spente');
    });
    $effect(() => applyPieceSet(prefs.pieces));
    $effect(() => applyMotionLevel(prefs.motion, system.reducedMotion));
    $effect(() => setSoundEnabled(prefs.sounds));
    $effect(() => setSoundVolume(prefs.volume));
    $effect(() => {
      const clean = sanitizePrefs($state.snapshot(prefs));
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(clean));
      } catch {
        // Nothing to do: preferences last for this visit only.
      }
    });
  });
}
