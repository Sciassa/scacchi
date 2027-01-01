/**
 * A piece off the board. Everything a flight shows is built here, once,
 * before take-off, and from then on only moved: each element has one
 * animation of its `transform` and, where it fades, one of its `opacity`.
 * Nothing is drawn again while the piece flies.
 *
 *   the board      `.cb-tilt` takes the view: it leans, turns and comes closer
 *   the piece      its flat picture, the same outline behind it in the tones
 *                  of an edge, and its cross-sections, which fill the edge
 *                  when it is seen exactly from the side
 *   its shadows    on the board: the short one it has on its square, and a
 *                  wide, soft one that moves away as it rises
 *   out of focus   a copy of the board blurred once, whose opacity changes;
 *                  while it covers the board, the board itself is not drawn
 *   thickness      the rim of the board, and in the copy a thread under every piece
 *
 * All of it is removed when the flight ends or is stopped: at rest the board
 * weighs what it always did.
 */
import * as fx from './effects';
import { aloft, DISTANCE, DRAWN, type Cast, type Pose, type View } from './flight';
import type { Cell } from './geometry';
import { paintedUrl, type PieceCode } from './pieces';
import { copyOf, FAR_ROOM, picture, SIDE, smallNow, solidNow, TONES } from './solid';

/** Hundredths of the width of the board in a square. */
const U = 12.5;
const EYE = DISTANCE * U;
/** The side of the box a flying piece is drawn in. */
const BOX = DRAWN * U;
/** How thick a piece is: a seventh of a square on the board, drawn as big as the piece is. */
const THICK = 0.14 * BOX;
/** Thinner than this a solid has no depth at all, and the browser would not draw it. */
const FLAT = 0.02;
/** How far a thread of thickness shows under a piece of the board out of focus, in squares. */
const THREAD = 0.07;

/**
 * How much of a flight this browser gets. It only ever goes down, when
 * frames are lost: first the board out of focus, then the light on the
 * piece, then half of its layers. The movement itself is never slowed.
 */
let spare = 0;

const r = (value: number): number => Math.round(value * 1000) / 1000;

const viewCss = (v: View): string =>
  `perspective(${EYE}cqw) translate3d(${r(v.x * U)}cqw,${r(v.y * U)}cqw,${r(v.push * U)}cqw) scale3d(${r(v.zoom)},${r(v.zoom)},${r(v.zoom)}) rotateX(${r(v.pitch)}deg) rotateZ(${r(v.turn)}deg)`;

/**
 * A piece turned more than a quarter shows its other side, which is the same
 * picture mirrored: the solid is kept facing the eye and mirrored instead, so
 * that the picture and the light on it are only ever on one face.
 */
function facing(yaw: number): { angle: number; back: boolean } {
  const turned = (((yaw + 90) % 360) + 360) % 360;
  return { angle: (turned % 180) - 90, back: turned >= 180 };
}

function poseCss(v: View, p: Pose): string {
  const at = aloft(v, p.x, p.y, p.z);
  const { angle, back } = facing(p.yaw);
  const s = p.scale / DRAWN;
  return (
    `translate3d(${r(at.x * U)}cqw,${r(at.y * U)}cqw,${r(at.z * U)}cqw) rotateZ(${r(p.face)}deg) rotateX(${r(p.pitch)}deg) ` +
    `rotateZ(${r(p.roll)}deg) rotateY(${r(angle)}deg) scale3d(${r(back ? -s : s)},${r(s)},${r(s * Math.max(FLAT, p.thick))})`
  );
}

const between = (a: number, b: number, f: number): number => a + (b - a) * f;
const poseBetween = (a: Pose, b: Pose, f: number, yaw: number): Pose => ({
  x: between(a.x, b.x, f),
  y: between(a.y, b.y, f),
  z: between(a.z, b.z, f),
  face: between(a.face, b.face, f),
  pitch: between(a.pitch, b.pitch, f),
  roll: between(a.roll, b.roll, f),
  yaw,
  scale: between(a.scale, b.scale, f),
  thick: between(a.thick, b.thick, f),
  alpha: between(a.alpha, b.alpha, f),
});
const viewBetween = (a: View, b: View, f: number): View => ({
  x: between(a.x, b.x, f),
  y: between(a.y, b.y, f),
  push: between(a.push, b.push, f),
  zoom: between(a.zoom, b.zoom, f),
  pitch: between(a.pitch, b.pitch, f),
  turn: between(a.turn, b.turn, f),
});

