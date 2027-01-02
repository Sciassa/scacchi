/**
 * The board. Plain DOM, driven imperatively: Svelte never re-renders it, so
 * effects keep full control of every element they animate.
 *
 * Layers, bottom to top: squares, cracks and the shadows of lifted pieces, pieces, the arrows
 * and circles I draw, colour overlays, veil, lifted pieces, lines, label.
 */
import './board.css';

import { Chess } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import type { Color, NormalMove, Piece, Square } from 'chessops/types';
import { makeSquare, makeUci, roleToChar } from 'chessops/util';

import { ring, takeOff, type Air, type Body, type Standing } from './air';
import { arrowPath, FADE_FROM, fadeOf, RING_RADIUS, RING_WIDTH, HAIRLINE } from './arrows';
import { briefRate, slideTime } from './brief';
import { BASE, drop, GLIDE_EASING, heldScale, landing, landingTime, lifting, PIVOTS, type Release } from './drop';
import * as fx from './effects';
import { cutAt, flight, flung, impactTime, jolt, mate, SETTLE, type Cut, type Frame } from './flight';
import { cellIndex, cellOf, isDarkCell, ringDistances, type Cell } from './geometry';
import { hasLabel, KINDS, kindColor, type MoveKind } from './kinds';
import { planMove, targetsFrom, type Target } from './legal';
import { amp, motion, scaleBy } from './motion';
import { speakSan } from './notation';
import { keepPainted, type PieceCode } from './pieces';
import { playSound } from './sound';

export interface BoardOptions {
  /** Small boards carry no coordinates, labels or announcements. */
  mini?: boolean;
  orientation?: Color;
  /** Accessible name of the board. */
  label?: string;
}

export interface PlayOptions {
  /** The piece was dragged to its square: skip the slide. */
  dropped?: boolean;
  /** Where it was let go: from there it lands on its square, the way chosen in Aspetto. */
  release?: Release;
  /**
   * The short version, for games in progress: the same move, sped up to end
   * within 400 ms. Checkmate keeps its full length.
   */
  brief?: boolean;
  /**
   * The piece leaves the board and flies to its square, whatever the kind of
   * the move: the move a review stops on, the moves that show why. Geniale,
   * Grande mossa and Scacco matto fly by themselves.
   */
  flight?: Cut;
  /**
   * The colour its square takes when it lands, when that is not the colour of the move itself:
   * the moves that show why an error is one land in the colour of the error. No label comes with it.
   */
  tint?: MoveKind;
  /**
   * How a move without a flight leaves the board on its way: `shadow`, a
   * small lift with its shadow coming away (every big board); `plain`, the
   * slide as it always was; `none`, it stays down, for when there is no time.
   */
  lift?: 'shadow' | 'plain' | 'none';
}

interface PieceNode {
  readonly el: HTMLElement;
  piece: Piece;
}

/**
 * Something I drew on the board: an arrow from a square to another, or a
 * circle on one square (`to` is `from`). `alt` is the second colour.
 */
export interface Shape {
  readonly from: Square;
  readonly to: Square;
  readonly alt: boolean;
}

/**
 * What a click of the right button means to whoever moves the pieces, asked
 * before a circle is drawn. True: there was something to take back (a
 * premove, a piece chosen), and it has been taken back.
 */
export type RightClick = () => boolean;

const SVG = 'http://www.w3.org/2000/svg';
const sameShape = (a: Shape, b: Shape): boolean => a.from === b.from && a.to === b.to;
/** Each arrow has its own gradient, and an id must be unique in the page. */
let drawn = 0;

const CHECK = 'radial-gradient(closest-side,#ff3b45,#ff3b45 45%,#e0434a88)';
const WRONG = '#cf4046';
const HINT = '#d9c27a';
const COLOR_NAME: Readonly<Record<Color, string>> = { white: 'Bianco', black: 'Nero' };

const codeOf = (p: Piece): PieceCode => `${p.color[0]}${roleToChar(p.role)}` as PieceCode;
const pieceClass = (p: Piece): string => `cb-pc ${codeOf(p)}`;

/** How long the badge of a checkmate stays when nothing is animated: as long as its name would. */
const MATE_SAYS = 2100;
const SLIDE = 'cubic-bezier(.35,.05,.2,1)';
/** The square a piece has left, until it lands: the plain colour of a move. */
const LEFT = 'var(--last)';
/** The shadow of a piece in the hand: how much wider than the piece it gets, how far it falls (in squares), how light. */
const CAST_GROWTH = 0.07;
const CAST_FALL = 0.075;
const CAST_LIGHT = 0.62;
/** Where a piece that is put down without having been carried is: on its square. */
const AT_REST = { x: 0, y: 0, tilt: 0, cell: 0, fresh: false } as const satisfies Release;
/** The classes of a piece in the hand: drawn at its real size, standing on its base, its short shadow gone. */
const UP = ['cb-true', 'cb-held', 'cb-bare'] as const;

export class Board {
  readonly host: HTMLElement;
  readonly mini: boolean;

  #pos: Chess = Chess.default();
  #orientation: Color;
  #at = new Map<Square, PieceNode>();
  #last: { from: Square; to: Square; kind: MoveKind } | null = null;
  #tag: HTMLElement | null = null;
  #onStop = new Set<() => void>();

  readonly #stage: fx.Stage;
  readonly #marks: HTMLElement[];
  readonly #piecesLayer: HTMLElement;
  /** What is in the air, and what a flight listens to: both taken away when it ends or is stopped. */
  /**
   * How long after the last `play()` its piece lands, in milliseconds: 0 if it
   * does not leave the board. Known as soon as `play()` has been called: the
   * lamps of the room wait for it.
   */
  impact = 0;
  #air: Air | null = null;
  #offs: (() => void)[] = [];
  readonly #live: HTMLElement | null;
  #verdict: ((target: Target) => 'win' | 'draw' | 'loss' | null) | null = null;
  #premove: { from: Square; to: Square } | null = null;
  /** The piece chosen: its square is lit and the piece is in the hand. */
  #chosen: { square: Square; el: HTMLElement | undefined } | null = null;
  /** The shadow of each piece that is up, or on its way down. */
  readonly #casts = new Map<HTMLElement, HTMLElement>();
  readonly #draw: SVGSVGElement | null;
  #shapes: Shape[] = [];
  readonly #shapeNodes = new Map<Shape, SVGGElement>();
  #preview: { shape: Shape; node: SVGGElement } | null = null;
  /** The position the shapes were drawn on, and those of the other positions of this screen, when it keeps them. */
  #shapesOf = '';
  #memory: Map<string, Shape[]> | null = null;
  readonly #rights = new Set<RightClick>();

  /** True while moves are being taken back one after another (`back`): their hops are not cut by the next. */
  #rewinding = false;

