/**
 * The board. Plain DOM, driven imperatively: Svelte never re-renders it, so
 * effects keep full control of every element they animate.
 *
 * Layers, bottom to top: squares, piece shadow, pieces, colour overlays, veil,
 * lifted pieces, lines and cracks, label.
 */
import './board.css';

import { Chess } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import type { Color, NormalMove, Piece, Square } from 'chessops/types';
import { makeUci, roleToChar } from 'chessops/util';

import * as fx from './effects';
import { cellIndex, cellOf, isDarkCell, ringDistances, type Cell } from './geometry';
import { hasLabel, KINDS, kindColor, type MoveKind } from './kinds';
import { planMove, targetsFrom, type Target } from './legal';
import { motion } from './motion';
import { speakSan } from './notation';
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
}

interface PieceNode {
  readonly el: HTMLElement;
  piece: Piece;
}

const CHECK = 'radial-gradient(closest-side,#ff3b45,#ff3b45 45%,#e0434a88)';
const WRONG = '#cf4046';
const HINT = '#d9c27a';
const COLOR_NAME: Readonly<Record<Color, string>> = { white: 'Bianco', black: 'Nero' };

const pieceClass = (p: Piece): string => `cb-pc ${p.color[0]}${roleToChar(p.role)}`;

export class Board {
  readonly host: HTMLElement;
  readonly mini: boolean;

  #pos: Chess = Chess.default();
  #orientation: Color;
  #at = new Map<Square, PieceNode>();
  /** Bumped by stop(): a running effect checks it before each step. */
  #run = 0;
  #last: { from: Square; to: Square; kind: MoveKind } | null = null;
  #tag: HTMLElement | null = null;
  #onStop = new Set<() => void>();

  readonly #stage: fx.Stage;
  readonly #marks: HTMLElement[];
  readonly #piecesLayer: HTMLElement;
  readonly #shadow: HTMLElement;
  readonly #live: HTMLElement | null;

  constructor(host: HTMLElement, options: BoardOptions = {}) {
    this.host = host;
    this.mini = options.mini ?? false;
    this.#orientation = options.orientation ?? 'white';

    host.classList.add('cb');
    host.classList.toggle('cb-mini', this.mini);
    host.setAttribute('role', 'group');
    if (options.label) host.setAttribute('aria-label', options.label);
    host.innerHTML =
      '<div class="cb-tilt"><div class="cb-squares"></div><div class="cb-shadow"></div>' +
      '<div class="cb-pieces"></div><div class="cb-fx"></div><div class="cb-top"></div>' +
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
    this.#shadow = q('cb-shadow');
    this.#live = this.mini ? null : q('cb-live');
    this.#stage = {
      host,
      tilt: q('cb-tilt'),
      squares: Array.from(squares.children) as HTMLElement[],
      fx: Array.from(fxLayer.children) as HTMLElement[],
      topLayer: q('cb-top'),
      overLayer: q('cb-over'),
    };
    this.#marks = this.#stage.squares.map((s) => s.firstElementChild as HTMLElement);

