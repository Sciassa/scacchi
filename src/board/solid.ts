/**
 * What a flat piece is made of when it leaves the board: the same picture,
 * and what is worked out from it once (its outline filled in the tones of an
 * edge, its cross-sections, its two shadows). Nothing here is drawn again
 * while the piece flies: these are the pictures that `air.ts` only moves.
 *
 * The edge takes its tone from the piece itself: the colour most of the
 * picture is filled with, a little darker for a light piece and a little
 * lighter for a dark one, and lighter again towards the two faces, as a bevel.
 */

/** The side of the pictures worked out here, in pixels: an edge is never looked at from close. */
export const SIDE = 256;
/** A cross-section is a column of the picture: this many pixels across the thickness. */
const ACROSS = 12;
/** The tones of the edge, from the middle of the thickness to a face. */
export const TONES = 5;
/** Room around the shadows, so that their blur is never cut: the picture is this much wider than the piece. */
export const NEAR_ROOM = 1.2;
export const FAR_ROOM = 1.7;

const pictures = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement>>();

/** The picture of a piece, decoded: asked for once for each address. */
export function picture(url: string): Promise<HTMLImageElement> {
  const ready = pictures.get(url);
  if (ready) return Promise.resolve(ready);
  let wait = pending.get(url);
  if (!wait) {
    const image = new Image();
    image.src = url;
    wait = image.decode().then(() => {
      pictures.set(url, image);
      pending.delete(url);
      return image;
    });
    pending.set(url, wait);
  }
  return wait;
}

/** The same, only if it is there already: a flight never waits for a picture. */
export const pictureNow = (url: string): HTMLImageElement | undefined => pictures.get(url);

export interface Solid {
  readonly image: HTMLImageElement;
  /** The outline filled with each tone of the edge, darkest first. */
  readonly tones: readonly HTMLCanvasElement[];
  /** The outline in black: what darkens a face as it turns away from the light. */
  readonly dark: HTMLCanvasElement;
  /** A band of light across the outline. */
  readonly gloss: HTMLCanvasElement;
  /** Where the piece is, column by column: `spans(x)` draws the cross-section at a column from 0 to 1. */
  readonly left: number;
  readonly right: number;
  readonly section: (x: number) => HTMLCanvasElement;
  /**
   * The outline in a tone of the edge, spread sideways by `by` pixels of the
   * picture (`SIDE` across): what one layer of the thickness looks like once
   * it is turned, so that the layers close up into one edge. `pad` is how
   * much wider than the picture it is on each side.
   */
  readonly spread: (tone: number, by: number) => { canvas: HTMLCanvasElement; pad: number };
  readonly near: HTMLCanvasElement;
  readonly far: HTMLCanvasElement;
}

type Rgb = readonly [number, number, number];
const blend = (a: Rgb, b: Rgb, f: number): Rgb => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const css = ([r, g, b]: Rgb): string => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

/**
 * The colour of the body of a piece: the mean of its light parts if it is a
 * light piece, of its dark parts if it is a dark one. Its outline and its
 * highlights, which are of the other kind, do not count.
 */
export function bodyColour(data: Uint8ClampedArray, white?: boolean): Rgb {
  const light = [0, 0, 0, 0];
  const dark = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 200) continue;
    const side = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]! > 110 ? light : dark;
    side[0]! += data[i]!;
    side[1]! += data[i + 1]!;
    side[2]! += data[i + 2]!;
    side[3]! += 1;
  }
  // A white piece is its light parts and a black one its dark parts, however thick the outline: only a picture
  // of which nothing is known is taken for what most of it is.
  const wanted = white === undefined ? light[3]! >= dark[3]! : white;
  const most = (wanted ? light : dark)[3]! > 0 ? (wanted ? light : dark) : wanted ? dark : light;
  const n = Math.max(1, most[3]!);
  return [most[0]! / n, most[1]! / n, most[2]! / n];
}

