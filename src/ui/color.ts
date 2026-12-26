/** Colour maths for contrast, on `#rrggbb` strings. */

type Rgb = readonly [number, number, number];

function parse(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (rgb: Rgb): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Relative luminance, as WCAG defines it. */
export function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Black or white, whichever reads better on the background. */
export const inkOn = (background: string): '#000000' | '#ffffff' =>
  contrast(background, '#000000') >= contrast(background, '#ffffff') ? '#000000' : '#ffffff';

/**
 * The colour closest to `wanted` that reaches the contrast `min` on
 * `background`: `wanted` itself when it is enough, otherwise pushed step by
 * step towards black or white.
 */
export function readableOn(background: string, wanted: string, min = 4.5): string {
  if (contrast(background, wanted) >= min) return wanted;
  const from = parse(wanted);
  const to = parse(inkOn(background));
  for (let step = 1; step <= 20; step++) {
    const t = step / 20;
    const mixed = toHex([0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * t) as unknown as Rgb);
    if (contrast(background, mixed) >= min) return mixed;
  }
  return toHex(to);
}

/** `over` laid on `under` at the given opacity, the way the browser composites it. */
export function blend(under: string, over: string, alpha: number): string {
  const a = parse(under);
  const b = parse(over);
  return toHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * alpha) as unknown as Rgb);
}

/** Text for the main action, which is painted in the colour of the light squares. */
export const textOnLight = (light: string): string =>
  contrast(light, '#14160f') >= 4.5 ? '#14160f' : inkOn(light);