  constructor(host: HTMLElement, options: BoardOptions = {}) {
    this.host = host;
    this.mini = options.mini ?? false;
    this.#orientation = options.orientation ?? 'white';

    host.classList.add('cb');
    host.classList.toggle('cb-mini', this.mini);
    host.setAttribute('role', 'group');
    if (options.label) host.setAttribute('aria-label', options.label);
    host.innerHTML =
      '<div class="cb-tilt"><div class="cb-squares"></div><div class="cb-under"></div>' +
      '<div class="cb-pieces"></div>' +
      (this.mini ? '' : `<svg class="cb-draw" viewBox="0 0 8 8" aria-hidden="true"></svg>`) +
      '<div class="cb-fx"></div><div class="cb-top"></div>' +
      '<div class="cb-over"></div></div>' +
      (this.mini ? '' : '<div class="cb-live" aria-live="polite"></div>');

    const q = (cls: string): HTMLElement => host.querySelector<HTMLElement>(`.${cls}`)!;
    const squares = q('cb-squares');
    squares.innerHTML = Array.from(
      { length: 64 },
      (_, i) => `<i class="cb-sq${isDarkCell({ col: i & 7, row: i >> 3 }) ? ' d' : ''}"><u></u></i>`,
    ).join('');
    const fxLayer = q('cb-fx');
    fxLayer.innerHTML = '<i></i>'.repeat(64);

    this.#piecesLayer = q('cb-pieces');
    this.#live = this.mini ? null : q('cb-live');
    this.#draw = host.querySelector<SVGSVGElement>('.cb-draw');
    this.#stage = {
      host,
      tilt: q('cb-tilt'),
      squares: Array.from(squares.children) as HTMLElement[],
      fx: Array.from(fxLayer.children) as HTMLElement[],
      underLayer: q('cb-under'),
      topLayer: q('cb-top'),
      overLayer: q('cb-over'),
      running: new Set(),
      epoch: 0,
      rate: 1,
    };
    this.#marks = this.#stage.squares.map((s) => s.firstElementChild as HTMLElement);

