/**
 * Board effects. Every animation here touches only `transform` and `opacity`,
 * through the Web Animations API, so the compositor runs it at the monitor's
 * refresh rate. Durations are in milliseconds, never in frames.
 *
 * Effects never own state: the board cancels them all at once (see Board.stop)
 * and whatever they created is removed there.
 */
import { fracture, fracturePath } from './crack';
import { cellIndex, ringDistances, type Cell } from './geometry';
import { KINDS, type MoveKind } from './kinds';
import { amp, scaleBy } from './motion';

export interface Stage {
  readonly host: HTMLElement;
  /** Everything that tilts and shakes together. */
  readonly tilt: HTMLElement;
  /** The 64 squares, row-major in screen space. */
  readonly squares: readonly HTMLElement[];
  /** One colour overlay per square, for waves and flashes. */
  readonly fx: readonly HTMLElement[];
  /** Above the squares, below the pieces: marks on the board itself. */
  readonly underLayer: HTMLElement;
  readonly topLayer: HTMLElement;
  readonly overLayer: HTMLElement;
  /** Every animation still running or still holding its last frame. */
  readonly running: Set<Animation>;
  /** Bumped when the board stops everything: later steps of an effect check it. */
  epoch: number;
  /** How fast new animations run: above 1 for the short version of a move. */
  rate: number;
}

/**
 * Starts an animation and remembers it, so the board can cancel them all
 * without asking the document (which would force a style and layout pass).
 * Every animation on a board goes through here.
 */
