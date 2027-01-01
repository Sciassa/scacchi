/**
 * The light beside the board. It always says something: the time left while
 * playing, the judgement of a move while reviewing, and otherwise just the
 * colour of the squares.
 *
 * This file holds the rules, without DOM: what the light may show, and how
 * strong it may get before the text standing on it stops being readable.
 */
import { hasLabel, type MoveKind } from '../board/kinds';
import { blend, contrast } from './color';

export const FLOOR = '#0c0d0c';
export const INK = '#f5f5ec';
export const SOFT = '#a3a79c';
export const AMBER = '#e2a52b';

/** What the lamps beside the board show. */
export type Scene =
  /** The colour of the dark squares, faint. */
  | { readonly type: 'ambient' }
  /** Nothing: the time columns, or a moment of darkness before an impact. */
  | { readonly type: 'dark' }
  /** The colour of a judgement. `flash` is the brief peak of an effect. */
  | { readonly type: 'judgement'; readonly kind: MoveKind; readonly level: 'rest' | 'flash' }
  /** Who was ahead, while a finished game is rewound: green when it was me, red when it was the opponent. */
  | { readonly type: 'lead'; readonly mine: boolean };

/**
 * Fair play, enforced here and not left to each screen: while a live game is
 * on, the light never tells how good a move was. It falls back to darkness,
 * and the time columns are all that is lit.
 */
export function allowedScene(wanted: Scene, liveGame: boolean): Scene {
  if (liveGame) return { type: 'dark' };
  if (wanted.type === 'judgement' && !hasLabel(wanted.kind)) return { type: 'ambient' };
  return wanted;
}

/**
 * The strongest dot of the grain laid over all the light (`grain.png`, written by
 * `tools/grain.mjs`): white, at 2 parts in 255. A test reads the image and holds it to this.
 */
export const GRAIN = 2 / 255;

/** A colour of the light with the strongest dot of the grain on it: the brightest thing a text can stand on. */
export const grained = (colour: string): string => blend(colour, '#ffffff', GRAIN);

/**
 * The highest opacity, up to `cap`, at which a light of this colour on the
 * floor still leaves `text` readable at the contrast `ratio`, grain included.
 */
export function maxGlow(light: string, text: string, cap = 1, ratio = 4.5): number {
  let best = 0;
  for (let step = 1; step <= 100; step++) {
    const alpha = step / 100;
    if (alpha > cap + 1e-9 || contrast(grained(blend(FLOOR, light, alpha)), text) < ratio) break;
    best = alpha;
  }
  return best;
}

export interface Glow {
  /** Lamps at rest: secondary text stands on them. */
  readonly rest: number;
  /** A time column that is waiting: secondary text stands on it. */
  readonly idle: number;
  /** The time column of the side to move: only primary text stands on it. */
  readonly active: number;
}

/** How strong each light may be for a given colour, keeping text at AA. */
export function glowFor(color: string): Glow {
  return {
    rest: maxGlow(color, SOFT, 0.34),
    idle: maxGlow(color, SOFT, 0.2),
    active: maxGlow(color, INK, 0.8),
  };
}

/** The clock digits of a side that is short of time. Lighter than the light they stand on. */
export const AMBER_TEXT = '#ffc14d';

/**
 * The amber column of a side short of time. Its clock turns amber too, so the
 * column may only be as strong as amber digits, and primary text, can bear.
 */
export function lowGlow(): Pick<Glow, 'idle' | 'active'> {
  const base = glowFor(AMBER);
  const digits = maxGlow(AMBER, AMBER_TEXT);
  return { idle: Math.min(base.idle, digits), active: Math.min(base.active, digits) };
}

/** Share of the starting time below which a clock is short: column and digits turn amber. */
export const LOW_TIME = 0.1;

export const isLow = (remaining: number, total: number): boolean => total > 0 && remaining / total < LOW_TIME;

/** The colours of the judgements, as in tokens.css (checked by the tests). */
export const KIND_LIGHT: Readonly<Partial<Record<MoveKind, string>>> = {
  brilliant: '#14a7bd',
  great: '#8a63d2',
  best: '#2f7fd1',
  inacc: '#d3a326',
  mistake: '#d9772b',
  blunder: '#cf4046',
  mate: '#ffffff',
};

/** The light of who was ahead: the green and the red the app has already (`--tb-win`, `--tb-loss`). */
export const LEAD_LIGHT = { mine: '#7fcf8a', theirs: '#cf4046' } as const;

/** What the two lamps are asked to do: a colour (a CSS value) and an opacity. */
export interface Lamp {
  readonly color: string;
  readonly opacity: number;
}

/**
 * Turns a scene into a lamp setting. `boardGlow` is the rest level computed
 * for the current board; `force` is the intensity of effects (1, or 0.45 when
 * sober), which only scales the flash.
 */
export function lampFor(scene: Scene, boardGlow: number, force = 1): Lamp {
  if (scene.type === 'dark') return { color: 'var(--board-dark)', opacity: 0 };
  if (scene.type === 'lead') {
    const tone = scene.mine ? LEAD_LIGHT.mine : LEAD_LIGHT.theirs;
    return { color: tone, opacity: maxGlow(tone, SOFT, 0.34) };
  }
  const hex = scene.type === 'judgement' ? KIND_LIGHT[scene.kind] : undefined;
  if (scene.type === 'ambient' || !hex) return { color: 'var(--board-dark)', opacity: boardGlow };
  const rest = maxGlow(hex, SOFT, 0.34);
  // The flash is brief and only primary text has to hold on it.
  const flash = rest + (maxGlow(hex, INK, 0.95) - rest) * force;
  return { color: hex, opacity: scene.level === 'flash' ? flash : rest };
}