/** The keyframes of a piece in the air. Where it passes through its profile there are two at the same instant. */
function poseFrames(times: readonly number[], ms: number, view: readonly View[], poses: readonly Pose[]): Keyframe[] {
  const frames: Keyframe[] = [];
  for (let i = 0; i < times.length; i++) {
    const p = poses[i]!;
    frames.push({ offset: times[i]! / ms, transform: poseCss(view[i]!, p) });
    const next = poses[i + 1];
    if (!next || next.yaw === p.yaw) continue;
    const edge = Math.floor((Math.min(p.yaw, next.yaw) + 90) / 180) * 180 + 90;
    if (edge <= Math.min(p.yaw, next.yaw) || edge >= Math.max(p.yaw, next.yaw)) continue;
    // Seen from the side the two ways of standing look the same: the jump does not show.
    const f = (edge - p.yaw) / (next.yaw - p.yaw);
    const way = next.yaw > p.yaw ? 1 : -1;
    const v = viewBetween(view[i]!, view[i + 1]!, f);
    const offset = between(times[i]!, times[i + 1]!, f) / ms;
    frames.push({ offset, transform: poseCss(v, poseBetween(p, next, f, edge - way * 0.01)) });
    frames.push({ offset, transform: poseCss(v, poseBetween(p, next, f, edge + way * 0.01)) });
  }
  return frames;
}

/**
 * A step between 0 and 1: what is hidden is not drawn at all, so a layer is
 * shown only while it can be seen. Two keyframes at the same instant: nothing fades.
 */
function shown(times: readonly number[], ms: number, on: (i: number) => boolean): Keyframe[] {
  const frames: Keyframe[] = [];
  let was = on(0);
  for (let i = 0; i < times.length; i++) {
    const now = on(i);
    if (now !== was) frames.push({ offset: times[i]! / ms, opacity: was ? 1 : 0 });
    if (now !== was || i === 0 || i === times.length - 1) frames.push({ offset: times[i]! / ms, opacity: now ? 1 : 0 });
    was = now;
  }
  return frames;
}

/**
 * The same step for what holds several things in depth: an opacity there would press them flat,
 * so what is hidden is made nothing instead, and one animation does for all it holds.
 */
function held(times: readonly number[], ms: number, on: (i: number) => boolean): Keyframe[] {
  return shown(times, ms, on).map((frame) => ({ offset: frame.offset ?? null, transform: frame.opacity ? 'none' : 'scale(0)' }));
}

/** How many layers the thickness is made of. */
const LAYERS = 4;
/**
 * The angles, in degrees from facing the eye, at which the layers change for
 * wider ones: closer together as the piece nears its profile, where a degree
 * is worth more. Past the last the layers are seen on edge, and the
 * cross-sections are the piece.
 */
const BANDS = [0, 10, 35, 55, 68, 78, 87];
/** From where the cross-sections are shown too. */
const RIBS_FROM = 62;

/** Where across the piece its cross-sections are taken. */
function ribsOf(solid: { left: number; right: number }, half: boolean): number[] {
  const count = half ? 12 : 24;
  return Array.from({ length: count }, (_, k) => between(solid.left, solid.right, (k + 0.5) / count));
}

/** The layers of the thickness: how deep, in which tone, between which angles, and how much wider than the outline. */
function layersOf(half: boolean): { depth: number; tone: number; from: number; to: number; by: number }[] {
  const count = half ? LAYERS / 2 : LAYERS;
  // In pixels of the picture, for a piece that fills its square as on a large board: a little too wide on a small one, which does not show.
  const gap = (0.14 * SIDE) / 0.94 / count;
  const layers = [];
  for (let k = 0; k < count; k++) {
    const depth = -1 + (2 * k) / count;
    const tone = Math.round(Math.abs(depth) * (TONES - 1));
    for (let band = 0; band < BANDS.length - 1; band++) {
      // Hardly turned, half of them are enough.
      if (band === 0 && k % 2 === 1) continue;
      const to = BANDS[band + 1]!;
      layers.push({ depth, tone, from: BANDS[band]!, to, by: band === 0 ? 0 : gap * Math.tan((to * Math.PI) / 180) });
    }
  }
  return layers;
}