export function run(
  stage: Stage,
  el: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation {
  const animation = el.animate(keyframes, options);
  if (stage.rate !== 1) animation.playbackRate = stage.rate;
  stage.running.add(animation);
  // An animation that keeps its last frame is still in effect after it ends.
  const holds = options.fill === 'forwards' || options.fill === 'both';
  const forget = (): boolean => stage.running.delete(animation);
  animation.finished.then(() => holds || forget(), forget);
  return animation;
}

const targetOf = (animation: Animation): Element | null =>
  animation.effect instanceof KeyframeEffect ? animation.effect.target : null;

/** True while a remembered animation is still playing on the element. */
export function isAnimating(stage: Stage, el: Element): boolean {
  for (const animation of stage.running) {
    if (animation.playState === 'running' && targetOf(animation) === el) return true;
  }
  return false;
}

/** Cancels the remembered animations of one element. */
export function cancelOn(stage: Stage, el: Element): void {
  for (const animation of stage.running) {
    if (targetOf(animation) === el) animation.cancel();
  }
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

/** Rings up to this distance start at once; the outer ones a little later. */
const NEAR_RINGS = 3;

/**
 * A ring wave from a cell: squares light up and bounce, pieces jump.
 * `pieceAt` returns the piece standing on a grid index, if it should jump.
 *
 * The animations are not created all in one go: that would be a burst of work
 * in the very frame of an impact. The inner rings start in the next task, the
 * outer ones shortly before their turn, each with its delay adjusted to the
 * time already gone.
 */
export function wave(
  stage: Stage,
  origin: Cell,
  pieceAt: (index: number) => HTMLElement | undefined,
  { color, gap = 62, hop = 0.16, tile = 0.86, max = 8, peak = 0.95 }: WaveOptions,
): void {
  const jump = amp(hop);
  const shrink = scaleBy(tile);
  const glow = amp(peak);
  const dist = ringDistances(origin);
  const epoch = stage.epoch;
  const began = performance.now();

  const start = (from: number, to: number): void => {
    if (stage.epoch !== epoch) return;
    const late = performance.now() - began;
    for (let i = 0; i < 64; i++) {
      const d = dist[i]!;
      if (d < from || d > to) continue;
      const delay = Math.max(0, d * gap - late);
      const fade = Math.max(0.25, 1 - d * 0.07);

      const cell = stage.fx[i]!;
      cell.style.background = color;
      run(stage, cell, [{ opacity: 0 }, { opacity: glow * fade, offset: 0.22 }, { opacity: 0 }], {
        duration: 560,
        delay,
        easing: 'ease-out',
      });
      run(
        stage,
        stage.squares[i]!,
        [
          { transform: 'none' },
          { transform: `scale(${1 - (1 - shrink) * fade})`, offset: 0.25 },
          { transform: `scale(${scaleBy(1.03)})`, offset: 0.6 },
          { transform: 'none' },
        ],
        { duration: 520, delay, easing: 'ease-out' },
      );

      const piece = jump > 0 ? pieceAt(i) : undefined;
      if (piece) {
        run(
          stage,
          piece,
          [
            { transform: 'none' },
            { transform: `translateY(${-jump * fade * 100}%) scale(${scaleBy(1.06)})`, offset: 0.35, easing: 'ease-in' },
            { transform: `scale(${scaleBy(1.04)},${scaleBy(0.94)})`, offset: 0.72 },
            { transform: 'none' },
          ],
          { duration: 430, delay: delay + 30, easing: 'ease-out' },
        );
      }
    }
  };

  const near = Math.min(max, NEAR_RINGS);
  setTimeout(() => start(1, near), 0);
  if (max > near) setTimeout(() => start(near + 1, max), Math.max(0, (near + 1) * gap - 50));
}

/**
 * Darkens the board except the cells to keep. Returns the veil to lift later.
 * `alpha` is the darkness at full intensity.
 */
export function veil(stage: Stage, keep: readonly Cell[], alpha: number, fadeIn = 0): HTMLElement {
  const el = document.createElement('div');
  el.className = 'cb-veil';
  el.innerHTML = '<i></i>'.repeat(64);
  const lit = new Set(keep.map(cellIndex));
  Array.from(el.children as HTMLCollectionOf<HTMLElement>).forEach((cell, i) => {
    const target = lit.has(i) ? 0 : amp(alpha);
    cell.style.opacity = String(target);
    if (fadeIn > 0 && target > 0) {
      run(stage, cell, [{ opacity: 0 }, { opacity: target }], { duration: fadeIn, easing: 'ease-out' });
    }
  });
  stage.topLayer.before(el);
  return el;
}

/** Fades a veil in ring by ring, starting from a cell. */
export function veilRings(stage: Stage, el: HTMLElement, origin: Cell, gap: number, duration: number): void {
  const dist = ringDistances(origin);
  Array.from(el.children as HTMLCollectionOf<HTMLElement>).forEach((cell, i) => {
    const target = Number(cell.style.opacity);
    if (target > 0) {
      run(stage, cell, [{ opacity: 0 }, { opacity: target }], {
        duration,
        delay: dist[i]! * gap,
        fill: 'backwards',
      });
    }
  });
}

/** Lifts a veil ring by ring from a cell (or towards it, when reversed). */
export function unveil(stage: Stage, el: HTMLElement, origin: Cell, gap = 62, reverse = false): void {
  const dist = ringDistances(origin);
  const far = Math.max(...dist);
  const done = Array.from(el.children as HTMLCollectionOf<HTMLElement>).map(
    (cell, i) =>
      run(stage, cell, [{ opacity: cell.style.opacity }, { opacity: 0 }], {
        duration: 200,
        delay: (reverse ? far - dist[i]! : dist[i]!) * gap,
        fill: 'both',
        easing: 'ease-out',
      }).finished,
  );
  const remove = (): void => el.remove();
  Promise.all(done).then(remove, remove);
}

/**
 * The board is promoted to its own layer only while it tilts or shakes:
 * `will-change` goes on when the effect starts and off when the last one ends.
 */
function onOwnLayer(stage: Stage, animation: Animation): void {
  stage.tilt.style.willChange = 'transform';
  const clear = (): void => {
    if (!isAnimating(stage, stage.tilt)) stage.tilt.style.willChange = '';
  };
  animation.finished.then(clear, clear);
}

/** The whole board leans towards a cell and settles back. */
export function tilt(stage: Stage, cell: Cell, degrees = 5): void {
  const a = amp(degrees);
  const x = (cell.col - 3.5) / 3.5;
  const y = (cell.row - 3.5) / 3.5;
  const pose = (m: number): string =>
    `rotateX(${-y * a * m}deg) rotateY(${x * a * m}deg) scale(${1 - amp(0.012) * Math.abs(m)})`;
  const animation = run(stage, stage.tilt, 
    [
      { transform: pose(0) },
      { transform: pose(1), offset: 0.14 },
      { transform: pose(-0.45), offset: 0.4 },
      { transform: pose(0.18), offset: 0.68 },
      { transform: pose(0) },
    ],
    { duration: 820, easing: 'ease-out' },
  );
  onOwnLayer(stage, animation);
}

/** A short horizontal shake. Amplitude in hundredths of the board width. */
export function shake(stage: Stage, amplitude: number): void {
  const a = amp(amplitude);
  const animation = run(stage, stage.tilt, 
    [0, 1, -1, 0.8, -0.6, 0.35, 0].map((q) => ({ transform: `translateX(${q * a}cqw)` })),
    { duration: 380 },
  );
  onOwnLayer(stage, animation);
}

/** A captured piece flies off in the direction of the capturing move. */
export function flyOut(stage: Stage, piece: HTMLElement, dx: number, dy: number, strength = 1): void {
  const len = Math.hypot(dx, dy) || 1;
  const spin = (dx || 1) > 0 ? 34 * strength : -34 * strength;
  piece.classList.add('cb-ghost');
  const remove = (): void => piece.remove();
  run(stage, piece, 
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
  const strong = amp(0.9);
  run(stage, bar, 
      [
        { transform: 'translateX(-101%)', opacity: strong },
        { transform: 'none', opacity: strong, offset: 0.35 },
        { transform: 'none', opacity: strong, offset: 0.6 },
        { transform: 'translateX(101%)', opacity: amp(0.6) },
      ],
      { duration, fill: 'both', easing: 'ease-in-out' },
    )
    .finished.then(remove, remove);
}

/**
 * The board cracks around a cell. The fracture is drawn once, under the
 * pieces, and revealed by scaling it out from the point of impact; it heals
 * when the colour comes back. Geometry in crack.ts.
 */
export function crack(stage: Stage, cell: Cell): void {
  const d = fracturePath(fracture(cell));
  const holder = document.createElement('div');
  holder.className = 'cb-crack';
  holder.style.transformOrigin = `${(cell.col + 0.5) * 12.5}% ${(cell.row + 0.5) * 12.5}%`;
  // The same shape twice: a pale edge, a hair to one side, makes the dark
  // line read as a cut in the surface on light and dark squares alike.
  holder.innerHTML = `<svg viewBox="0 0 8 8" aria-hidden="true"><path class="lip" d="${d}"/><path d="${d}"/></svg>`;
  stage.underLayer.append(holder);
  const remove = (): void => holder.remove();
  const dark = amp(1);
  run(
    stage,
    holder,
    [
      { transform: 'scale(.06)', opacity: dark, easing: 'cubic-bezier(.1,.8,.2,1)' },
      { transform: 'none', opacity: dark, offset: 0.11 },
      { transform: 'none', opacity: dark, offset: 0.7 },
      { transform: 'none', opacity: 0 },
    ],
    { duration: 1500, fill: 'both', easing: 'ease-out' },
  ).finished.then(remove, remove);
}

/**
 * The label of a judged move: a small badge on the corner of the square that
 * opens into a pill with the name, then closes back. The badge never moves;
 * the name slides out from under it inside a clipped slot. The badge of a
 * checkmate fades as its name closes, and is gone.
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

  run(stage, tag, 
    [
      { transform: 'translate(-50%,-50%) scale(0)' },
      { transform: `translate(-50%,-50%) scale(${scaleBy(1.25)})`, offset: 0.6 },
      { transform: 'translate(-50%,-50%) scale(1)' },
    ],
    { duration: 260, easing: 'ease-out' },
  );
  const hidden = `translateX(${opensLeft ? 101 : -101}%)`;
  const hold = kind === 'brilliant' || kind === 'mate' ? 1900 : 1150;
  run(
    stage,
    tag.querySelector('.cb-tag-name')!,
    [
      { transform: hidden, easing: 'cubic-bezier(.2,.9,.2,1)' },
      { transform: 'none', offset: 0.12, easing: 'linear' },
      { transform: 'none', offset: 0.88, easing: 'cubic-bezier(.5,0,.2,1)' },
      { transform: hidden },
    ],
    { duration: hold, delay: 200 },
  );
  if (kind === 'mate') {
    // Checkmate is said once: the badge goes with its name, and does not stay on the board.
    tag.style.opacity = '0';
    const gone = (): void => tag.remove();
    run(stage, tag, [{ opacity: 1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: 200 + hold, fill: 'backwards' }).finished.then(gone, gone);
  }
  return tag;
}

/**
 * A pawn turns into the piece it promotes to, in 400 ms: the pawn is squeezed
 * flat while the new piece opens in its place. `pawn` is a temporary copy and
 * is removed at the end; `piece` is the real element, already on its square.
 */
export function promote(stage: Stage, pawn: HTMLElement, piece: HTMLElement): void {
  const remove = (): void => pawn.remove();
  run(stage, pawn, 
      [
        { transform: 'none', opacity: 1 },
        { transform: 'scale(1.14,.32)', opacity: 1, offset: 0.8 },
        { transform: 'scale(1.2,.1)', opacity: 0 },
      ],
      { duration: 180, easing: 'ease-in', fill: 'both' },
    )
    .finished.then(remove, remove);
  run(stage, piece, 
    [
      { transform: 'scale(1.2,.1)', opacity: 0 },
      { transform: 'scale(.95,1.08)', opacity: 1, offset: 0.6 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 240, delay: 160, easing: 'ease-out', fill: 'backwards' },
  );
}

/** A short colour flash on one cell. */
export function flash(stage: Stage, cell: Cell, color: string, peak: number, duration: number, times = 1): void {
  const el = stage.fx[cellIndex(cell)]!;
  el.style.background = color;
  run(stage, el, 
    times > 1 ? [{ opacity: 0 }, { opacity: peak }, { opacity: 0 }] : [{ opacity: peak }, { opacity: 0 }],
    { duration, iterations: times },
  );
}

/** Resolves after `ms`. Used to sequence effects, never to move anything. */
export const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
