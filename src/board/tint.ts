/**
 * The colours of the pieces: a pair, a light one and a dark one, chosen among
 * six or picked freely. Pure: what it gives is the text of a picture.
 *
 * A picture is not flooded with one tint. Every colour its drawing uses is
 * placed on a ramp by its lightness (outline, shading, highlights, inner
 * lines each keep their place) and the ramp is what changes: for a light
 * piece it goes from a deep ink of the dark colour to the light colour; for a
 * dark piece from the dark colour to the light one, which draws its details.
 *
 * «Classico» is no pair at all: the pictures as they were drawn, untouched.
 */
import { contrast, luminance } from '../ui/color';

export interface PieceTint {
  /** The light pieces, #rrggbb. */
  readonly light: string;
  /** The dark pieces, #rrggbb. */
  readonly dark: string;
}

export interface PiecePair {
  readonly id: string;
  readonly name: string;
  /** `null`: the pictures as they are. */
  readonly tint: PieceTint | null;
}

/** What the pieces as drawn look like, near enough: for a sample, and for the contrast with the squares. */
export const CLASSIC: PieceTint = { light: '#f3efd4', dark: '#0b0b0f' };

export const PIECE_PAIRS: readonly PiecePair[] = [
  { id: 'classico', name: 'Classico', tint: null },
  { id: 'noce', name: 'Noce', tint: { light: '#f2dfbd', dark: '#55321d' } },
  { id: 'bordeaux', name: 'Bordeaux', tint: { light: '#f4e4da', dark: '#5f1a28' } },
  { id: 'notte', name: 'Notte', tint: { light: '#e6ecf7', dark: '#1c2c58' } },
  { id: 'ghiaccio', name: 'Ghiaccio', tint: { light: '#e4f1f4', dark: '#2f4650' } },
  { id: 'ametista', name: 'Ametista', tint: { light: '#efe6f6', dark: '#40265c' } },
];

/** The light colour is at least this bright, and the dark one at most this (relative luminance): between them 4.8 to 1. */
export const LIGHT_MIN = 0.55;
export const DARK_MAX = 0.075;
/** A piece is told from a square when its body, or its outline, stands off it by this much. */
export const SEEN = 2.4;

type Rgb = readonly [number, number, number];

const parse = (hex: string): Rgb => {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const n = Number.parseInt(full.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: Rgb): string => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: string, b: string, t: number): string => {
  const from = parse(a);
  const to = parse(b);
  return toHex([0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * t) as unknown as Rgb);
};

/** Hue and saturation of a colour, and its lightness, each from 0 to 1. */
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = parse(hex).map((v) => v / 255) as unknown as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl(h: number, s: number, l: number): string {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number): number => {
    const x = ((t % 1) + 1) % 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return toHex([channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255]);
}

/** The same hue, as light or as dark as it takes for `fits` to hold: the closest such tone to the one asked for. */
function toned(hex: string, towards: 0 | 1, fits: (colour: string) => boolean): string {
  if (fits(hex)) return hex;
  const [h, s, l] = toHsl(hex);
  let near = l;
  let far: number = towards;
  for (let i = 0; i < 20; i++) {
    const middle = (near + far) / 2;
    if (fits(fromHsl(h, s, middle))) far = middle;
    else near = middle;
  }
  return fromHsl(h, s, far);
}

/** The light colour really used: the one asked for, or the same hue made light enough. */
export const lightTone = (hex: string): string => toned(hex.toLowerCase(), 1, (colour) => luminance(colour) >= LIGHT_MIN);
/** The dark colour really used: the one asked for, or the same hue made dark enough. */
export const darkTone = (hex: string): string => toned(hex.toLowerCase(), 0, (colour) => luminance(colour) <= DARK_MAX);

/** A pair that is a pair: light stays light and dark stays dark, whatever was picked. */
export const tintOf = (light: string, dark: string): PieceTint => ({ light: lightTone(light), dark: darkTone(dark) });

/** The pair among the six that these colours are, if any. */
export const pairOf = (tint: PieceTint | null): PiecePair | undefined =>
  PIECE_PAIRS.find((pair) => (pair.tint === null ? tint === null : tint !== null && pair.tint.light === tint.light && pair.tint.dark === tint.dark));

/** The outline of the light pieces: the dark colour, deep enough to be ink. */
export const inkOf = (dark: string): string => mix(dark, '#000000', 0.6);

/** Perceived lightness, 0 to 1 (CIE L*). */
function lightness(hex: string): number {
  const y = luminance(hex.length === 4 ? toHex(parse(hex)) : hex.slice(0, 7));
  return y <= 216 / 24389 ? (y * 24389) / 27 / 100 : (116 * Math.cbrt(y) - 16) / 100;
}

