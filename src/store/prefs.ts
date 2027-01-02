/** Preferences: plain data and validation. The reactive store is in prefs.svelte.ts. */
import { DEFAULT_DROP, DROP_STYLES, type DropStyle } from '../board/drop';
import type { MotionLevel } from '../board/motion';
import { PIECE_SET_IDS, type PieceLook, type PieceSetId } from '../board/pieces';
import { rimsFor, tintOf, type PieceTint } from '../board/tint';

export interface Prefs {
  /** Light squares, #rrggbb. */
  light: string;
  /** Dark squares, #rrggbb. */
  dark: string;
  pieces: PieceSetId;
  /** The colour of the light pieces and of the dark ones, #rrggbb; both empty for «Classico», the pieces as drawn. */
  pieceLight: string;
  pieceDark: string;
  motion: MotionLevel;
  /** What a dragged piece does when it is let go. */
  drop: DropStyle;
  coords: boolean;
  sounds: boolean;
  /** 0 to 1. */
  volume: number;
}

export const DEFAULT_PREFS: Readonly<Prefs> = {
  light: '#ebecd0',
  dark: '#739552',
  pieces: 'merida',
  pieceLight: '',
  pieceDark: '',
  motion: 'piena',
  drop: DEFAULT_DROP,
  coords: true,
  sounds: true,
  volume: 0.7,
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
 * Builds valid preferences from whatever was stored. Unknown values fall back
 * to defaults; keys of an older version (the music link) are simply left out.
 */
export function sanitizePrefs(raw: unknown): Prefs {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const colorsOk = isHexColor(r.light) && isHexColor(r.dark);
  // A pair or nothing, and always a light and a dark one: a tone that is not is corrected, keeping its hue.
  const tint = isHexColor(r.pieceLight) && isHexColor(r.pieceDark) ? tintOf(r.pieceLight, r.pieceDark) : null;
  return {
    light: colorsOk ? (r.light as string).toLowerCase() : DEFAULT_PREFS.light,
    dark: colorsOk ? (r.dark as string).toLowerCase() : DEFAULT_PREFS.dark,
    pieces: PIECE_SET_IDS.includes(r.pieces as PieceSetId) ? (r.pieces as PieceSetId) : DEFAULT_PREFS.pieces,
    pieceLight: tint?.light ?? '',
    pieceDark: tint?.dark ?? '',
    motion: MOTION.includes(r.motion as MotionLevel) ? (r.motion as MotionLevel) : DEFAULT_PREFS.motion,
    drop: DROP_STYLES.includes(r.drop as DropStyle) ? (r.drop as DropStyle) : DEFAULT_PREFS.drop,
    coords: typeof r.coords === 'boolean' ? r.coords : DEFAULT_PREFS.coords,
    sounds: typeof r.sounds === 'boolean' ? r.sounds : DEFAULT_PREFS.sounds,
    volume:
      typeof r.volume === 'number' && Number.isFinite(r.volume)
        ? Math.min(1, Math.max(0, r.volume))
        : DEFAULT_PREFS.volume,
  };
}

/** The colours chosen for the pieces: none for «Classico». */
export const tintIn = (prefs: Pick<Prefs, 'pieceLight' | 'pieceDark'>): PieceTint | null =>
  isHexColor(prefs.pieceLight) && isHexColor(prefs.pieceDark) ? tintOf(prefs.pieceLight, prefs.pieceDark) : null;

/** How the pieces are shown with these preferences: their colours, and a line around those the squares would hide. */
export function lookOf(prefs: Pick<Prefs, 'pieceLight' | 'pieceDark' | 'light' | 'dark'>): PieceLook {
  const tint = tintIn(prefs);
  return { tint, rims: rimsFor(tint, prefs.light, prefs.dark) };
}

export function parsePrefs(json: string | null): Prefs {
  if (!json) return { ...DEFAULT_PREFS };
  try {
    return sanitizePrefs(JSON.parse(json));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}
