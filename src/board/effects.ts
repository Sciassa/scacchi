/**
 * Board effects. Every animation here touches only `transform` and `opacity`,
 * through the Web Animations API, so the compositor runs it at the monitor's
 * refresh rate. Durations are in milliseconds, never in frames.
 *
 * Effects never own state: the board cancels them all at once (see Board.stop)
 * and whatever they created is removed there.
 */
import { cellIndex, ringDistances, type Cell } from './geometry';
import { KINDS, type MoveKind } from './kinds';
import { motion } from './motion';

export interface Stage {
  readonly host: HTMLElement;
  /** Everything that tilts and shakes together. */
  readonly tilt: HTMLElement;
  /** The 64 squares, row-major in screen space. */
  readonly squares: readonly HTMLElement[];
  /** One colour overlay per square, for waves and flashes. */
  readonly fx: readonly HTMLElement[];
  readonly topLayer: HTMLElement;
  readonly overLayer: HTMLElement;
}

const STAR =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/></svg>';

/** The symbol of a kind as HTML: text, or a drawn star for "La migliore". */
export const glyphHtml = (kind: MoveKind): string => (kind === 'best' ? STAR : KINDS[kind].glyph);

export interface WaveOptions {
  color: string;
  /** Milliseconds between one ring and the next. */
  gap?: number;
  /** How high pieces jump, in squares. */
  hop?: number;
  /** Scale a square shrinks to when the ring passes. */
  tile?: number;
  /** Rings beyond this distance stay still. */
  max?: number;
  /** Peak opacity of the colour. */
  peak?: number;
}

/**
 * A ring wave from a cell: squares light up and bounce, pieces jump.
 * `pieceAt` returns the piece standing on a grid index, if it should jump.
 */
export function wave(
  stage: Stage,
  origin: Cell,
  pieceAt: (index: number) => HTMLElement | undefined,
  { color, gap = 62, hop = 0.16, tile = 0.86, max = 8, peak = 0.95 }: WaveOptions,
): void {
  const force = motion.force;
  const jump = hop * force;
  const shrink = 1 - (1 - tile) * force;
  const glow = peak * (0.4 + 0.6 * force);
  const dist = ringDistances(origin);

  for (let i = 0; i < 64; i++) {
    const d = dist[i]!;
    if (d === 0 || d > max) continue;
    const delay = d * gap;
    const fade = Math.max(0.25, 1 - d * 0.07);

    const cell = stage.fx[i]!;
    cell.style.background = color;
    cell.animate([{ opacity: 0 }, { opacity: glow * fade, offset: 0.22 }, { opacity: 0 }], {
      duration: 560,
      delay,
      easing: 'ease-out',
    });
    stage.squares[i]!.animate(
      [
        { transform: 'none' },
        { transform: `scale(${1 - (1 - shrink) * fade})`, offset: 0.25 },
        { transform: 'scale(1.03)', offset: 0.6 },
        { transform: 'none' },
      ],
      { duration: 520, delay, easing: 'ease-out' },
    );

    const piece = jump > 0 ? pieceAt(i) : undefined;
    piece?.animate(
      [
        { transform: 'none' },
        { transform: `translateY(${-jump * fade * 100}%) scale(1.06)`, offset: 0.35, easing: 'ease-in' },
        { transform: 'scale(1.04,.94)', offset: 0.72 },
        { transform: 'none' },
      ],
      { duration: 430, delay: delay + 30, easing: 'ease-out' },
    );
  }
}

/** Darkens the board except the cells to keep. Returns the veil to lift later. */
export function veil(stage: Stage, keep: readonly Cell[], alpha: number, fadeIn = 0): HTMLElement {
  const el = document.createElement('div');
  el.className = 'cb-veil';
  el.innerHTML = '<i></i>'.repeat(64);
  const lit = new Set(keep.map(cellIndex));
  Array.from(el.children as HTMLCollectionOf<HTMLElement>).forEach((cell, i) => {
    const target = lit.has(i) ? 0 : alpha;
    cell.style.opacity = String(target);
    if (fadeIn > 0 && target > 0) {
      cell.animate([{ opacity: 0 }, { opacity: target }], { duration: fadeIn, easing: 'ease-out' });
    }
  });
  stage.topLayer.before(el);
  return el;
}