/** A colour where a drawing states one: `fill="#fff"`, `stroke:#010101`, `stop-color="#d0cba8"`. */
const COLOUR = /\b(fill|stroke|stop-color)(\s*[:=]\s*["']?\s*)(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})(?![0-9a-fA-F])/g;
const ROOT = /<svg\b[^>]*>/;
const SHAPE = /<(?:path|circle|rect|ellipse|polygon|polyline)\b[^>]*>/g;

/** True if a drawing leaves a shape without a fill of its own: it is then black, which no attribute says. */
const paintsUnsaid = (svg: string): boolean => !/\bfill\s*=/.test(ROOT.exec(svg)?.[0] ?? 'fill=') && (svg.match(SHAPE) ?? []).some((shape) => !/\bfill\s*[:=]/.test(shape));

/** The colours a drawing uses, as written; the black it uses without saying is among them. */
export function coloursOf(svg: string): string[] {
  const said = [...svg.matchAll(COLOUR)].map((found) => found[3]!.toLowerCase());
  return paintsUnsaid(svg) ? [...said, '#000000'] : said;
}

/** Up to this lightness a colour of a dark piece is its body; above, a detail drawn on it. */
const BODY = 0.3;
/** The shaded side of a body is the colour deepened by this much. */
const SHADED = 0.45;

/**
 * Where a colour of a drawing goes, for a pair.
 *
 * A light piece is an outline and a body: the darkest colour of the drawing
 * becomes the ink, the lightest the light colour, and whatever is between
 * keeps its place.
 *
 * A dark piece is a body and the details drawn on it. The body is the dark
 * colour: where the drawing shades it, its lit side is the colour and its
 * other side is deeper. The details go towards the light colour as far as
 * they went towards white.
 */
function ramp(used: readonly number[], white: boolean, tint: PieceTint): (colour: string) => string {
  const low = Math.min(...used);
  const high = Math.max(...used);
  if (white) {
    const ink = inkOf(tint.dark);
    // A drawing of one colour alone is all body.
    return (colour) => mix(ink, tint.light, high - low > 0.02 ? (lightness(colour) - low) / (high - low) : 1);
  }
  const body = used.filter((l) => l <= BODY);
  const lit = body.length > 0 ? Math.max(...body) : low;
  const deep = mix(tint.dark, '#000000', SHADED);
  return (colour) => {
    const l = lightness(colour);
    if (l <= lit) return lit - low > 0.02 ? mix(deep, tint.dark, (l - low) / (lit - low)) : tint.dark;
    return mix(tint.dark, tint.light, Math.min(1, (l - lit) / (Math.max(high, 0.9) - lit)));
  };
}

/**
 * The picture of a piece in the colours of a pair. Each colour of the drawing
 * keeps its part: outline, body, shading, detail.
 */
export function recolour(svg: string, white: boolean, tint: PieceTint): string {
  const used = coloursOf(svg).map(lightness);
  if (used.length === 0) return svg;
  const to = ramp(used, white, tint);
  const painted = svg.replace(COLOUR, (_all, what: string, between: string, colour: string) => `${what}${between}${to(colour)}`);
  // The black nobody wrote is written, on the drawing as a whole: every shape without a fill takes it from there.
  return paintsUnsaid(svg) ? painted.replace(ROOT, (root) => root.replace(/<svg\b/, `<svg fill="${to('#000000')}"`)) : painted;
}

/**
 * A light line around a piece, drawn inside its own picture: the silhouette,
 * grown a little and filled with `colour`, under the drawing. It is worked out
 * when the picture is drawn, not when the piece moves.
 */
export function withRim(svg: string, colour: string): string {
  const open = /<svg\b[^>]*>/.exec(svg);
  const close = svg.lastIndexOf('</svg>');
  if (!open || close < 0) return svg;
  const box = /viewBox="\s*[\d.+-]+[\s,]+[\d.+-]+[\s,]+([\d.]+)/.exec(open[0]);
  const side = box ? Number(box[1]) : 50;
  // Blurred and then made solid again: the silhouette grows evenly, with round corners.
  const grow = (side * 0.014).toFixed(3);
  const filter =
    `<filter id="cb-rim" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${grow}"/>` +
    `<feComponentTransfer result="a"><feFuncA type="linear" slope="9" intercept="-0.6"/></feComponentTransfer>` +
    `<feFlood flood-color="${colour}" result="c"/><feComposite in="c" in2="a" operator="in" result="r"/>` +
    `<feMerge><feMergeNode in="r"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  const start = open.index + open[0].length;
  return `${svg.slice(0, start)}${filter}<g filter="url(#cb-rim)">${svg.slice(start, close)}</g>${svg.slice(close)}`;
}

export interface Rims {
  /** The colour of the line around the light pieces, when they need one. */
  readonly white: string | null;
  readonly black: string | null;
}

/**
 * Which pieces need a line around them on these squares. A light piece has
 * its ink outline, which stands off whatever its body does not. A dark piece
 * is body and outline of one colour: where a square is too close to it, it
 * takes a line of the light colour.
 */
export function rimsFor(tint: PieceTint | null, boardLight: string, boardDark: string): Rims {
  const pair = tint ?? CLASSIC;
  const ink = tint ? inkOf(tint.dark) : '#000000';
  const squares = [boardLight, boardDark];
  const whiteSeen = squares.every((square) => contrast(pair.light, square) >= SEEN || contrast(ink, square) >= SEEN);
  // The line is the light colour of the pair; on squares that would hide that too (neither light nor dark), white.
  const hidden = squares.filter((square) => contrast(pair.dark, square) < SEEN);
  const line = hidden.every((square) => contrast(pair.light, square) >= SEEN) ? pair.light : '#ffffff';
  return { white: whiteSeen ? null : ink, black: hidden.length === 0 ? null : line };
}

/** What a piece shows against a square, at its best: its body, its outline, or the line around it. */
export function standOff(white: boolean, tint: PieceTint | null, rims: Rims, square: string): number {
  const pair = tint ?? CLASSIC;
  const ink = tint ? inkOf(tint.dark) : '#000000';
  const parts = white ? [pair.light, ink, rims.white] : [pair.dark, rims.black];
  return Math.max(...parts.filter((part): part is string => part !== null).map((part) => contrast(part, square)));
}
