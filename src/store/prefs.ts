/** Preferences: plain data and validation. The reactive store is in prefs.svelte.ts. */
import type { MotionLevel } from '../board/motion';
import { PIECE_SET_IDS, type PieceSetId } from '../board/pieces';

export interface Prefs {
  /** Light squares, #rrggbb. */
  light: string;
  /** Dark squares, #rrggbb. */
  dark: string;
  pieces: PieceSetId;
  motion: MotionLevel;
  coords: boolean;
  sounds: boolean;
  /** 0 to 1. */
  volume: number;
  /** Link opened by "Apri la mia musica". Empty: the command is hidden. */
  musicUrl: string;
}

export const DEFAULT_PREFS: Readonly<Prefs> = {
  light: '#ebecd0',
  dark: '#739552',
  pieces: 'merida',
  motion: 'piena',
  coords: true,
  sounds: true,
  volume: 0.7,
  musicUrl: '',
};

export interface BoardTheme {
  readonly id: string;
  readonly name: string;
  readonly light: string;
  readonly dark: string;
}

export const BOARD_THEMES: readonly BoardTheme[] = [
  { id: 'verde', name: 'Verde', light: '#ebecd0', dark: '#739552' },
  { id: 'ardesia', name: 'Ardesia', light: '#e3e6eb', dark: '#6c829b' },
  { id: 'noce', name: 'Noce', light: '#f0d9b5', dark: '#b58863' },
  { id: 'grigio', name: 'Grigio', light: '#dcdcdc', dark: '#8f8f8f' },
  { id: 'notte', name: 'Notte', light: '#aab2bb', dark: '#56606c' },
];

export const PREFS_KEY = 'scacchi:aspetto';

const HEX = /^#[0-9a-f]{6}$/i;
const MOTION: readonly MotionLevel[] = ['piena', 'sobria', 'spente'];

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

/**
 * Accepts only an https link, so the command can never run a script or open a
 * local file. Returns the normalised link, or an empty string.
 */
export function cleanMusicUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

/** Builds valid preferences from whatever was stored. Unknown values fall back to defaults. */
export function sanitizePrefs(raw: unknown): Prefs {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const colorsOk = isHexColor(r.light) && isHexColor(r.dark);
  return {
    light: colorsOk ? (r.light as string).toLowerCase() : DEFAULT_PREFS.light,
    dark: colorsOk ? (r.dark as string).toLowerCase() : DEFAULT_PREFS.dark,
    pieces: PIECE_SET_IDS.includes(r.pieces as PieceSetId) ? (r.pieces as PieceSetId) : DEFAULT_PREFS.pieces,
    motion: MOTION.includes(r.motion as MotionLevel) ? (r.motion as MotionLevel) : DEFAULT_PREFS.motion,
    coords: typeof r.coords === 'boolean' ? r.coords : DEFAULT_PREFS.coords,
    sounds: typeof r.sounds === 'boolean' ? r.sounds : DEFAULT_PREFS.sounds,
    volume:
      typeof r.volume === 'number' && Number.isFinite(r.volume)
        ? Math.min(1, Math.max(0, r.volume))
        : DEFAULT_PREFS.volume,
    musicUrl: cleanMusicUrl(r.musicUrl),
  };
}

export function parsePrefs(json: string | null): Prefs {
  if (!json) return { ...DEFAULT_PREFS };
  try {
    return sanitizePrefs(JSON.parse(json));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}