    this.#drawCoordinates();
    this.#render();
    host.dataset.side = this.#orientation;
    this.#shapesOf = this.#key();
  }

  /* ---------- state ---------- */

  /** The current position. Treat it as read-only. */
  get position(): Chess {
    return this.#pos;
  }

  get fen(): string {
    return makeFen(this.#pos.toSetup());
  }

  get orientation(): Color {
    return this.#orientation;
  }

  setOrientation(color: Color): void {
    if (color === this.#orientation) return;
    this.stop();
    this.#orientation = color;
    this.host.dataset.side = color;
    this.#drawCoordinates();
    this.#render();
    this.#restoreMarks();
    this.#paintPremove();
    this.#redrawShapes();
  }

  /** Shows a position at once, optionally with the move that led to it. */
  setPosition(fen: string = INITIAL_FEN, lastMove?: { from: Square; to: Square }, kind: MoveKind = 'good'): void {
    this.stop();
    this.#pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    this.#last = lastMove ? { from: lastMove.from, to: lastMove.to, kind } : null;
    this.#render();
    this.#restoreMarks();
    this.#positionChanged();
  }

  /* ---------- queries used by the input layer ---------- */

  targetsFrom(square: Square): Target[] {
    return targetsFrom(this.#pos, square);
  }

  pieceElement(square: Square): HTMLElement | undefined {
    return this.#at.get(square)?.el;
  }

  cellOf(square: Square): Cell {
    return cellOf(square, this.#orientation);
  }

  showTargets(targets: readonly Target[]): void {
    this.clearTargets();
    for (const t of targets) {
      const square = this.#square(t.square);
      square.classList.add('dot');
      if (t.capture) square.classList.add('cap');
      const verdict = this.#verdict?.(t);
      if (verdict) square.dataset.v = verdict;
    }
  }

  clearTargets(): void {
    for (const s of this.#stage.squares) {
      s.classList.remove('dot', 'cap');
      delete s.dataset.v;
    }
  }

  /**
   * What each square a piece can go to comes to, when somebody knows for
   * certain (the tablebase, in the endings): the square carries a sign and a
   * colour instead of the dot. Null: plain dots again. Never set in a game.
   */
  setVerdicts(verdict: ((target: Target) => 'win' | 'draw' | 'loss' | null) | null): void {
    this.#verdict = verdict;
  }

  /**
   * Marks the two squares of a premove, or clears them with null. The mark
   * is not an effect: it stays while moves are played around it.
   */
  setPremove(premove: { from: Square; to: Square } | null): void {
    this.#premove = premove;
    this.#paintPremove();
  }

  get premove(): { from: Square; to: Square } | null {
    return this.#premove;
  }

  /* ---------- the piece in the hand ---------- */

  /**
   * A piece is chosen: its square lights up and the piece rises, as a hand
   * would take it. Null lets it go: the square goes dark and the piece comes
   * down the way chosen in Aspetto, from where it was left (`from`) or from
   * above its square. `wish`: the move is a premove, and the square takes its
   * colour. `still`: no rising, the piece is simply up (it was already,
   * before the position changed under it).
   */
  choose(square: Square | null, options: { wish?: boolean; still?: boolean; from?: Release } = {}): void {
    const was = this.#chosen;
    if (was && square === was.square) {
      this.#square(square).classList.toggle('wish', options.wish === true);
      return;
    }
    this.#chosen = null;
    if (was) {
      this.#square(was.square).classList.remove('sel', 'wish');
      // Still up: nobody has played it. It comes down while the next one rises.
      if (was.el?.classList.contains('cb-held')) this.land(was.el, options.from ?? AT_REST);
    }
    if (square === null) return;
    const el = this.#at.get(square)?.el;
    this.#chosen = { square, el };
    const lit = this.#square(square).classList;
    lit.add('sel');
    lit.toggle('wish', options.wish === true);
    if (el && !this.mini) this.#lift(el, options.still !== true);
  }

  /** The square of the piece chosen, if there is one. */
  get chosen(): Square | null {
    return this.#chosen?.square ?? null;
  }

  /** The shadow of a piece that is up: whoever carries the piece carries it too. */
  castOf(el: HTMLElement): HTMLElement | undefined {
    return this.#casts.get(el);
  }

  #lift(el: HTMLElement, rising: boolean): void {
    // With no effects nothing rises: the lit square alone says which piece is chosen.
    if (motion.calm) return;
    const stage = this.#stage;
    const force = motion.force;
    // Whatever was moving it (a landing not yet over) ends here.
    fx.cancelOn(stage, el);
    el.classList.remove('cb-moving', ...PIVOTS);
    el.style.setProperty('--held', String(heldScale(force)));
    el.classList.add(...UP);
    const cast = this.#cast(el, force);
    if (!rising) return;
    const plan = lifting(drop.style, force);
    fx.run(stage, el, plan.frames, { duration: plan.duration, easing: plan.easing, composite: 'add' });
    // The shadow starts where the short one was, and moves away as the piece comes up.
    fx.run(stage, cast, [{ transform: cast.dataset.near! }, { transform: 'none' }], { duration: plan.duration, easing: 'ease-out', composite: 'add' });
    fx.run(stage, cast, [{ opacity: 1 }, { opacity: CAST_LIGHT }], { duration: plan.duration, easing: 'ease-out' });
  }

  /**
   * The shadow of a piece that is off its square: the same picture as the
   * short one, laid out wider and lower. It is drawn there once; what moves
   * it is a `transform`, like the piece.
   */
  #cast(el: HTMLElement, force: number): HTMLElement {
    const old = this.#casts.get(el);
    if (old) {
      fx.cancelOn(this.#stage, old);
      old.style.transform = '';
      return old;
    }
    const cast = document.createElement('b');
    const wide = heldScale(force) * (1 + CAST_GROWTH * force);
    const fall = CAST_FALL * force;
    cast.className = `cb-cast ${el.classList.item(1) ?? ''}`;
    cast.style.left = el.style.left;
    cast.style.top = el.style.top;
    cast.style.width = cast.style.height = `${12.5 * wide}%`;
    cast.style.marginLeft = `${-6.25 * (wide - 1)}%`;
    cast.style.marginTop = `${12.5 * (fall - BASE * (wide - 1))}%`;
    // What brings it back under the piece on its square, added to whatever carries it.
    cast.dataset.near = `translateY(${(-fall / wide) * 100}%) scale(${1 / wide})`;
    this.#stage.underLayer.append(cast);
    this.#casts.set(el, cast);
    return cast;
  }

  /** A piece is no longer in the hand, at once: no landing. */
  #settle(el: HTMLElement): void {
    el.classList.remove(...UP);
    el.style.removeProperty('--held');
    this.#casts.get(el)?.remove();
    this.#casts.delete(el);
  }

  /* ---------- what I draw: arrows and circles ---------- */

  /** The arrows and circles on the board now. They are mine only: nothing sends them anywhere. */
  get shapes(): readonly Shape[] {
    return this.#shapes;
  }

  /**
   * Draws a shape, or takes it away if the same one is there already: the
   * same gesture twice undoes itself. In the other colour it changes colour.
   * `shown`: it is on the board already as the shape being dragged, so it does not fade in again.
   */
  toggleShape(shape: Shape, shown = false): void {
    const same = this.#shapes.find((other) => sameShape(other, shape));
    if (same) this.#removeShape(same);
    if (same && same.alt === shape.alt) return;
    this.#shapes = [...this.#shapes, shape];
    this.#addShape(shape, !shown);
  }

  /** The arrow being dragged, before the button is let go; null takes it away. */
  previewShape(shape: Shape | null): void {
    const layer = this.#draw;
    if (!layer) return;
    if (!shape) {
      this.#preview?.node.remove();
      this.#preview = null;
      return;
    }
    if (this.#preview && sameShape(this.#preview.shape, shape) && this.#preview.shape.alt === shape.alt) return;
    const node = this.#shapeNode(shape);
    node.classList.add('cb-drawing');
    const fresh = this.#preview === null;
    this.#preview?.node.remove();
    layer.append(node);
    this.#preview = { shape, node };
    if (fresh && !motion.calm) this.animate(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
  }

  clearShapes(): void {
    for (const shape of this.#shapes) this.#removeShape(shape, false);
    this.#shapes = [];
  }

  /**
   * From now on what I draw stays with its position: going to another one
   * puts it away, coming back shows it again. Rivedi and the study of a line
   * ask for it; what they get back forgets everything, when the screen goes.
   */
  rememberShapes(): () => void {
    const memory = (this.#memory = new Map<string, Shape[]>());
    return () => {
      if (this.#memory !== memory) return;
      this.#memory = null;
      this.previewShape(null);
      this.clearShapes();
    };
  }

  /** The position, as far as shapes are concerned: pieces, turn, castling rights and en passant. */
  #key(): string {
    return makeFen(this.#pos.toSetup()).split(' ').slice(0, 4).join(' ');
  }

  /** A move was played or another position is shown: what was drawn belonged to the one before. */
  #positionChanged(): void {
    const key = this.#key();
    if (key === this.#shapesOf) return;
    if (this.#memory) {
      if (this.#shapes.length > 0) this.#memory.set(this.#shapesOf, this.#shapes);
      else this.#memory.delete(this.#shapesOf);
    }
    this.#shapesOf = key;
    this.previewShape(null);
    this.clearShapes();
    const kept = this.#memory?.get(key);
    if (!kept) return;
    this.#shapes = kept;
    // They come back with their position, at once: they are not being drawn now.
    for (const shape of kept) this.#addShape(shape, false);
  }

  #shapeNode(shape: Shape): SVGGElement {
    const g = document.createElementNS(SVG, 'g');
    const from = this.cellOf(shape.from);
    g.dataset.shape = shape.from === shape.to ? makeSquare(shape.from) : makeSquare(shape.from) + makeSquare(shape.to);
    if (shape.from === shape.to) {
      g.setAttribute('class', `cb-ring${shape.alt ? ' alt' : ''}`);
      const at = `cx="${from.col + 0.5}" cy="${from.row + 0.5}"`;
      g.innerHTML =
        `<circle class="hair" ${at} r="${RING_RADIUS + RING_WIDTH / 2 + HAIRLINE / 2}" stroke-width="${HAIRLINE}"/>` +
        `<circle class="hair" ${at} r="${RING_RADIUS - RING_WIDTH / 2 - HAIRLINE / 2}" stroke-width="${HAIRLINE}"/>` +
        `<circle class="ring" ${at} r="${RING_RADIUS}" stroke-width="${RING_WIDTH}"/>`;
      return g;
    }
    const to = this.cellOf(shape.to);
    const id = ++drawn;
    const fade = fadeOf(from, to);
    const vector = `gradientUnits="userSpaceOnUse" x1="${fade.x1}" y1="${fade.y1}" x2="${fade.x2}" y2="${fade.y2}"`;
    const stops = `<stop offset="0" stop-opacity="${FADE_FROM}"/><stop offset="1" stop-opacity="1"/>`;
    g.setAttribute('class', `cb-arrow${shape.alt ? ' alt' : ''}`);
    // One outline, filled once: body, corner and head are the same shape, so nothing shows through twice.
    g.innerHTML =
      `<linearGradient id="cb-fill-${id}" class="fill" ${vector}>${stops}</linearGradient>` +
      `<linearGradient id="cb-line-${id}" class="line" ${vector}>${stops}</linearGradient>` +
      `<path d="${arrowPath(from, to)}" fill="url(#cb-fill-${id})" stroke="url(#cb-line-${id})" stroke-width="${HAIRLINE}"/>`;
    return g;
  }

  #addShape(shape: Shape, fadeIn: boolean): void {
    const layer = this.#draw;
    if (!layer) return;
    const node = this.#shapeNode(shape);
    this.#shapeNodes.set(shape, node);
    layer.append(node);
    if (fadeIn && !motion.calm) this.animate(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
  }

  #removeShape(shape: Shape, forget = true): void {
    if (forget) this.#shapes = this.#shapes.filter((other) => other !== shape);
    const node = this.#shapeNodes.get(shape);
    this.#shapeNodes.delete(shape);
    if (!node) return;
    if (motion.calm) return node.remove();
    // Gone in 80 ms; an effect that interrupts it takes it away at once.
    const gone = (): void => node.remove();
    node.style.opacity = '0';
    this.animate(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 80, easing: 'ease-in' }).finished.then(gone, gone);
  }

  /** The board was turned: every shape is drawn again where its squares are now. */
  #redrawShapes(): void {
    this.previewShape(null);
    for (const node of this.#shapeNodes.values()) node.remove();
    this.#shapeNodes.clear();
    for (const shape of this.#shapes) this.#addShape(shape, false);
  }

  /* ---------- the right button ---------- */

  /** Whoever moves the pieces says what a right click takes back, so that drawing does not step on it. */
  onRightButton(handler: RightClick): () => void {
    this.#rights.add(handler);
    return () => this.#rights.delete(handler);
  }

  /** A click of the right button, without a drag. True if it took something back. */
  rightClick(): boolean {
    let taken = false;
    for (const handler of this.#rights) taken = handler() || taken;
    return taken;
  }

  #paintPremove(): void {
    for (const s of this.#stage.squares) s.classList.remove('pre');
    if (!this.#premove) return;
    this.#square(this.#premove.from).classList.add('pre');
    this.#square(this.#premove.to).classList.add('pre');
  }

  /* ---------- lifecycle of effects ---------- */

  /**
   * Cancels every running effect and leaves the board consistent with the
   * current position. Safe to call at any time: this is what makes every
   * animation interruptible.
   */
  stop(): number {
    // The epoch tells a running effect that its next step is no longer wanted.
    const epoch = ++this.#stage.epoch;
    this.#stage.rate = 1;
    this.#rewinding = false;
    for (const listener of this.#onStop) listener();
    // Cancelled from our own list: asking the document would force a layout.
    for (const animation of this.#stage.running) animation.cancel();
    this.#stage.running.clear();
    // Whatever was in the air is taken away, and a piece that waited above the others goes back among them.
    this.#air?.clear();
    this.#air = null;
    for (const off of this.#offs.splice(0)) off();
    for (const el of this.host.querySelectorAll('.cb-veil, .cb-ghost')) el.remove();
    this.#stage.overLayer.replaceChildren();
    this.#stage.underLayer.replaceChildren();
    // Pieces lifted above the veil go back to their layer.
    this.#piecesLayer.append(...this.#stage.topLayer.children);
    for (const el of this.#piecesLayer.querySelectorAll<HTMLElement>('.cb-moving, .cb-high, .cb-pivot, .cb-land-press, .cb-land-rock, .cb-land-bounce, .cb-true, .cb-bare, .cb-away')) {
      el.classList.remove('cb-moving', 'cb-high', 'cb-pivot', 'cb-away', ...PIVOTS, ...UP);
      el.style.removeProperty('--held');
    }
    // The shadows of the pieces that were up went with the layer under the pieces.
    this.#casts.clear();
    if (this.#chosen) this.#square(this.#chosen.square).classList.remove('sel', 'wish');
    this.#chosen = null;
    this.#tag?.remove();
    this.#tag = null;
    this.clearTargets();
    this.#clearMarks();
    return epoch;
  }

  /**
   * Calls `listener` whenever the board is stopped: a move is played or the
   * position is replaced. Whatever was chosen on the old position is void.
   * Returns a function that removes the listener.
   */
  onStop(listener: () => void): () => void {
    this.#onStop.add(listener);
    return () => this.#onStop.delete(listener);
  }

  /**
   * Animates an element of this board. Whoever adds motion to the board from
   * outside (the input layer) starts it here, so that stop() can cancel it.
   */
  animate(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation {
    return fx.run(this.#stage, el, keyframes, options);
  }

  /** Cancels whatever is still moving one element, before taking it over. */
  cancelAnimations(el: Element): void {
    fx.cancelOn(this.#stage, el);
  }

  /** True while an effect of this board is moving the element. */
  isAnimating(el: Element): boolean {
    return fx.isAnimating(this.#stage, el);
  }

  /**
   * A piece that was dragged is let go: from where it was left it glides to
   * the centre of its square and lands the way chosen in Aspetto. `shift` is
   * how far, in squares on screen, its square now is from the one it was
   * picked up from. Two animations added together, both cancelled by stop().
   */
  land(el: HTMLElement, release: Release, shift: { col: number; row: number } = { col: 0, row: 0 }): void {
    if (motion.calm || this.mini) return this.#settle(el);
    const stage = this.#stage;
    const plan = landing(drop.style, release.tilt, motion.force);
    const x = release.x - shift.col * release.cell;
    const y = release.y - shift.row * release.cell;
    // Its shadow comes down with it: the short one is back only when the two meet.
    const cast = this.#cast(el, motion.force);
    cast.style.left = el.style.left;
    cast.style.top = el.style.top;
    fx.cancelOn(stage, el);
    el.classList.remove('cb-true', 'cb-held', ...PIVOTS);
    el.style.removeProperty('--held');
    el.classList.add('cb-moving', 'cb-bare', plan.pivot);
    const done = (): void => el.classList.remove('cb-moving', plan.pivot);
    const from = `translate(${x}px,${y}px)`;
    fx.run(stage, el, [{ transform: from }, { transform: 'translate(0px,0px)' }], { duration: plan.glide, easing: GLIDE_EASING });
    fx.run(stage, el, plan.frames, { duration: plan.duration, easing: plan.easing, composite: 'add' }).finished.then(done, done);
    const close = Math.max(plan.glide, 120);
    const met = (): void => {
      if (this.#casts.get(el) !== cast) return;
      el.classList.remove('cb-bare');
      this.#casts.delete(el);
      cast.remove();
    };
    fx.run(stage, cast, [{ transform: from }, { transform: 'translate(0px,0px)' }], { duration: plan.glide, easing: GLIDE_EASING });
    fx.run(stage, cast, [{ transform: 'none' }, { transform: cast.dataset.near! }], { duration: close, easing: 'ease-in', composite: 'add', fill: 'forwards' });
    fx.run(stage, cast, [{ opacity: CAST_LIGHT }, { opacity: 1 }], { duration: close, easing: 'ease-in', fill: 'forwards' }).finished.then(met, () => {});
  }

  /** Says something to screen readers through the board's live region. */
  say(text: string): void {
    if (this.#live) this.#live.textContent = text;
  }

  destroy(): void {
    this.stop();
    this.host.replaceChildren();
    this.host.classList.remove('cb', 'cb-mini', 'cb-leant');
  }

  /* ---------- moves ---------- */

  /**
   * Takes a move back: the position before it is there at once, and the piece
   * hops home from where it stood (with the rook, after castling; a piece that
   * was taken is there again). `last` is the move that led to that position,
   * to mark it. A game that is rewound is this, move after move: one hop does
   * not cut the one before, so at speed several pieces are in the air.
   */
  back(fenBefore: string, move: NormalMove, last?: { from: Square; to: Square }, ms = 180): void {
    const before = Chess.fromSetup(parseFen(fenBefore).unwrap()).unwrap();
    const plan = planMove(before, move);
    const piece = before.board.get(move.from);
    const mover = this.#at.get(plan.dest);
    // Animations are off, or the board does not show the position this move led to: shown as it is.
    if (motion.calm || !piece || !mover) return this.setPosition(fenBefore, last, 'good');
    // Whatever else was going on ends here; the hops of the moves taken back before this one go on.
    if (!this.#rewinding) this.stop();
    this.#rewinding = true;
    const stage = this.#stage;
    const hop = (el: HTMLElement, from: Square, to: Square): void => {
      const a = this.cellOf(from);
      const b = this.cellOf(to);
      const dx = a.col - b.col;
      const dy = a.row - b.row;
      fx.cancelOn(stage, el);
      this.#place(el, to);
      el.classList.add('cb-moving');
      fx.run(
        stage,
        el,
        [{ transform: `translate(${dx * 100}%,${dy * 100}%)` }, { transform: `translate(${dx * 46}%,${dy * 46 - amp(18)}%) scale(${scaleBy(1.08)})`, offset: 0.55 }, { transform: 'none' }],
        { duration: ms, easing: 'cubic-bezier(.3,.6,.35,1)' },
      ).finished.then(
        () => el.classList.remove('cb-moving'),
        () => {},
      );
    };
    const rook = plan.rook ? this.#at.get(plan.rook.to) : undefined;
    this.#at.delete(plan.dest);
    if (plan.rook && rook) {
      this.#at.delete(plan.rook.to);
      this.#at.set(plan.rook.from, rook);
      hop(rook.el, plan.rook.to, plan.rook.from);
    }
    this.#at.set(move.from, mover);
    if (move.promotion) {
      mover.piece = piece;
      mover.el.className = pieceClass(piece);
    }
    hop(mover.el, plan.dest, move.from);
    const taken = plan.capture === undefined ? undefined : before.board.get(plan.capture);
    if (taken && plan.capture !== undefined) {
      const el = document.createElement('b');
      el.className = pieceClass(taken);
      this.#place(el, plan.capture);
      this.#at.set(plan.capture, { el, piece: taken });
      this.#piecesLayer.prepend(el);
      fx.run(stage, el, [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: ms });
    }
    this.#pos = before;
    this.#last = last ? { from: last.from, to: last.to, kind: 'good' } : null;
    this.#restoreMarks();
    this.#positionChanged();
  }

  /**
   * Leans the whole board back a little, or stands it up again: a class, and
   * a transition of its `transform`. It is the board as a thing in the room,
   * not the effect of a move: `stop()` leaves it as it is, and whoever leant
   * the board stands it up.
   */
  lean(on: boolean): void {
    this.host.style.setProperty('--lean', `${amp(12)}deg`);
    this.host.classList.toggle('cb-leant', on && !motion.calm);
  }

  /**
   * Turns the pieces over, one after another from left to right, `ms` in all:
   * each shows its new picture when it is edge on. `change` is what gives the
   * pieces their new pictures; until a piece has turned it keeps the one it
   * had (`keepPainted`, and the mark `cb-was`). Interrupted, or with the
   * animations off, every piece simply has the new picture.
   */
  turn(change: () => void, ms = 500): void {
    const nodes = [...this.#at].map(([square, node]) => ({ el: node.el, ...this.cellOf(square) }));
    if (motion.calm || this.mini || nodes.length === 0) return change();
    this.stop();
    const stage = this.#stage;
    const epoch = stage.epoch;
    const forget = keepPainted();
    for (const node of nodes) node.el.classList.add('cb-was');
    change();
    const settle = (): void => {
      for (const node of nodes) node.el.classList.remove('cb-was');
      forget();
    };
    this.#offs.push(settle);
    // One piece takes a little more than half of the whole; the files follow one another, a rank a touch after the one below.
    const each = ms * 0.56;
    let left = nodes.length;
    for (const node of nodes) {
      const delay = ((node.col * 8 + (7 - node.row)) / 63) * (ms - each);
      const away = fx.run(stage, node.el, [{ transform: 'none' }, { transform: 'scaleX(0.04)' }], { duration: each / 2, delay, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' });
      void away.finished.then(
        () => {
          if (stage.epoch !== epoch) return;
          node.el.classList.remove('cb-was');
          const back = fx.run(stage, node.el, [{ transform: 'scaleX(0.04)' }, { transform: 'none' }], { duration: each / 2, easing: 'cubic-bezier(0.1, 0.5, 0.5, 1)' });
          away.cancel();
          stage.running.delete(away);
          void back.finished.then(
            () => {
              if (--left === 0 && stage.epoch === epoch) {
                this.#offs.splice(this.#offs.indexOf(settle), 1);
                settle();
              }
            },
            () => {},
          );
        },
        () => {},
      );
    }
  }

  /**
   * Plays a legal move with the effect of its kind. Resolves when the effect
   * has finished or has been interrupted; the position is updated at once,
   * before anything moves on screen.
   */
  async play(move: NormalMove, kind: MoveKind = 'good', options: PlayOptions = {}): Promise<void> {
    const piece = this.#pos.board.get(move.from);
    if (!piece || !this.#pos.isLegal(move)) throw new Error(`Illegal move: ${makeUci(move)}`);

    this.impact = 0;
    // Chosen with a click and still in the hand: its journey starts from up there.
    const up = this.#chosen?.square === move.from && this.#at.get(move.from)?.el.classList.contains('cb-held') === true;
    const me = this.stop();
    const alive = (): boolean => me === this.#stage.epoch;
    const plan = planMove(this.#pos, move);
    const san = makeSan(this.#pos, move);
    const mover = this.#at.get(move.from)!;
    const victim = plan.capture === undefined ? undefined : this.#at.get(plan.capture);
    const rook = plan.rook ? this.#at.get(plan.rook.from) : undefined;
    const from = this.cellOf(move.from);
    const to = this.cellOf(plan.dest);

    // 1. The position and the piece map change now, synchronously.
    if (plan.capture !== undefined) this.#at.delete(plan.capture);
    this.#at.delete(move.from);
    if (plan.rook && rook) {
      this.#at.delete(plan.rook.from);
      this.#at.set(plan.rook.to, rook);
    }
    this.#at.set(plan.dest, mover);
    if (move.promotion) {
      mover.piece = { role: move.promotion, color: piece.color, promoted: true };
      mover.el.className = pieceClass(mover.piece);
    }
    this.#pos.play(move);
    this.#positionChanged();
    this.#last = { from: move.from, to: plan.dest, kind };
    this.#announce(piece.color, san, kind);

    if (motion.calm) {
      victim?.el.remove();
      this.#place(mover.el, plan.dest);
      if (plan.rook && rook) this.#place(rook.el, plan.rook.to);
      this.#restoreMarks();
      if (kind === 'mate' && !this.mini) {
        // Said once here too: the badge is there for as long as it would have been, then goes.
        const tag = (this.#tag = fx.label(this.#stage, this.cellOf(plan.dest), kind, false));
        void fx.wait(MATE_SAYS).then(() => {
          if (this.#tag !== tag) return;
          tag.remove();
          this.#tag = null;
        });
      }
      playSound(victim ? 'cap' : 'tap');
      return;
    }

    // 2. Everything below is presentation and may be cut short at any await.
    // The moves that leave the board: never on a small one.
    // A small board flies only when it is asked to: it has no effects of its own.
    const cut: Cut | null = options.flight ?? (this.mini ? null : kind === 'brilliant' || kind === 'mate' ? 'full' : kind === 'great' ? 'short' : null);
    if (cut) this.impact = impactTime(piece.role, cutAt(cut, motion.force), kind === 'mate');
    victim?.el.classList.add('cb-ghost');
    this.#place(mover.el, plan.dest);
    // A piece in the air has not reached its square yet, and its colour is not known: both come when it lands.
    if (cut) this.#paint(move.from, LEFT, '.62');
    else this.#markMove(move.from, plan.dest, kind);

    const dx = to.col - from.col;
    const dy = to.row - from.row;
    // A release that is no longer fresh: the move comes later, and the piece is back on its square.
    const release = options.release?.fresh ? options.release : undefined;
    const dropped = options.dropped === true && (options.release === undefined || release !== undefined);
    // A move with an effect of its own keeps it: the two do not add up.
    const lands = dropped && release !== undefined && kind === 'good';
    const rate =
      options.brief && !cut
        ? briefRate({ distance: Math.hypot(dx, dy), capture: !!victim, promotion: !!move.promotion, castle: !!plan.rook, dropped, landing: lands ? landingTime(drop.style) : 0 })
        : 1;
    this.#stage.rate = rate;
    const origin = dropped ? 'none' : `translate(${-dx * 100}%,${-dy * 100}%)`;
    const held = heldScale(motion.force);
    const start = up && !dropped ? `translate(${-dx * 100}%,${-dy * 100 - BASE * 100 * (held - 1) + 50 * (held - 1)}%) scale(${held})` : origin;
    const el = mover.el;
    const land = (): void => playSound(victim ? 'cap' : 'tap');

    if (plan.rook && rook) {
      const a = this.cellOf(plan.rook.from);
      const b = this.cellOf(plan.rook.to);
      const shift = b.col - a.col;
      this.#place(rook.el, plan.rook.to);
      // King and rook leave together; the rook passes above the king.
      const rookEl = rook.el;
      rookEl.classList.add('cb-moving', 'cb-high');
      const settled = (): void => rookEl.classList.remove('cb-moving', 'cb-high');
      fx.run(this.#stage, rookEl, 
          [
            { transform: `translate(${-shift * 100}%,0)` },
            { transform: `translate(${-shift * 50}%,${-amp(34)}%) scale(${scaleBy(1.1)})`, offset: 0.5 },
            { transform: 'none' },
          ],
          { duration: 380, easing: 'ease-in-out' },
        )
        .finished.then(settled, () => {});
    }

    if (cut) {
      // A piece that was carried to its square leaves from there. A pawn that promotes flies as a pawn.
      const path = { from: dropped ? to : from, to, origin: from, dest: plan.dest, victim: plan.capture === undefined ? undefined : this.cellOf(plan.capture) };
      if (kind === 'mate') await this.#mated(cut, piece, mover, victim, path, alive);
      else await this.#fly(cut, kind, piece, mover, victim, path, alive, options.tint);
      return;
    }

    // A promoting pawn travels as a pawn: a temporary copy slides in place of
    // the piece, which is already the new one and stays hidden until the swap.
    let pawn: HTMLElement | undefined;
    let hidden: Animation | undefined;
    if (move.promotion) {
      pawn = document.createElement('b');
      pawn.className = `cb-pc ${piece.color[0]}p cb-ghost cb-moving`;
      this.#place(pawn, plan.dest);
      this.#piecesLayer.append(pawn);
      hidden = fx.run(this.#stage, el, [{ opacity: 0 }, { opacity: 0 }], { duration: 2000 });
    }

    if (!dropped) {
      const slide = slideTime(Math.hypot(dx, dy));
      const slider = pawn ?? el;
      slider.classList.add('cb-moving');
      // On its way it leaves the board a little, and its shadow comes away from it.
      const lift = this.mini ? 'plain' : (options.lift ?? 'shadow');
      const rise = lift === 'shadow' ? amp(9) : 0;
      if (lift === 'shadow') this.#hop(slider, dx, dy, slide, up);
      fx.run(this.#stage, slider, 
        [
          { transform: start },
          { transform: `translate(${-dx * 48}%,${-dy * 48 - rise}%) scale(${lift === 'none' ? 1 : scaleBy(1.09)})`, offset: 0.5 },
          { transform: 'none' },
        ],
        { duration: slide, easing: SLIDE },
      );
      await fx.wait((slide * 0.78) / rate);
      if (!alive()) return;
      if (victim) fx.flyOut(this.#stage, victim.el, dx, dy);
      await fx.wait((slide * 0.22) / rate);
      if (!alive()) return;
      el.classList.remove('cb-moving');
    } else {
      if (victim) fx.flyOut(this.#stage, victim.el, dx, dy);
      if (lands) this.land(el, release, { col: dx, row: dy });
    }
    land();
    if (pawn) {
      hidden?.cancel();
      fx.promote(this.#stage, pawn, el);
    }

    switch (kind) {
      case 'best':
        fx.wave(this.#stage, to, this.#hoppers(), { color: kindColor(kind), max: 1, gap: 60, hop: 0, tile: 0.92, peak: 0.6 });
        this.#label(to, kind);
        this.#markCheck(true);
        await fx.wait(500);
        break;
      case 'inacc':
        fx.run(this.#stage, el, 
          [0, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${amp(x)}%)` })),
          { duration: 420 },
        );
        this.#label(to, kind);
        playSound('bad');
        this.#markCheck(true);
        await fx.wait(600);
        break;
      case 'mistake':
        this.#sink(el, to);
        this.#label(to, kind);
        playSound('bad');
        this.#markCheck(true);
        await fx.wait(950);
        break;
      case 'blunder':
        await this.#blunder(from, to, alive);
        break;
      default:
        this.#markCheck(true);
        await fx.wait((move.promotion ? 400 : 120) / rate);
    }
  }

  /**
   * A wrong answer: the piece tries the move, shakes its head and goes back.
   * The position does not change.
   */
  wrong(move: { from: Square; to: Square }): void {
    const el = this.#at.get(move.from)?.el;
    if (!el) return;
    // The piece tried is no longer in the hand: it does the shaking itself.
    this.#settle(el);
    playSound('bad');
    if (motion.calm) return;
    const a = this.cellOf(move.from);
    const b = this.cellOf(move.to);
    const x = (b.col - a.col) * 100;
    const y = (b.row - a.row) * 100;
    fx.flash(this.#stage, b, WRONG, 0.85, 600);
    el.classList.add('cb-moving');
    const done = (): void => el.classList.remove('cb-moving');
    fx.run(this.#stage, el, 
      [
        { transform: 'none' },
        { transform: `translate(${x}%,${y}%)`, offset: 0.35 },
        { transform: `translate(${x + amp(6)}%,${y}%)`, offset: 0.45 },
        { transform: `translate(${x - amp(6)}%,${y}%)`, offset: 0.55 },
        { transform: 'none' },
      ],
      { duration: 620, easing: 'ease-in-out' },
    ).finished.then(done, done);
  }

  /** A hint: the square pulses three times. */
  nudge(square: Square): void {
    const cell = this.cellOf(square);
    if (motion.calm) {
      const el = this.#stage.fx[cellIndex(cell)]!;
      el.style.background = HINT;
      fx.run(this.#stage, el, [{ opacity: 0.9 }, { opacity: 0.9 }], { duration: 2400 });
      return;
    }
    fx.flash(this.#stage, cell, HINT, 0.9, 800, 3);
  }

  /* ---------- effects that need the piece map ---------- */

  /** Where the board is in the window: read once, before a piece takes off. */
  #frame(): Frame {
    const rect = this.host.getBoundingClientRect();
    return { left: rect.left, top: rect.top, size: rect.width, width: window.innerWidth, height: window.innerHeight };
  }

  /** The pieces on the board, but these. */
  #standing(...except: (HTMLElement | undefined)[]): Standing[] {
    const list: Standing[] = [];
    for (const [square, node] of this.#at) {
      if (!except.includes(node.el)) list.push({ code: codeOf(node.piece), cell: this.cellOf(square) });
    }
    return list;
  }

  /** A colour as a canvas wants it: the value of a token, not its name. */
  #ink(color: string): string {
    const name = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
    return name ? getComputedStyle(this.host).getPropertyValue(name).trim() || '#f6efb0' : color;
  }

  /** The shadow of a piece that slides: it comes away as the piece leaves the board a little, and meets it again. */
  #hop(slider: HTMLElement, dx: number, dy: number, duration: number, up: boolean): void {
    const cast = document.createElement('b');
    cast.className = `cb-cast cb-hop ${slider.classList.item(1) ?? ''}`;
    cast.style.left = slider.style.left;
    cast.style.top = slider.style.top;
    this.#stage.underLayer.append(cast);
    slider.classList.add('cb-bare');
    const met = (): void => {
      cast.remove();
      slider.classList.remove('cb-bare');
    };
    const away = `translate(${-dx * 48 + amp(2.5)}%,${-dy * 48 + amp(8)}%) scale(${scaleBy(1.06)})`;
    fx.run(
      this.#stage,
      cast,
      [
        // A piece that was in the hand is up already.
        up ? { transform: `translate(${-dx * 100 + amp(2.5)}%,${-dy * 100 + amp(8)}%) scale(${scaleBy(1.06)})`, opacity: CAST_LIGHT } : { transform: `translate(${-dx * 100}%,${-dy * 100}%)`, opacity: 1 },
        { transform: away, opacity: CAST_LIGHT, offset: 0.5 },
        { transform: 'none', opacity: 1 },
      ],
      { duration, easing: SLIDE },
    ).finished.then(met, met);
  }

  /** The pieces around a blow start, the nearest first. `except` stays still. */
  #jolt(origin: Cell, weight: number, ...except: HTMLElement[]): void {
    for (const [square, node] of this.#at) {
      if (except.includes(node.el)) continue;
      const cell = this.cellOf(square);
      const { delay, height } = jolt(Math.hypot(cell.col - origin.col, cell.row - origin.row), weight * motion.force);
      if (height < 0.012) continue;
      fx.run(
        this.#stage,
        node.el,
        [
          { transform: 'none', easing: 'ease-out' },
          { transform: `translateY(${-height * 100}%)`, offset: 0.34, easing: 'ease-in' },
          { transform: `scale(${1 + height * 0.5},${1 - height * 0.6})`, offset: 0.74 },
          { transform: 'none' },
        ],
        { duration: 360, delay },
      );
    }
  }

  /** What the square a piece lands on shows: its colour, a flash, a ring that widens, and the pieces around that start. */
  #hit(cell: Cell, dest: Square, kind: MoveKind, weight: number, tint: MoveKind | undefined, ...still: HTMLElement[]): void {
    const stage = this.#stage;
    const color = kindColor(tint ?? kind);
    if (this.#last) this.#markMove(this.#last.from, dest, kind);
    // White over a piece would wash it out: the mate has its ring and its line.
    if (kind !== 'mate') fx.flash(stage, cell, color, amp(0.9), 520);
    ring(stage, cell, color, weight * motion.force);
    this.#jolt(cell, weight, ...still);
  }

  /** A piece that has landed takes the blow itself. */
  #squash(el: HTMLElement, weight: number): void {
    const by = Math.min(1.6, weight) * motion.force;
    fx.run(
      this.#stage,
      el,
      [
        { transform: `scale(${1 + 0.07 * by},${1 - 0.08 * by})` },
        { transform: `scale(${1 - 0.015 * by},${1 + 0.03 * by})`, offset: 0.45 },
        { transform: 'none' },
      ],
      { duration: 320, easing: 'ease-out' },
    );
  }

  /**
   * The piece leaves the board, comes towards whoever watches, turns on
   * itself and falls on its square, while the board leans and the view
   * follows it (`flight.ts`, `air.ts`). The position has changed already:
   * nothing here is waited for by whoever plays.
   */
  async #fly(
    cut: Cut,
    kind: MoveKind,
    flyer: Piece,
    mover: PieceNode,
    victim: PieceNode | undefined,
    path: { from: Cell; to: Cell; origin: Cell; dest: Square; victim: Cell | undefined },
    alive: () => boolean,
    tint?: MoveKind,
  ): Promise<void> {
    const stage = this.#stage;
    const frame = this.#frame();
    const f = flight({ role: flyer.role, from: path.from, to: path.to, cut: cutAt(cut, motion.force), frame });
    const dx = path.to.col - path.from.col;
    const dy = path.to.row - path.from.row;
    const others = this.#standing(mover.el);
    const hit = victim && path.victim ? { code: codeOf(victim.piece), cell: path.victim } : undefined;
    const bodies: Body[] = [];
    // The piece that is taken first: it leaves from under the one that arrives.
    if (hit) bodies.push({ code: hit.code, poses: flung(f.times, f.impact, f.view, hit.cell, dx, dy, Math.min(1.3, 0.6 + f.weight * 0.5)), plain: true });
    bodies.push({ code: codeOf(flyer), poses: f.pose, casts: f.cast });
    const air = takeOff(stage, this.#piecesLayer, {
      ms: f.ms,
      times: f.times,
      view: f.view,
      bodies,
      haze: [{ amount: f.blur, standing: hit ? [...others, hit] : others, lit: [{ cell: path.origin, color: this.#ink(LEFT), alpha: 0.62 }] }],
    });
    this.#air = air;
    mover.el.classList.add('cb-away');
    playSound('rise');
    await fx.wait(f.impact);
    if (!alive()) return;

    victim?.el.remove();
    playSound('slam');
    if (victim) playSound('cap');
    this.#hit(path.to, path.dest, kind, f.weight, tint, mover.el);
    if (kind === 'blunder') fx.crack(stage, path.to);
    await fx.wait(30);
    if (!alive()) return;
    // Flat again: the piece itself is back, above whatever is still in the air.
    air.bodies.at(-1)?.remove();
    mover.el.classList.remove('cb-away');
    if (hit) air.landed.append(mover.el);
    this.#squash(mover.el, f.weight);
    await fx.wait(60);
    if (!alive()) return;
    if (kind === 'brilliant' || kind === 'great') playSound(kind === 'brilliant' ? 'shine' : 'good');
    else if (kind === 'inacc' || kind === 'mistake' || kind === 'blunder') playSound('bad');
    // The label comes when the board is almost still.
    await fx.wait(SETTLE * 0.6);
    if (!alive()) return;
    if (hasLabel(kind)) this.#label(path.to, kind);
    this.#markCheck(true);
    await fx.wait(f.ms - f.impact - 90 - SETTLE * 0.6 + 34);
    if (!alive()) return;
    air.clear();
    this.#air = null;
    await fx.wait(hasLabel(kind) ? 420 : 0);
  }

  /** A king that has fallen stays down until the position changes. */
  #lay(king: HTMLElement, degrees: number): void {
    const down = { transform: `rotate(${degrees}deg)` };
    fx.run(this.#stage, king, [down, down], { duration: 1, fill: 'forwards' });
  }

  /**
   * Checkmate. The piece that gives it flies and lands; a light runs from
   * whoever gives check to the king; the king rises, turns once and falls
   * flat. A click or a key takes it to the end at once: whatever is beside
   * the board can be used from the first instant.
   */
  async #mated(
    cut: Cut,
    flyer: Piece,
    mover: PieceNode,
    victim: PieceNode | undefined,
    path: { from: Cell; to: Cell; origin: Cell; dest: Square; victim: Cell | undefined },
    alive: () => boolean,
  ): Promise<void> {
    const stage = this.#stage;
    const kingSquare = this.#pos.board.kingOf(this.#pos.turn);
    const king = kingSquare === undefined ? undefined : this.#at.get(kingSquare);
    if (kingSquare === undefined || !king) return this.#fly(cut, 'mate', flyer, mover, victim, path, alive);
    const kingCell = this.cellOf(kingSquare);
    // The light starts from whoever gives check: the piece that moved, the one it uncovered, or both.
    const checkers = [...this.#pos.ctx().checkers].map((square) => this.cellOf(square));
    const frame = this.#frame();
    const m = mate({ role: flyer.role, from: path.from, to: path.to, king: kingCell, cut: cutAt(cut, motion.force), frame });
    const dx = path.to.col - path.from.col;
    const dy = path.to.row - path.from.row;
    const others = this.#standing(mover.el, king.el);
    const hit = victim && path.victim ? { code: codeOf(victim.piece), cell: path.victim } : undefined;
    const kingStands = { code: codeOf(king.piece), cell: kingCell };
    const moverStands = { code: codeOf(mover.piece), cell: path.to };
    const bodies: Body[] = [];
    if (hit) bodies.push({ code: hit.code, poses: flung(m.times, m.impact, m.view, hit.cell, dx, dy, 1), plain: true });
    bodies.push({ code: codeOf(flyer), poses: m.pose, casts: m.cast });
    bodies.push({ code: kingStands.code, poses: m.king, casts: m.kingCast });
    const colour = this.#ink(LEFT);
    const air = takeOff(stage, this.#piecesLayer, {
      ms: m.ms,
      times: m.times,
      view: m.view,
      bodies,
      haze: [
        { amount: m.blur, standing: [...others, kingStands, ...(hit ? [hit] : [])], lit: [{ cell: path.origin, color: colour, alpha: 0.62 }] },
        { amount: m.blurAgain, standing: [...others, moverStands], lit: [path.origin, path.to].map((cell) => ({ cell, color: colour, alpha: 0.62 })) },
      ],
    });
    this.#air = air;
    mover.el.classList.add('cb-away');
    playSound('rise');

    const lies = m.lies;
    const end = (event: Event): void => {
      if (event instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      if (!alive()) return;
      // Straight to how it ends: the king down, the squares coloured.
      this.stop();
      this.#restoreMarks();
      this.#lay(king.el, lies);
    };
    window.addEventListener('pointerdown', end, true);
    window.addEventListener('keydown', end, true);
    this.#offs.push(() => {
      window.removeEventListener('pointerdown', end, true);
      window.removeEventListener('keydown', end, true);
    });

    await fx.wait(m.impact);
    if (!alive()) return;
    victim?.el.remove();
    playSound('slam');
    this.#hit(path.to, path.dest, 'mate', m.weight, undefined, mover.el, king.el);
    for (const checker of checkers) fx.line(stage, checker, kingCell, kindColor('mate'), 560);
    this.#markCheck(true);
    await fx.wait(30);
    if (!alive()) return;
    air.bodies.at(-2)?.remove();
    mover.el.classList.remove('cb-away');
    if (hit) air.landed.append(mover.el);
    this.#squash(mover.el, m.weight);
    await fx.wait(m.rises - m.impact - 30);
    if (!alive()) return;
    king.el.classList.add('cb-away');
    playSound('rise');
    await fx.wait(m.falls - m.rises);
    if (!alive()) return;
    king.el.classList.remove('cb-away');
    this.#lay(king.el, lies);
    playSound('slam');
    playSound('mate');
    fx.flash(stage, kingCell, '#fff', amp(0.8), 520);
    ring(stage, kingCell, '#fff', motion.force);
    this.#jolt(kingCell, 1.2, king.el);
    await fx.wait(160);
    if (!alive()) return;
    this.#label(path.to, 'mate');
    await fx.wait(m.ms - m.falls - 160 + 34);
    if (!alive()) return;
    air.clear();
    this.#air = null;
    for (const off of this.#offs.splice(0)) off();
    // The name stays a moment, and goes with its badge.
    await fx.wait(700);
  }

  /** The squares around the move give way under it. */
  #sink(el: HTMLElement, to: Cell): void {
    const dist = ringDistances(to);
    const depth = motion.force;
    const low = (d: number): number => 1 - (d ? 0.16 - 0.05 * d : 0.2) * depth;
    this.#stage.squares.forEach((sq, i) => {
      const d = dist[i]!;
      if (d > 2) return;
      fx.run(this.#stage, sq, 
        [
          { transform: 'none' },
          { transform: `scale(${low(d)})`, offset: 0.3 },
          { transform: `scale(${low(d)})`, offset: 0.6 },
          { transform: 'none' },
        ],
        { duration: 760, delay: d * 45, easing: 'ease-out' },
      );
    });
    fx.run(this.#stage, el, 
      [
        { transform: 'none' },
        { transform: `scale(${1 - 0.16 * depth})`, offset: 0.3 },
        { transform: `scale(${1 - 0.16 * depth})`, offset: 0.6 },
        { transform: 'none' },
      ],
      { duration: 760 },
    );
  }

  /** The opposite of brilliant: colour drains away and the board cracks. */
  async #blunder(from: Cell, to: Cell, alive: () => boolean): Promise<void> {
    const stage = this.#stage;
    playSound('slam');
    playSound('bad');
    fx.shake(stage, 1.1);
    fx.crack(stage, to);
    const curtain = fx.veil(stage, [from, to], 0.6);
    fx.veilRings(stage, curtain, to, 38, 170);
    this.#label(to, 'blunder');
    await fx.wait(1050);
    if (!alive()) return;
    fx.unveil(stage, curtain, to, 42, true);
    this.#markCheck(true);
    await fx.wait(600);
  }

  /* ---------- drawing ---------- */

  #square(square: Square): HTMLElement {
    return this.#stage.squares[cellIndex(this.cellOf(square))]!;
  }

  #mark(square: Square): HTMLElement {
    return this.#marks[cellIndex(this.cellOf(square))]!;
  }

  #place(el: HTMLElement, square: Square): void {
    const cell = this.cellOf(square);
    el.style.left = `${cell.col * 12.5}%`;
    el.style.top = `${cell.row * 12.5}%`;
  }

  /** Rebuilds every piece from the position. */
  #render(): void {
    this.#at.clear();
    const nodes: HTMLElement[] = [];
    for (const [square, piece] of this.#pos.board) {
      const el = document.createElement('b');
      el.className = pieceClass(piece);
      this.#place(el, square);
      this.#at.set(square, { el, piece });
      nodes.push(el);
    }
    this.#piecesLayer.replaceChildren(...nodes);
  }

  #drawCoordinates(): void {
    if (this.mini) return;
    const white = this.#orientation === 'white';
    this.#stage.squares.forEach((sq, i) => {
      for (const old of sq.querySelectorAll('span')) old.remove();
      const col = i & 7;
      const row = i >> 3;
      if (col === 0) sq.insertAdjacentHTML('beforeend', `<span class="r">${white ? 8 - row : row + 1}</span>`);
      if (row === 7) sq.insertAdjacentHTML('beforeend', `<span class="f">${'abcdefgh'[white ? col : 7 - col]}</span>`);
    });
  }

  /** Last move, check and label, without animation. */
  #restoreMarks(): void {
    this.#clearMarks();
    this.#tag?.remove();
    this.#tag = null;
    if (this.#last) {
      this.#markMove(this.#last.from, this.#last.to, this.#last.kind);
      // A checkmate says its name once, when it is given: its badge does not come back with the position.
      if (hasLabel(this.#last.kind) && this.#last.kind !== 'mate' && !this.mini) {
        this.#tag = fx.label(this.#stage, this.cellOf(this.#last.to), this.#last.kind, false);
      }
    }
    this.#markCheck(false);
  }

  #clearMarks(): void {
    for (const m of this.#marks) {
      m.style.opacity = '0';
      m.parentElement?.classList.remove('mk', 'mk-w');
    }
  }

  /**
   * Colours a square. Its coordinate turns black, which reads on every mark
   * colour; only the red of a blunder on a dark square needs white.
   */
  #paint(square: Square, background: string, opacity: string, whiteInk = false): HTMLElement {
    const m = this.#mark(square);
    m.style.background = background;
    m.style.opacity = opacity;
    const cls = m.parentElement?.classList;
    cls?.remove('mk', 'mk-w');
    cls?.add(whiteInk && cls.contains('d') ? 'mk-w' : 'mk');
    return m;
  }

  #markMove(from: Square, to: Square, kind: MoveKind): void {
    const strong = hasLabel(kind) && kind !== 'mate';
    for (const square of [from, to]) {
      this.#paint(square, kindColor(kind), strong ? '.92' : '.62', kind === 'blunder');
    }
  }

  #markCheck(animated: boolean): void {
    if (!this.#pos.isCheck()) return;
    const king = this.#pos.board.kingOf(this.#pos.turn);
    if (king === undefined) return;
    const m = this.#paint(king, CHECK, '.95');
    if (animated) {
      fx.run(this.#stage, m, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 0.95 }], { duration: 520 });
    }
  }

  #label(cell: Cell, kind: MoveKind): void {
    this.#tag?.remove();
    this.#tag = this.mini ? null : fx.label(this.#stage, cell, kind, true);
  }

  /** Pieces by grid index, for waves. `except` stays still. */
  #hoppers(except?: HTMLElement): (index: number) => HTMLElement | undefined {
    const byIndex = new Map<number, HTMLElement>();
    for (const [square, node] of this.#at) {
      if (node.el !== except) byIndex.set(cellIndex(this.cellOf(square)), node.el);
    }
    return (index) => byIndex.get(index);
  }

  #announce(color: Color, san: string, kind: MoveKind): void {
    if (!this.#live) return;
    this.#live.textContent = `${COLOR_NAME[color]}: ${speakSan(san)}${hasLabel(kind) ? `. ${KINDS[kind].label}` : ''}`;
  }
}