/** The tone of the edge at `t`: 0 in the middle of the thickness, 1 where it meets a face. */
export function edgeTone(body: Rgb, t: number): Rgb {
  const light = 0.2126 * body[0] + 0.7152 * body[1] + 0.0722 * body[2] > 110;
  const base = light ? blend(body, [96, 82, 40], 0.3) : blend(body, [150, 150, 165], 0.22);
  // A narrow range: the thickness is a few layers, and with more between their tones they would be told apart, as sheets.
  return blend(blend(base, BLACK, light ? 0.11 : 0.18), blend(base, WHITE, light ? 0.2 : 0.11), t ** 1.4);
}

const canvasOf = (width: number, height = width): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

function filled(image: HTMLImageElement, colour: string): HTMLCanvasElement {
  const canvas = canvasOf(SIDE);
  const g = canvas.getContext('2d')!;
  g.drawImage(image, 0, 0, SIDE, SIDE);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, SIDE, SIDE);
  return canvas;
}

function shadow(image: HTMLImageElement, room: number, blur: number, fall: number, dark: number): HTMLCanvasElement {
  const size = 192;
  const canvas = canvasOf(size);
  const g = canvas.getContext('2d')!;
  const side = size / room;
  const pad = (size - side) / 2;
  // Only the shadow is wanted: the piece itself is drawn outside the canvas.
  const AWAY = size * 4;
  g.shadowColor = `rgba(0,0,0,${dark})`;
  g.shadowBlur = blur * side;
  g.shadowOffsetX = AWAY;
  g.shadowOffsetY = fall * side;
  g.drawImage(image, pad - AWAY, pad, side, side);
  return canvas;
}

/** A piece as small as it is on a board, and its outline in the tone of its edge: for what is drawn of a whole board at once. */
export interface Small {
  readonly picture: HTMLCanvasElement;
  readonly under: HTMLCanvasElement;
}
const LITTLE = 128;
const smalls = new Map<string, Small>();

/** The small pictures of a piece, if its picture has been decoded. Made once, a millisecond. */
export function smallNow(url: string, white?: boolean): Small | undefined {
  const kept = smalls.get(url);
  if (kept) return kept;
  const image = pictures.get(url);
  if (!image || typeof document === 'undefined') return undefined;
  const small = canvasOf(LITTLE);
  const g = small.getContext('2d', { willReadFrequently: true });
  if (!g) return undefined;
  g.drawImage(image, 0, 0, LITTLE, LITTLE);
  let body: Rgb;
  try {
    body = bodyColour(g.getImageData(0, 0, LITTLE, LITTLE).data, white);
  } catch {
    return undefined;
  }
  const under = canvasOf(LITTLE);
  const u = under.getContext('2d')!;
  u.drawImage(small, 0, 0);
  u.globalCompositeOperation = 'source-in';
  u.fillStyle = css(edgeTone(body, 0));
  u.fillRect(0, 0, LITTLE, LITTLE);
  const made = { picture: small, under };
  smalls.set(url, made);
  return made;
}

const solids = new Map<string, Solid>();

/**
 * The solid of a picture, if the picture has been decoded: worked out the
 * first time a piece of that kind flies, a couple of milliseconds, and kept.
 */