/**
 * Works out, while nothing else is going on, the pictures a flight of these
 * pieces is made of: the first flight then starts as lightly as the others.
 * One piece at a time, and nothing at all where a flight would not be shown.
 */
export function warm(codes: readonly PieceCode[]): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const left = [...new Set(codes)];
  const later = (work: () => void): void => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(work, { timeout: 4000 });
    else setTimeout(work, 300);
  };
  const next = (): void => {
    const code = left.shift();
    if (!code) return;
    const url = paintedUrl(code);
    void picture(url).then(
      () =>
        later(() => {
          const solid = solidNow(url, code[0] === 'w');
          if (solid) {
            const half = spare >= 3;
            for (const layer of layersOf(half)) solid.spread(layer.tone, layer.by);
            for (const x of ribsOf(solid, half)) solid.section(x);
          }
          smallNow(url, code[0] === 'w');
          next();
        }),
      () => next(),
    );
  };
  later(next);
}

const sampled = (times: readonly number[], ms: number, value: (i: number) => Keyframe): Keyframe[] =>
  times.map((t, i) => ({ offset: t / ms, ...value(i) }));

/** A piece that flies. */
export interface Body {
  readonly code: PieceCode;
  readonly poses: readonly Pose[];
  /** Its shadow on the board. A piece that has been hit has none. */
  readonly casts?: readonly Cast[];
  /** A piece that has been hit: fewer layers, and no light on it. */
  readonly plain?: boolean;
}

export interface Standing {
  readonly code: PieceCode;
  readonly cell: Cell;
}

export interface Haze {
  /** Its opacity at each instant. */
  readonly amount: readonly number[];
  /** The pieces on the board while it shows. */
  readonly standing: readonly Standing[];
  /** The squares that are coloured under them. */
  readonly lit: readonly { readonly cell: Cell; readonly color: string; readonly alpha: number }[];
}

export interface Takeoff {
  readonly ms: number;
  readonly times: readonly number[];
  readonly view: readonly View[];
  /** The board out of focus: once for each piece that leaves it, with what stands on it then. */
  readonly haze: readonly Haze[];
  readonly bodies: readonly Body[];
}