/** Fades a veil in ring by ring, starting from a cell. */
export function veilRings(el: HTMLElement, origin: Cell, gap: number, duration: number): void {
  const dist = ringDistances(origin);
  Array.from(el.children as HTMLCollectionOf<HTMLElement>).forEach((cell, i) => {
    const target = Number(cell.style.opacity);
    if (target > 0) {
      cell.animate([{ opacity: 0 }, { opacity: target }], {
        duration,
        delay: dist[i]! * gap,
        fill: 'backwards',
      });
    }
  });
}

/** Lifts a veil ring by ring from a cell (or towards it, when reversed). */
export function unveil(el: HTMLElement, origin: Cell, gap = 62, reverse = false): void {
  const dist = ringDistances(origin);
  const far = Math.max(...dist);
  const done = Array.from(el.children as HTMLCollectionOf<HTMLElement>).map(
    (cell, i) =>
      cell.animate([{ opacity: cell.style.opacity }, { opacity: 0 }], {
        duration: 200,
        delay: (reverse ? far - dist[i]! : dist[i]!) * gap,
        fill: 'both',
        easing: 'ease-out',
      }).finished,
  );
  const remove = (): void => el.remove();
  Promise.all(done).then(remove, remove);
}

/** The whole board leans towards a cell and settles back. */
export function tilt(stage: Stage, cell: Cell, degrees = 5): void {
  const a = degrees * motion.force;
  const x = (cell.col - 3.5) / 3.5;
  const y = (cell.row - 3.5) / 3.5;
  const pose = (m: number): string =>
    `rotateX(${-y * a * m}deg) rotateY(${x * a * m}deg) scale(${1 - 0.012 * Math.abs(m)})`;
  stage.tilt.animate(
    [
      { transform: pose(0) },
      { transform: pose(1), offset: 0.14 },
      { transform: pose(-0.45), offset: 0.4 },
      { transform: pose(0.18), offset: 0.68 },
      { transform: pose(0) },
    ],
    { duration: 820, easing: 'ease-out' },
  );
}

/** A short horizontal shake. Amplitude in hundredths of the board width. */
export function shake(stage: Stage, amplitude: number): void {
  const a = amplitude * (0.4 + 0.6 * motion.force);
  stage.tilt.animate(
    [0, 1, -1, 0.8, -0.6, 0.35, 0].map((q) => ({ transform: `translateX(${q * a}cqw)` })),
    { duration: 380 },
  );
}