export function solidNow(url: string, white?: boolean): Solid | undefined {
  const kept = solids.get(url);
  if (kept) return kept;
  const image = pictures.get(url);
  if (!image || typeof document === 'undefined') return undefined;
  const probe = canvasOf(SIDE);
  const g = probe.getContext('2d', { willReadFrequently: true });
  if (!g) return undefined;
  g.drawImage(image, 0, 0, SIDE, SIDE);
  let data: Uint8ClampedArray;
  try {
    data = g.getImageData(0, 0, SIDE, SIDE).data;
  } catch {
    return undefined;
  }
  const body = bodyColour(data, white);
  let left = SIDE;
  let right = 0;
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      if (data[(y * SIDE + x) * 4 + 3]! < 60) continue;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  if (right <= left) return undefined;

  const gloss = canvasOf(SIDE);
  const light = gloss.getContext('2d')!;
  light.drawImage(image, 0, 0, SIDE, SIDE);
  light.globalCompositeOperation = 'source-in';
  const band = light.createLinearGradient(0, SIDE * 0.1, SIDE, SIDE * 0.75);
  band.addColorStop(0.3, 'rgba(255,255,255,0)');
  band.addColorStop(0.47, 'rgba(255,255,255,.85)');
  band.addColorStop(0.53, 'rgba(255,255,255,.85)');
  band.addColorStop(0.7, 'rgba(255,255,255,0)');
  light.fillStyle = band;
  light.fillRect(0, 0, SIDE, SIDE);

  const sections = new Map<number, HTMLCanvasElement>();
  const section = (at: number): HTMLCanvasElement => {
    const x = Math.max(0, Math.min(SIDE - 1, Math.round(at * (SIDE - 1))));
    const kept = sections.get(x);
    if (kept) return kept;
    const canvas = canvasOf(ACROSS, SIDE);
    const c = canvas.getContext('2d')!;
    const pixels = c.createImageData(ACROSS, SIDE);
    for (let y = 0; y < SIDE; y++) {
      // A column a few pixels wide: a hair of the picture would otherwise come and go.
      const alpha = Math.max(data[(y * SIDE + x) * 4 + 3]!, data[(y * SIDE + Math.max(0, x - 1)) * 4 + 3]!, data[(y * SIDE + Math.min(SIDE - 1, x + 1)) * 4 + 3]!);
      for (let i = 0; i < ACROSS; i++) {
        const tone = edgeTone(body, Math.abs((i / (ACROSS - 1)) * 2 - 1));
        const o = (y * ACROSS + i) * 4;
        pixels.data[o] = tone[0];
        pixels.data[o + 1] = tone[1];
        pixels.data[o + 2] = tone[2];
        pixels.data[o + 3] = alpha;
      }
    }
    c.putImageData(pixels, 0, 0);
    sections.set(x, canvas);
    return canvas;
  };

  const tones = Array.from({ length: TONES }, (_, i) => filled(image, css(edgeTone(body, i / (TONES - 1)))));
  const masks = new Map<number, { canvas: HTMLCanvasElement; pad: number }>();
  const spreads = new Map<string, { canvas: HTMLCanvasElement; pad: number }>();
  const spread = (tone: number, by: number): { canvas: HTMLCanvasElement; pad: number } => {
    // At half the size of the picture: a turned layer is seen narrower than that, and in movement.
    const half = Math.round(by / 4);
    if (half <= 0) return { canvas: tones[tone]!, pad: 0 };
    const key = `${tone}:${half}`;
    const kept = spreads.get(key);
    if (kept) return kept;
    const side = SIDE / 2;
    let mask = masks.get(half);
    if (!mask) {
      // The outline drawn over itself further and further out: each time twice as far, so a few times are enough.
      const canvas = canvasOf(side + 2 * half, side);
      const g = canvas.getContext('2d')!;
      g.drawImage(tones[0]!, half, 0, side, side);
      let reach = 0;
      while (reach < half) {
        const step = Math.min(reach + 1, half - reach);
        g.drawImage(canvas, step, 0);
        g.drawImage(canvas, -step, 0);
        reach += step;
      }
      mask = { canvas, pad: half * 2 };
      masks.set(half, mask);
    }
    const canvas = copyOf(mask.canvas);
    const g = canvas.getContext('2d')!;
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = css(edgeTone(body, tone / (TONES - 1)));
    g.fillRect(0, 0, canvas.width, canvas.height);
    const made = { canvas, pad: mask.pad };
    spreads.set(key, made);
    return made;
  };

  const solid: Solid = {
    image,
    tones,
    spread,
    dark: filled(image, '#000'),
    gloss,
    left: left / (SIDE - 1),
    right: right / (SIDE - 1),
    section,
    near: shadow(image, NEAR_ROOM, 0.034, 0.017, 0.5),
    far: shadow(image, FAR_ROOM, 0.11, 0, 0.85),
  };
  solids.set(url, solid);
  return solid;
}

/** A copy of a picture worked out here: each place that shows it needs a canvas of its own. */
/** Forgets what was worked out for every picture but these: a set that is no longer shown takes no room. */
export function keepOnly(urls: ReadonlySet<string>): void {
  for (const url of [...solids.keys(), ...smalls.keys(), ...pictures.keys()]) {
    if (urls.has(url)) continue;
    solids.delete(url);
    smalls.delete(url);
    pictures.delete(url);
  }
}

export function copyOf(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = canvasOf(source.width, source.height);
  canvas.getContext('2d')!.drawImage(source, 0, 0);
  return canvas;
}