export interface Air {
  /** The element of each body: what the piece is made of while it is up. */
  readonly bodies: readonly HTMLElement[];
  /** A layer above the pieces in the air that follows the view: a piece that has landed waits here. */
  readonly landed: HTMLElement;
  /** Takes everything away. Safe to call twice. */
  clear(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

/** Starts an animation of the flight: all of them are cancelled together when it ends. */
type Go = (el: Element, keyframes: Keyframe[]) => void;
/**
 * A picture of a piece for this flight: the one kept ready if nothing else is showing it, a copy otherwise.
 * Dozens of them go up with a piece, and copying each cost more than everything else at take-off.
 */
type Lend = (picture: HTMLCanvasElement) => HTMLCanvasElement;

/** What one piece in the air is made of. */
function build(go: Go, lend: Lend, spec: Takeoff, body: Body, viewFrames: Keyframe[], fill: number): HTMLElement {
  const { ms, times, view } = spec;
  const solid = solidNow(paintedUrl(body.code), body.code[0] === 'w');
  const lift = el('div', body.plain ? 'cb-lift cb-hit' : 'cb-lift');
  const frames = poseFrames(times, ms, view, body.poses);
  // How far from facing the eye the piece is at each instant: most of what it is made of shows only from the side.
  const angles = body.poses.map((p) => (p.alpha > 0 && p.thick > 0.05 ? facing(p.yaw) : null));
  // The most the piece is turned between this instant and the next: what is shown now has to do until then,
  // and a screen may draw many times in between.
  const turned = angles.map((now, i) => {
    const next = angles[i + 1] ?? now;
    if (!now || !next) return now ? Math.abs(now.angle) : next ? Math.abs(next.angle) : -1;
    return now.back !== next.back ? 90 : Math.max(Math.abs(now.angle), Math.abs(next.angle));
  });
  const half = spare >= 3 || !!body.plain;

  // Its cross-sections first, in a space of their own: they are never in front of the piece.
  if (solid) {
    const rig = el('div', 'cb-rig');
    const slab = el('div', 'cb-slab');
    const ribs = el('div', 'cb-band');
    for (const x of ribsOf(solid, half)) {
      const rib = lend(solid.section(x));
      rib.className = 'cb-rib';
      rib.style.width = `${r(THICK)}cqw`;
      rib.style.left = `calc(50% - ${r(THICK / 2)}cqw)`;
      rib.style.transform = `translateX(${r((x - 0.5) * fill * BOX)}cqw) rotateY(90deg)`;
      ribs.append(rib);
    }
    // Across the piece, they are seen only when it is well turned: all of them together.
    slab.append(ribs);
    go(ribs, held(times, ms, (i) => turned[i]! > RIBS_FROM));
    rig.append(slab);
    lift.append(rig);
    go(rig, viewFrames);
    go(slab, frames);
  }

  const rig = el('div', 'cb-rig');
  const slab = el('div', 'cb-slab');
  if (solid) {
    // The thickness: the outline again, layer behind layer, from the back of the piece to just behind its face.
    // Turned, each is as much wider as it takes to reach the next: the edge is one surface, not steps.
    // Those of one range of angles are shown and hidden together.
    const bands = new Map<number, HTMLElement>();
    for (const { depth, tone, from, to, by } of layersOf(half)) {
      let band = bands.get(from);
      if (!band) {
        band = el('div', 'cb-band');
        bands.set(from, band);
        slab.append(band);
        go(band, held(times, ms, (i) => turned[i]! >= from && turned[i]! < to));
      }
      const { canvas, pad } = solid.spread(tone, by);
      const layer = lend(canvas);
      layer.className = 'cb-layer';
      if (pad) {
        layer.style.left = `${r(((1 - fill) / 2 - (fill * pad) / SIDE) * 100)}%`;
        layer.style.width = `${r(fill * (1 + (2 * pad) / SIDE) * 100)}%`;
      }
      layer.style.transform = `translateZ(${r((depth * THICK) / 2)}cqw)`;
      band.append(layer);
    }
  }
  const face = el('b', `cb-pc cb-bare ${body.code}`);
  face.style.transform = `translateZ(${r(THICK / 2)}cqw)`;
  slab.append(face);
  const turns = body.poses.some((p) => Math.abs(p.yaw) > 1);
  if (solid && !body.plain && turns) {
    // The face darkens as it turns away, and the light crosses it as it turns back.
    const dark = lend(solid.dark);
    dark.className = 'cb-layer cb-dim';
    dark.style.transform = `translateZ(${r(THICK / 2 + 0.02)}cqw)`;
    slab.append(dark);
    go(dark, sampled(times, ms, (i) => ({ opacity: r((1 - Math.abs(Math.cos((body.poses[i]!.yaw * Math.PI) / 180))) * 0.42) })));
    if (spare < 2) {
      const gloss = lend(solid.gloss);
      gloss.className = 'cb-layer cb-gloss';
      gloss.style.transform = `translateZ(${r(THICK / 2 + 0.04)}cqw)`;
      slab.append(gloss);
      go(gloss, sampled(times, ms, (i) => ({ opacity: r(glint(body.poses[i]!)) })));
    }
  }
  rig.append(slab);
  lift.append(rig);
  go(rig, viewFrames);
  go(slab, frames);
  if (body.poses.some((p) => p.alpha < 1)) {
    go(lift, sampled(times, ms, (i) => ({ opacity: r(body.poses[i]!.alpha) })));
  }
  return lift;
}

/** The light on the face: it comes from the upper left, and shows as the face turns through it. */
function glint(pose: Pose): number {
  const { angle } = facing(pose.yaw);
  const through = Math.exp(-(((angle + 24) / 26) ** 2));
  return 0.5 * through * Math.min(1, pose.z / 2.2);
}

/** The two shadows of a piece in the air, on the board. */
function shadows(go: Go, lend: Lend, spec: Takeoff, body: Body, fill: number): HTMLElement[] {
  const casts = body.casts;
  if (!casts) return [];
  const { ms, times } = spec;
  const placed = (i: number): Keyframe => {
    const c = casts[i]!;
    return { transform: `translate(${r(c.x * U)}cqw,${r(c.y * U)}cqw) scale(${r(c.wide)},${r(c.long)})` };
  };
  const near = el('b', `cb-cast cb-near ${body.code}`);
  go(near, sampled(times, ms, placed));
  go(near, sampled(times, ms, (i) => ({ opacity: r(casts[i]!.near) })));
  const solid = solidNow(paintedUrl(body.code), body.code[0] === 'w');
  if (!solid) return [near];
  const far = lend(solid.far);
  far.className = 'cb-far';
  // As wide as the picture it was blurred from, with the room the blur needs, around the same square.
  const side = FAR_ROOM * fill * U;
  far.style.width = far.style.height = `${r(side)}cqw`;
  far.style.left = far.style.top = `${r((U - side) / 2)}cqw`;
  go(far, sampled(times, ms, placed));
  go(far, sampled(times, ms, (i) => ({ opacity: r(casts[i]!.far) })));
  return [near, far];
}

/** The colours of the squares as they are now: read once, before take-off. */
function squareColours(stage: fx.Stage): { light: string; dark: string } {
  const style = getComputedStyle(stage.host);
  return { light: style.getPropertyValue('--board-light').trim() || '#eeeed2', dark: style.getPropertyValue('--board-dark').trim() || '#769656' };
}

/** The fill of a piece on this board, as a fraction of its square. */
function pieceFill(stage: fx.Stage): number {
  const value = parseFloat(getComputedStyle(stage.tilt).getPropertyValue('--pc-fill'));
  return Number.isFinite(value) ? value / 100 : 0.94;
}

/**
 * The board and its pieces out of focus, and darker: drawn once, small, and
 * blurred once. From then on only its opacity changes.
 */
function haze(spec: Haze, colours: { light: string; dark: string }, fill: number, lean: number): HTMLCanvasElement | null {
  const side = 480;
  const canvas = el('canvas', 'cb-haze');
  canvas.width = canvas.height = side;
  const sharp = document.createElement('canvas');
  sharp.width = sharp.height = side;
  const g = sharp.getContext('2d');
  // Nothing shows through it: what it covers need not be drawn.
  const out = canvas.getContext('2d', { alpha: false });
  if (!g || !out) return null;
  const q = side / 8;
  for (let i = 0; i < 64; i++) {
    g.fillStyle = ((i & 7) + (i >> 3)) % 2 ? colours.dark : colours.light;
    g.fillRect((i & 7) * q, (i >> 3) * q, q, q);
  }
  for (const mark of spec.lit) {
    g.globalAlpha = mark.alpha;
    g.fillStyle = mark.color;
    g.fillRect(mark.cell.col * q, mark.cell.row * q, q, q);
  }
  g.globalAlpha = 1;
  const pad = (q * (1 - fill)) / 2;
  for (const piece of spec.standing) {
    const small = smallNow(paintedUrl(piece.code), piece.code[0] === 'w');
    if (!small) continue;
    const x = piece.cell.col * q + pad;
    const y = piece.cell.row * q + pad;
    g.drawImage(small.under, x, y + q * THREAD * lean, q * fill, q * fill);
    g.drawImage(small.picture, x, y, q * fill, q * fill);
  }
  // What is far from the piece in the air is a little darker too.
  g.fillStyle = 'rgba(6,7,10,.3)';
  g.fillRect(0, 0, side, side);
  // The edges are repeated outwards before blurring, or the blur would let the floor in.
  out.filter = `blur(${r((side / 808) * 2.4)}px)`;
  out.drawImage(sharp, -2, -2, side + 4, side + 4);
  out.filter = 'none';
  return canvas;
}

/** Frames are counted while a piece flies: if too many are late, the next flight is lighter. */
function watch(): () => void {
  if (typeof requestAnimationFrame === 'undefined') return () => {};
  const gaps: number[] = [];
  let last = 0;
  let id = requestAnimationFrame(function tick(now) {
    if (last) gaps.push(now - last);
    last = now;
    id = requestAnimationFrame(tick);
  });
  return () => {
    cancelAnimationFrame(id);
    if (gaps.length < 30 || spare >= 3) return;
    const sorted = [...gaps].sort((a, b) => a - b);
    const usual = sorted[Math.floor(sorted.length / 2)]!;
    // A frame is late when it takes more than twice the usual one, and more than a sixtieth of a second and a half.
    const late = gaps.filter((gap) => gap > Math.max(usual * 2.2, 25)).length;
    if (late / gaps.length > 0.06 || usual > 25) {
      spare += 1;
      // Said on the page, for whoever measures it.
      document.documentElement.dataset.flight = String(spare);
    }
  };
}

/** Builds everything and starts it. `pieces` is the layer of the pieces of the board. */
export function takeOff(stage: fx.Stage, pieces: HTMLElement, spec: Takeoff): Air {
  const { ms, times, view } = spec;
  const started: Animation[] = [];
  // Each keeps its last frame until everything is taken away together: a late timer never shows a gap.
  const go: Go = (node, keyframes) => void started.push(fx.run(stage, node, keyframes, { duration: ms, fill: 'both' }));
  const viewFrames = sampled(times, ms, (i) => ({ transform: viewCss(view[i]!) }));
  const fill = pieceFill(stage);
  const lean = Math.min(1, Math.max(...view.map((v) => v.pitch)) / 24);
  const lent = new Set<HTMLCanvasElement>();
  const lend: Lend = (picture) => {
    if (picture.isConnected || lent.has(picture)) return copyOf(picture);
    lent.add(picture);
    picture.removeAttribute('style');
    return picture;
  };

  const air = el('div', 'cb-air');
  air.style.setProperty('--box', `${BOX}cqw`);
  // On the plane of the board: its rim, which shows when it leans back, the board out of focus, the shadows.
  const plane = el('div', 'cb-rig');
  const rim = el('i', 'cb-rim');
  plane.append(rim);
  air.append(plane);
  go(plane, viewFrames);
  go(rim, sampled(times, ms, (i) => ({ opacity: r(Math.min(1, Math.max(0, view[i]!.pitch) / 3)) })));

  // While the board is wholly out of focus its copy stands in for it: the board itself is not drawn.
  let covered: boolean[] | null = null;
  if (spare < 1) {
    const colours = squareColours(stage);
    for (const blurred of spec.haze) {
      if (!blurred.amount.some((h) => h > 0.02)) continue;
      const copy = haze(blurred, colours, fill, lean);
      if (!copy) continue;
      plane.append(copy);
      go(copy, sampled(times, ms, (i) => ({ opacity: r(blurred.amount[i]!) })));
      covered ??= times.map(() => false);
      blurred.amount.forEach((h, i) => (covered![i] ||= h >= 0.999));
    }
  }

  const bodies = spec.bodies.map((body) => {
    plane.append(...shadows(go, lend, spec, body, fill));
    return build(go, lend, spec, body, viewFrames, fill);
  });
  air.append(...bodies);
  const landed = el('div', 'cb-rig cb-landed');
  air.append(landed);
  go(landed, viewFrames);

  stage.host.classList.add('cb-aloft');
  go(stage.tilt, viewFrames);
  if (covered) go(stage.tilt, shown(times, ms, (i) => !covered![i]));
  stage.host.append(air);

  const counted = watch();
  let cleared = false;
  return {
    bodies,
    landed,
    clear(): void {
      if (cleared) return;
      cleared = true;
      counted();
      // A piece that was waiting above the others goes back among them.
      pieces.append(...landed.children);
      air.remove();
      for (const animation of started) animation.cancel();
      // What was lent is kept for the next flight, and holds on to nothing of this one.
      for (const picture of lent) picture.remove();
      stage.host.classList.remove('cb-aloft');
      // An effect that shook the board while a flight was starting left it on a layer of its own: nothing moves it now.
      if (!fx.isAnimating(stage, stage.tilt)) stage.tilt.style.willChange = '';
    },
  };
}

/** The ring that widens from the square a piece has hit, and the glow of the square itself. */
export function ring(stage: fx.Stage, cell: Cell, color: string, weight: number): void {
  const away = (node: HTMLElement, keyframes: Keyframe[], duration: number): void => {
    node.style.left = `${cell.col * U}%`;
    node.style.top = `${cell.row * U}%`;
    node.style.color = color;
    stage.overLayer.append(node);
    const remove = (): void => node.remove();
    fx.run(stage, node, keyframes, { duration, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).finished.then(remove, remove);
  };
  const by = Math.min(1.5, weight);
  away(el('i', 'cb-ring-out'), [{ transform: 'none', opacity: 0.9 }, { transform: `scale(${r(1 + 2.6 * by)})`, opacity: 0 }], 700);
  away(el('i', 'cb-glow'), [{ opacity: Math.min(1, 0.85 * by) }, { opacity: 0 }], 900);
}