    this.#drawCoordinates();
    this.#render();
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
    this.#drawCoordinates();
    this.#render();
    this.#restoreMarks();
  }

  /** Shows a position at once, optionally with the move that led to it. */
  setPosition(fen: string = INITIAL_FEN, lastMove?: { from: Square; to: Square }, kind: MoveKind = 'good'): void {
    this.stop();
    this.#pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    this.#last = lastMove ? { from: lastMove.from, to: lastMove.to, kind } : null;
    this.#render();
    this.#restoreMarks();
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
      const cls = this.#square(t.square).classList;
      cls.add('dot');
      if (t.capture) cls.add('cap');
    }
  }

  clearTargets(): void {
    for (const s of this.#stage.squares) s.classList.remove('dot', 'cap');
  }

  /* ---------- lifecycle of effects ---------- */

  /**
   * Cancels every running effect and leaves the board consistent with the
   * current position. Safe to call at any time: this is what makes every
   * animation interruptible.
   */
  stop(): number {
    this.#run++;
    for (const listener of this.#onStop) listener();
    for (const a of this.host.getAnimations({ subtree: true })) a.cancel();
    for (const el of this.host.querySelectorAll('.cb-veil, .cb-ghost')) el.remove();
    this.#stage.overLayer.replaceChildren();
    // Pieces lifted above the veil go back to their layer.
    this.#piecesLayer.append(...this.#stage.topLayer.children);
    for (const el of this.#piecesLayer.querySelectorAll('.cb-moving, .cb-pivot')) {
      el.classList.remove('cb-moving', 'cb-pivot');
    }
    this.#tag?.remove();
    this.#tag = null;
    this.clearTargets();
    for (const m of this.#marks) m.style.opacity = '0';
    return this.#run;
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

  destroy(): void {
    this.stop();
    this.host.replaceChildren();
    this.host.classList.remove('cb', 'cb-mini');
  }

  /* ---------- moves ---------- */

  /**
   * Plays a legal move with the effect of its kind. Resolves when the effect
   * has finished or has been interrupted; the position is updated at once,
   * before anything moves on screen.
   */
  async play(move: NormalMove, kind: MoveKind = 'good', options: PlayOptions = {}): Promise<void> {
    const piece = this.#pos.board.get(move.from);
    if (!piece || !this.#pos.isLegal(move)) throw new Error(`Illegal move: ${makeUci(move)}`);

    const me = this.stop();
    const alive = (): boolean => me === this.#run;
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
    this.#last = { from: move.from, to: plan.dest, kind };
    this.#announce(piece.color, san, kind);

    if (motion.calm) {
      victim?.el.remove();
      this.#place(mover.el, plan.dest);
      if (plan.rook && rook) this.#place(rook.el, plan.rook.to);
      this.#restoreMarks();
      playSound(victim ? 'cap' : 'tap');
      return;
    }

    // 2. Everything below is presentation and may be cut short at any await.
    victim?.el.classList.add('cb-ghost');
    this.#place(mover.el, plan.dest);
    this.#markMove(move.from, plan.dest, kind);

    const dx = to.col - from.col;
    const dy = to.row - from.row;
    const origin = options.dropped ? 'none' : `translate(${-dx * 100}%,${-dy * 100}%)`;
    const el = mover.el;
    const land = (): void => playSound(victim ? 'cap' : 'tap');

    if (plan.rook && rook) {
      const a = this.cellOf(plan.rook.from);
      const b = this.cellOf(plan.rook.to);
      const shift = b.col - a.col;
      this.#place(rook.el, plan.rook.to);
      rook.el.animate(
        [
          { transform: `translate(${-shift * 100}%,0)` },
          { transform: `translate(${-shift * 50}%,-34%) scale(1.1)`, offset: 0.5 },
          { transform: 'none' },
        ],
        { duration: 380, delay: 90, fill: 'backwards', easing: 'ease-in-out' },
      );
    }

    if (kind === 'brilliant') {
      await this.#brilliant(el, victim?.el, from, to, origin, alive);
      return;
    }

    if (!options.dropped) {
      const slide = 170 + Math.hypot(dx, dy) * 22;
      el.classList.add('cb-moving');
      if (kind === 'great' || kind === 'mate') fx.line(this.#stage, from, to, kindColor(kind), slide + 430);
      el.animate(
        [
          { transform: origin },
          { transform: `translate(${-dx * 48}%,${-dy * 48}%) scale(1.09)`, offset: 0.5 },
          { transform: 'none' },
        ],
        { duration: slide, easing: 'cubic-bezier(.35,.05,.2,1)' },
      );
      await fx.wait(slide * 0.78);
      if (!alive()) return;
      if (victim) fx.flyOut(victim.el, dx, dy);
      await fx.wait(slide * 0.22);
      if (!alive()) return;
      el.classList.remove('cb-moving');
    } else if (victim) {
      fx.flyOut(victim.el, dx, dy);
    }
    land();

    switch (kind) {
      case 'great':
        fx.wave(this.#stage, to, this.#hoppers(), { color: kindColor(kind), max: 3, gap: 70, hop: 0.07, tile: 0.9, peak: 0.8 });
        fx.tilt(this.#stage, to, 1.6);
        this.#label(to, kind);
        playSound('good');
        this.#markCheck(true);
        await fx.wait(900);
        break;
      case 'best':
        fx.wave(this.#stage, to, this.#hoppers(), { color: kindColor(kind), max: 1, gap: 60, hop: 0, tile: 0.92, peak: 0.6 });
        this.#label(to, kind);
        this.#markCheck(true);
        await fx.wait(500);
        break;
      case 'inacc':
        el.animate(
          [0, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${x}%)` })),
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
      case 'mate':
        await this.#mate(el, to, alive);
        break;
      default:
        this.#markCheck(true);
        await fx.wait(120);
    }
  }

  /**
   * A wrong answer: the piece tries the move, shakes its head and goes back.
   * The position does not change.
   */
  wrong(move: { from: Square; to: Square }): void {
    const el = this.#at.get(move.from)?.el;
    if (!el) return;
    playSound('bad');
    if (motion.calm) return;
    const a = this.cellOf(move.from);
    const b = this.cellOf(move.to);
    const x = (b.col - a.col) * 100;
    const y = (b.row - a.row) * 100;
    fx.flash(this.#stage, b, WRONG, 0.85, 600);
    el.classList.add('cb-moving');
    const done = (): void => el.classList.remove('cb-moving');
    el.animate(
      [
        { transform: 'none' },
        { transform: `translate(${x}%,${y}%)`, offset: 0.35 },
        { transform: `translate(${x + 6}%,${y}%)`, offset: 0.45 },
        { transform: `translate(${x - 6}%,${y}%)`, offset: 0.55 },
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
      el.animate([{ opacity: 0.9 }, { opacity: 0.9 }], { duration: 2400 });
      return;
    }
    fx.flash(this.#stage, cell, HINT, 0.9, 800, 3);
  }

  /* ---------- effects that need the piece map ---------- */

  /** The board goes dark, the piece rises above its square, hangs, and lands. */
  async #brilliant(
    el: HTMLElement,
    victim: HTMLElement | undefined,
    from: Cell,
    to: Cell,
    origin: string,
    alive: () => boolean,
  ): Promise<void> {
    const stage = this.#stage;
    const dx = to.col - from.col;
    const dy = to.row - from.row;
    const curtain = fx.veil(stage, [from, to], 0.74, 150);
    stage.topLayer.append(el);
    playSound('rise');
    // On the top rank the piece rises less, so it never leaves the board by much.
    const up = to.row === 0 ? 46 : 92;
    this.#shadow.style.left = el.style.left;
    this.#shadow.style.top = el.style.top;
    this.#shadow.animate(
      [
        { transform: `${origin === 'none' ? '' : origin} scale(.8)`, opacity: 0.3 },
        { transform: 'translateY(18%) scale(1.35)', opacity: 0.75, offset: 0.5 },
        { transform: 'translateY(18%) scale(1.4)', opacity: 0.75, offset: 0.86 },
        { transform: 'scale(.8)', opacity: 0 },
      ],
      { duration: 900, easing: 'ease-out' },
    );
    el.animate(
      [
        { transform: origin, easing: 'cubic-bezier(.3,0,.1,1)' },
        { transform: `translateY(${-up}%) scale(1.42)`, offset: 0.5, easing: 'ease-in-out' },
        { transform: `translateY(${-up - 7}%) scale(1.46)`, offset: 0.87, easing: 'cubic-bezier(.7,0,1,.6)' },
        { transform: 'none' },
      ],
      { duration: 900 },
    );
    await fx.wait(900);
    if (!alive()) return;

    playSound('slam');
    if (victim) fx.flyOut(victim, dx, dy, 1.7);
    fx.tilt(stage, to, 3.6);
    el.animate(
      [{ transform: 'scale(1.07,.92)' }, { transform: 'scale(.985,1.03)', offset: 0.45 }, { transform: 'none' }],
      { duration: 320, easing: 'ease-out' },
    );
    fx.unveil(curtain, to);
    fx.wave(stage, to, this.#hoppers(), { color: kindColor('brilliant'), hop: 0.14, tile: 0.84 });
    await fx.wait(90);
    if (!alive()) return;
    playSound('shine');
    await fx.wait(20);
    if (!alive()) return;
    this.#label(to, 'brilliant');
    await fx.wait(420);
    if (!alive()) return;
    this.#piecesLayer.append(el);
    this.#markCheck(true);
    await fx.wait(1700);
  }

  /** The squares around the move give way under it. */
  #sink(el: HTMLElement, to: Cell): void {
    const dist = ringDistances(to);
    const depth = 0.4 + 0.6 * motion.force;
    const low = (d: number): number => 1 - (d ? 0.16 - 0.05 * d : 0.2) * depth;
    this.#stage.squares.forEach((sq, i) => {
      const d = dist[i]!;
      if (d > 2) return;
      sq.animate(
        [
          { transform: 'none' },
          { transform: `scale(${low(d)})`, offset: 0.3 },
          { transform: `scale(${low(d)})`, offset: 0.6 },
          { transform: 'none' },
        ],
        { duration: 760, delay: d * 45, easing: 'ease-out' },
      );
    });
    el.animate(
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
    fx.veilRings(curtain, to, 38, 170);
    this.#label(to, 'blunder');
    await fx.wait(1050);
    if (!alive()) return;
    fx.unveil(curtain, to, 42, true);
    this.#markCheck(true);
    await fx.wait(600);
  }

  /** The mated king falls over, then the winning side celebrates. */
  async #mate(el: HTMLElement, to: Cell, alive: () => boolean): Promise<void> {
    const stage = this.#stage;
    const loser = this.#pos.turn;
    const kingSquare = this.#pos.board.kingOf(loser);
    const king = kingSquare === undefined ? undefined : this.#at.get(kingSquare)?.el;
    if (kingSquare === undefined || !king) return;
    const kingCell = this.cellOf(kingSquare);

    this.#markCheck(true);
    await fx.wait(260);
    if (!alive()) return;
    const curtain = fx.veil(stage, [kingCell, to], 0.8, 260);
    stage.topLayer.append(king, el);
    await fx.wait(420);
    if (!alive()) return;

    king.classList.add('cb-pivot');
    const side = kingCell.col > 4 ? -1 : 1;
    king.animate(
      [
        { transform: 'none' },
        { transform: `rotate(${-7 * side}deg)`, offset: 0.28, easing: 'cubic-bezier(.6,0,1,.7)' },
        { transform: `rotate(${92 * side}deg)`, offset: 0.68 },
        { transform: `rotate(${80 * side}deg)`, offset: 0.82 },
        { transform: `rotate(${90 * side}deg)` },
      ],
      { duration: 760, fill: 'forwards' },
    );
    await fx.wait(520);
    if (!alive()) return;

    playSound('slam');
    fx.tilt(stage, kingCell, 3);
    fx.unveil(curtain, kingCell, 70);
    fx.wave(stage, kingCell, this.#hoppers(king), { color: '#fff', gap: 74, hop: 0.16, tile: 0.84, peak: 0.8 });
    playSound('mate');
    await fx.wait(160);
    if (!alive()) return;
    this.#label(to, 'mate');
    await fx.wait(900);
    if (!alive()) return;
    this.#piecesLayer.append(el);

    for (let round = 0; round < 2 && alive(); round++) {
      let i = 0;
      for (const node of this.#at.values()) {
        if (node.piece.color === loser) continue;
        node.el.animate(
          [{ transform: 'none' }, { transform: 'translateY(-10%)', offset: 0.45 }, { transform: 'none' }],
          { duration: 380, delay: i++ * 45, easing: 'ease-in-out' },
        );
      }
      await fx.wait(760);
    }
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
    for (const m of this.#marks) m.style.opacity = '0';
    this.#tag?.remove();
    this.#tag = null;
    if (this.#last) {
      this.#markMove(this.#last.from, this.#last.to, this.#last.kind);
      if (hasLabel(this.#last.kind) && !this.mini) {
        this.#tag = fx.label(this.#stage, this.cellOf(this.#last.to), this.#last.kind, false);
      }
    }
    this.#markCheck(false);
  }

  #markMove(from: Square, to: Square, kind: MoveKind): void {
    const strong = hasLabel(kind) && kind !== 'mate';
    for (const square of [from, to]) {
      const m = this.#mark(square);
      m.style.background = kindColor(kind);
      m.style.opacity = strong ? '.92' : '.62';
    }
  }

  #markCheck(animated: boolean): void {
    if (!this.#pos.isCheck()) return;
    const king = this.#pos.board.kingOf(this.#pos.turn);
    if (king === undefined) return;
    const m = this.#mark(king);
    m.style.background = CHECK;
    m.style.opacity = '.95';
    if (animated) {
      m.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 0.95 }], { duration: 520 });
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