/** A captured piece flies off in the direction of the capturing move. */
export function flyOut(piece: HTMLElement, dx: number, dy: number, strength = 1): void {
  const len = Math.hypot(dx, dy) || 1;
  const spin = (dx || 1) > 0 ? 34 * strength : -34 * strength;
  piece.classList.add('cb-ghost');
  const remove = (): void => piece.remove();
  piece
    .animate(
      [
        { transform: 'none', opacity: 1 },
        {
          transform: `translate(${(dx / len) * 60 * strength}%,${(dy / len) * 60 * strength}%) rotate(${spin}deg) scale(.55)`,
          opacity: 0,
        },
      ],
      { duration: 240 + 90 * strength, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' },
    )
    .finished.then(remove, remove);
}

/**
 * A line drawn from one cell to another, then retracted towards the target.
 * The line is a clipped bar that slides through its own slot: no stroke
 * animation, only a transform.
 */
export function line(stage: Stage, from: Cell, to: Cell, color: string, duration: number): void {
  const dx = to.col - from.col;
  const dy = to.row - from.row;
  const slot = document.createElement('div');
  slot.className = 'cb-line';
  slot.style.left = `${(from.col + 0.5) * 12.5}%`;
  slot.style.top = `${(from.row + 0.5) * 12.5}%`;
  slot.style.width = `${Math.hypot(dx, dy) * 12.5}%`;
  slot.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  const bar = document.createElement('i');
  bar.style.background = color;
  slot.append(bar);
  stage.overLayer.append(slot);
  const remove = (): void => slot.remove();
  bar
    .animate(
      [
        { transform: 'translateX(-101%)', opacity: 0.9 },
        { transform: 'none', opacity: 0.9, offset: 0.35 },
        { transform: 'none', opacity: 0.9, offset: 0.6 },
        { transform: 'translateX(101%)', opacity: 0.6 },
      ],
      { duration, fill: 'both', easing: 'ease-in-out' },
    )
    .finished.then(remove, remove);
}

/** Cracks spreading from a cell. Drawn once, revealed by scaling from the centre. */
export function crack(stage: Stage, cell: Cell): void {
  const cx = cell.col + 0.5;
  const cy = cell.row + 0.5;
  const clamp = (v: number): number => Math.max(0, Math.min(8, v));
  let paths = '';
  for (let i = 0; i < 9; i++) {
    let angle = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
    let x = cx;
    let y = cy;
    let d = `M${x} ${y}`;
    const segments = 3 + Math.floor(Math.random() * 4);
    for (let j = 0; j < segments; j++) {
      angle += (Math.random() - 0.5) * 1.1;
      const step = 0.35 + Math.random() * 0.45;
      x = clamp(x + Math.cos(angle) * step);
      y = clamp(y + Math.sin(angle) * step);
      d += `L${x.toFixed(3)} ${y.toFixed(3)}`;
    }
    paths += `<path d="${d}"/>`;
  }
  const holder = document.createElement('div');
  holder.className = 'cb-crack';
  holder.style.transformOrigin = `${cx * 12.5}% ${cy * 12.5}%`;
  holder.innerHTML = `<svg viewBox="0 0 8 8" aria-hidden="true">${paths}</svg>`;
  stage.overLayer.prepend(holder);
  const remove = (): void => holder.remove();
  holder
    .animate(
      [
        { transform: 'scale(.05)', opacity: 1, easing: 'cubic-bezier(.1,.8,.2,1)' },
        { transform: 'none', opacity: 1, offset: 0.14 },
        { transform: 'none', opacity: 1, offset: 0.6 },
        { transform: 'none', opacity: 0 },
      ],
      { duration: 1300, fill: 'both', easing: 'ease-out' },
    )
    .finished.then(remove, remove);
}

/**
 * The label of a judged move: a small badge on the corner of the square that
 * opens into a pill with the name, then closes back. The badge never moves;
 * the name slides out from under it inside a clipped slot.
 */
export function label(stage: Stage, cell: Cell, kind: MoveKind, animated: boolean): HTMLElement {
  const info = KINDS[kind];
  const opensLeft = cell.col > 4;
  const tag = document.createElement('div');
  tag.className = `cb-tag${opensLeft ? ' lf' : ''}${info.darkText ? ' dk' : ''}`;
  tag.style.setProperty('--c', `var(--k-${kind})`);
  // The checkmate label sits clear of the fallen king on the top ranks.
  const top = kind === 'mate' && cell.row < 2 ? (cell.row + 2) * 12.5 : Math.max(cell.row * 12.5, 2.6);
  tag.style.top = `${top}%`;
  tag.style.left = `${Math.min((cell.col + 1) * 12.5, 97)}%`;
  tag.innerHTML = `<div class="cb-tag-slot"><div class="cb-tag-name">${info.label}</div></div><em>${glyphHtml(kind)}</em>`;
  stage.tilt.append(tag);
  if (!animated) return tag;

  tag.animate(
    [
      { transform: 'translate(-50%,-50%) scale(0)' },
      { transform: 'translate(-50%,-50%) scale(1.25)', offset: 0.6 },
      { transform: 'translate(-50%,-50%) scale(1)' },
    ],
    { duration: 260, easing: 'ease-out' },
  );
  const hidden = `translateX(${opensLeft ? 101 : -101}%)`;
  const hold = kind === 'brilliant' || kind === 'mate' ? 1900 : 1150;
  tag.querySelector('.cb-tag-name')?.animate(
    [
      { transform: hidden, easing: 'cubic-bezier(.2,.9,.2,1)' },
      { transform: 'none', offset: 0.12, easing: 'linear' },
      { transform: 'none', offset: 0.88, easing: 'cubic-bezier(.5,0,.2,1)' },
      { transform: hidden },
    ],
    { duration: hold, delay: 200 },
  );
  return tag;
}

/** A short colour flash on one cell. */
export function flash(stage: Stage, cell: Cell, color: string, peak: number, duration: number, times = 1): void {
  const el = stage.fx[cellIndex(cell)]!;
  el.style.background = color;
  el.animate(
    times > 1 ? [{ opacity: 0 }, { opacity: peak }, { opacity: 0 }] : [{ opacity: peak }, { opacity: 0 }],
    { duration, iterations: times },
  );
}

/** Resolves after `ms`. Used to sequence effects, never to move anything. */
export const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
