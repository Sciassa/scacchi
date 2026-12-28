/**
 * Moving pieces: click a piece then a square, drag it there, or use the
 * keyboard (arrows move a cursor, Enter picks up and puts down, Esc lets go).
 *
 * The input layer only reports what the player wants. Whoever owns the board
 * decides what happens next (play it at once, send it to a server, refuse it).
 */
import type { Color, NormalMove, Role, Square } from 'chessops/types';

import type { Board } from './Board';
import { drop, HELD_SCALE, push, sway, type Lean, type Release } from './drop';
import { cellFromPoint, squareAt, type Cell } from './geometry';
import type { Target } from './legal';
import { amp, motion } from './motion';
import { speakSquare } from './notation';
import { premoveSquares } from './premove';

export interface InputOptions {
  /** Which side the player may move right now. Null: the board is locked. */
  movable: () => Color | 'both' | null;
  /**
   * A legal move was chosen. `dropped`: the piece was dragged to its square,
   * and `release` says where it was let go. Give both to `Board.play`.
   */
  onMove: (move: NormalMove, meta: { dropped: boolean; release?: Release }) => void;
  /** The side that may choose a move while the other one thinks. Absent: no premoves. */
  premovable?: () => Color | null;
  /**
   * A premove was chosen (`to` is the square clicked), or the one there was
   * is taken back: null. Called with null also when there may be none.
   */
  onPremove?: (premove: { from: Square; to: Square } | null) => void;
}

const DRAG_THRESHOLD = 4;
const ARROWS: Readonly<Record<string, Cell>> = {
  ArrowLeft: { col: -1, row: 0 },
  ArrowRight: { col: 1, row: 0 },
  ArrowUp: { col: 0, row: -1 },
  ArrowDown: { col: 0, row: 1 },
};
const PROMOTION_ROLES: readonly { role: Role; char: string; name: string }[] = [
  { role: 'queen', char: 'q', name: 'Donna' },
  { role: 'rook', char: 'r', name: 'Torre' },
  { role: 'bishop', char: 'b', name: 'Alfiere' },
  { role: 'knight', char: 'n', name: 'Cavallo' },
];

/** Enables input on a board. Returns a function that removes it. */
/**
 * The screens that hold each board, the last to arrive last, and the role it had before the
 * first of them. For a moment there can be two: the one that leaves is still fading while the
 * one that arrives has taken the board. Only the last one hears the hand: a move made in that
 * moment belongs to the screen being looked at, never to the one going away.
 */
const holders = new WeakMap<HTMLElement, { count: number; order: symbol[]; role: string | null }>();

/**
 * How the focus last moved: with Tab, or with the pointer. The arrows move a
 * cursor over the squares only on a board that was reached with Tab (it then
 * carries `data-keys`); on a board that was clicked they stay what they are
 * everywhere else: one move back, one move on.
 */
let byTab = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => e.key === 'Tab' && (byTab = true), true);
  window.addEventListener('pointerdown', () => (byTab = false), true);
}

export function attachInput(board: Board, options: InputOptions): () => void {
  const host = board.host;
  let selected: Square | null = null;
  let targets = new Map<Square, Target>();
  let picker: HTMLElement | null = null;
  let endDrag: (() => void) | null = null;
  const me = Symbol('holder');
  /** Is this the screen the hand speaks to? The last one that took the board. */
  const heard = (): boolean => holders.get(host)?.order.at(-1) === me;

  const squareUnder = (e: PointerEvent, rect: DOMRect): Square | null => {
    const cell = cellFromPoint(e.clientX, e.clientY, rect);
    return cell ? squareAt(cell, board.orientation) : null;
  };

  /** True while the piece in hand is waiting for the opponent: its move is only a wish. */
  let wishing = false;

  /** What can be done with the piece on a square: move it, premove it, or nothing. */
  const modeOf = (square: Square): 'move' | 'premove' | null => {
    const piece = board.position.board.get(square);
    if (!piece) return null;
    const side = options.movable();
    if (piece.color === board.position.turn) return side === 'both' || side === piece.color ? 'move' : null;
    return options.premovable?.() === piece.color ? 'premove' : null;
  };
  const mayMove = (square: Square): boolean => modeOf(square) !== null;

  const select = (square: Square | null): void => {
    selected = square;
    wishing = square !== null && modeOf(square) === 'premove';
    // For a premove every square the piece could ever reach is offered, whatever
    // the position: nothing about the game is given away.
    const list: Target[] =
      square === null
        ? []
        : wishing
          ? premoveSquares(board.position.board, square).map((to) => ({ square: to, move: { from: square, to }, capture: false, promotion: false }))
          : board.targetsFrom(square);
    targets = new Map(list.map((t) => [t.square, t]));
    board.showTargets(list);
  };

  const commit = (target: Target, release: Release | null): void => {
    const wish = wishing;
    select(null);
    if (wish) options.onPremove?.({ from: target.move.from, to: target.square });
    else if (target.promotion) openPicker(target);
    else options.onMove(target.move, release ? { dropped: true, release } : { dropped: false });
  };

  /* ---------- promotion ---------- */

  const closePicker = (): void => {
    if (!picker) return;
    const hadFocus = picker.contains(document.activeElement);
    picker.remove();
    picker = null;
    if (hadFocus) host.focus({ preventScroll: true });
  };

  const openPicker = (target: Target): void => {
    closePicker();
    const color = board.position.turn;
    const cell = board.cellOf(target.square);
    const down = cell.row === 0;
    const el = document.createElement('div');
    el.className = 'cb-promo';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Promozione: scegli il pezzo');
    el.innerHTML = PROMOTION_ROLES.map(
      ({ char, name }, i) =>
        `<button type="button" class="cb-promo-btn" aria-label="${name}" data-i="${i}" ` +
        `style="left:${cell.col * 12.5}%;top:${(down ? i : 7 - i) * 12.5}%">` +
        `<b class="cb-pc ${color[0]}${char}"></b></button>`,
    ).join('');
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      closePicker();
      const choice = button ? PROMOTION_ROLES[Number(button.dataset.i)] : undefined;
      if (choice) options.onMove({ ...target.move, promotion: choice.role }, { dropped: false });
    });
    el.addEventListener('keydown', (e) => {
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === 'ArrowDown' ? (down ? 1 : -1) : e.key === 'ArrowUp' ? (down ? -1 : 1) : 0;
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePicker();
      } else if (step !== 0) {
        e.preventDefault();
        buttons[(at + step + buttons.length) % buttons.length]?.focus();
      }
    });
    host.append(el);
    picker = el;
    if (!motion.calm) board.animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
    buttons[0]?.focus({ preventScroll: true });
  };

  /* ---------- pointer ---------- */

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !e.isPrimary || !heard()) return;
    endDrag?.();
    // The only layout read of the whole gesture: the drop reuses it.
    const rect = host.getBoundingClientRect();
    const square = squareUnder(e, rect);
    if (square === null) return;

    // A piece is selected and this is one of its squares: move there.
    const target = selected !== null && square !== selected ? targets.get(square) : undefined;
    if (target) {
      e.preventDefault();
      commit(target, null);
      return;
    }
    // Any other choice takes back the premove there was.
    options.onPremove?.(null);
    if (!mayMove(square)) {
      select(null);
      return;
    }

    e.preventDefault();
    const wasSelected = selected === square;
    select(square);
    const el = board.pieceElement(square);
    if (!el) return;

    const x0 = e.clientX;
    const y0 = e.clientY;
    const cell = rect.width / 8;
    let x = 0;
    let y = 0;
    let frame = 0;
    let dragging = false;
    // With «Oscillazione» the piece leans with the speed of the hand.
    const leans = drop.style === 'oscillazione' && !motion.calm;
    const lean: Lean = { speed: 0, angle: 0 };
    let seenX = x0;
    let painted = 0;
    const held = (): string => `translate(${x}px,${y}px) scale(${HELD_SCALE})${leans ? ` rotate(${lean.angle.toFixed(2)}deg)` : ''}`;

    // Pointer events only record where the pointer is. One frame callback
    // writes the transform, once per frame, at whatever rate the monitor runs.
    // A leaning piece is drawn again until it is upright; then nothing runs.
    const paint = (now: number): void => {
      frame = 0;
      const swaying = leans && sway(lean, painted ? now - painted : 0, amp(1));
      painted = now;
      el.style.transform = held();
      if (swaying) frame = requestAnimationFrame(paint);
    };

    const onMove = (m: PointerEvent): void => {
      // The right button, pressed while the piece is in the hand, lets it go. (A second
      // button of the same mouse arrives as a movement, not as a press.)
      if (m.button === 2) {
        onCancel();
        select(null);
        return;
      }
      x = m.clientX - x0;
      y = m.clientY - y0;
      if (!dragging) {
        if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
        dragging = true;
        board.cancelAnimations(el);
        el.classList.add('cb-drag');
        if (leans) el.classList.add('cb-lean');
      }
      if (leans) push(lean, (m.clientX - seenX) / cell);
      seenX = m.clientX;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const release = (): void => {
      cancelAnimationFrame(frame);
      frame = 0;
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onCancel);
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
      endDrag = null;
    };

    /** The piece leaves the hand: where it was, for whoever makes it land. */
    const letGo = (): Release => {
      el.style.transform = '';
      el.classList.remove('cb-drag', 'cb-lean');
      return { x, y, tilt: lean.angle, cell, fresh: true };
    };

    const onUp = (u: PointerEvent): void => {
      release();
      if (!dragging) {
        // A second click on the selected piece puts it down.
        if (wasSelected) select(null);
        return;
      }
      const over = squareUnder(u, rect);
      const target = over !== null && over !== square ? targets.get(over) : undefined;
      const left = letGo();
      // The move leaves now, before anything lands: neither the server nor the clock waits.
      if (target) commit(target, target.promotion || wishing ? null : left);
      left.fresh = false;
      // Not played: no square to go to, a promotion or a premove still to come, a move that
      // was refused or is being thought about. The piece goes back to its square, and lands there.
      if (board.pieceElement(square) === el && !board.isAnimating(el)) board.land(el, left);
    };

    const onCancel = (): void => {
      release();
      if (dragging) board.land(el, { ...letGo(), fresh: false });
    };

    endDrag = onCancel;
    host.setPointerCapture(e.pointerId);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerup', onUp);
    host.addEventListener('pointercancel', onCancel);
  };

  /*
   * The right button, clicked without a drag, takes back what there is to
   * take back: the premove, the piece chosen. Everything else it does is
   * drawing (`draw.ts`), which asks here first and never touches a premove
   * by dragging.
   */
  const forgetRight = board.onRightButton(() => {
    if (!heard()) return false;
    const had = selected !== null || board.premove !== null;
    select(null);
    options.onPremove?.(null);
    return had;
  });

  /* ---------- keyboard ---------- */

  // The cursor lives in screen space, so the arrows always go where they point.
  let cursor: Cell = { col: 4, row: 6 };
  const ring = document.createElement('div');
  ring.className = 'cb-cursor';
  const showCursor = (): void => {
    ring.style.transform = `translate(${cursor.col * 100}%,${cursor.row * 100}%)`;
  };

  const describe = (square: Square): string => {
    const target = selected !== null && square !== selected ? targets.get(square) : undefined;
    const text = speakSquare(square, board.position.board.get(square));
    if (!target) return text;
    return `${text}. ${wishing ? 'Qui puoi prenotare la mossa' : target.capture ? 'Qui puoi prendere' : 'Qui puoi muovere'}`;
  };

  const onFocus = (): void => void host.toggleAttribute('data-keys', byTab);
  const onBlur = (): void => host.removeAttribute('data-keys');
  // A click on a board that had the keyboard: the hand has taken over.
  const onAnyPointer = (): void => host.removeAttribute('data-keys');

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.target !== host || e.ctrlKey || e.metaKey || e.altKey || !heard() || !host.hasAttribute('data-keys')) return;
    const step = ARROWS[e.key];
    if (step) {
      e.preventDefault();
      cursor = {
        col: Math.min(7, Math.max(0, cursor.col + step.col)),
        row: Math.min(7, Math.max(0, cursor.row + step.row)),
      };
      showCursor();
      board.say(describe(squareAt(cursor, board.orientation)));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const square = squareAt(cursor, board.orientation);
      const target = selected !== null && square !== selected ? targets.get(square) : undefined;
      if (target) {
        commit(target, null);
      } else if (square !== selected && mayMove(square)) {
        select(square);
        const count = targets.size;
        const moves = count === 0 ? 'nessuna mossa' : count === 1 ? 'una mossa' : `${count} mosse`;
        const hand = wishing ? 'in mano per la prossima mossa' : `in mano, ${moves}`;
        board.say(`${speakSquare(square, board.position.board.get(square))}: ${hand}`);
      } else {
        const had = selected !== null;
        select(null);
        if (had) board.say('Pezzo lasciato');
      }
      return;
    }
    if (e.key === 'Escape' && selected !== null) {
      e.preventDefault();
      e.stopPropagation();
      select(null);
      board.say('Pezzo lasciato');
    }
  };

  // The position changed under the player's hand: drop the selection, the
  // drag and the picker, which all refer to the old position.
  let attached = true;
  const forget = board.onStop(() => {
    const held = selected;
    const color = held === null ? undefined : board.position.board.get(held)?.color;
    endDrag?.();
    closePicker();
    selected = null;
    wishing = false;
    targets = new Map();
    // In a game the opponent may move while a piece is chosen. If the piece
    // is still there once the board has changed, it stays chosen, with the
    // squares it can go to now.
    if (held === null || !options.premovable) return;
    queueMicrotask(() => {
      if (!attached || !heard() || selected !== null) return;
      if (board.position.board.get(held)?.color === color && mayMove(held)) select(held);
    });
  });

  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('focus', onFocus);
  host.addEventListener('blur', onBlur);
  host.addEventListener('pointerdown', onAnyPointer, true);
  if (document.activeElement === host) onFocus();
  const hold = holders.get(host) ?? { count: 0, order: [], role: host.getAttribute('role') };
  hold.count += 1;
  hold.order.push(me);
  holders.set(host, hold);
  host.classList.add('cb-live-input');
  // Arrow keys belong to the board while it has focus, also for screen readers.
  host.setAttribute('role', 'application');
  host.tabIndex = 0;
  host.append(ring);
  showCursor();

  return () => {
    attached = false;
    forget();
    endDrag?.();
    closePicker();
    // A piece chosen in the screen that has arrived is not this one's to let go.
    if (heard()) select(null);
    hold.order.splice(hold.order.indexOf(me), 1);
    host.removeEventListener('pointerdown', onPointerDown);
    host.removeEventListener('keydown', onKeyDown);
    forgetRight();
    host.removeEventListener('focus', onFocus);
    host.removeEventListener('blur', onBlur);
    host.removeEventListener('pointerdown', onAnyPointer, true);
    ring.remove();
    // The screen that leaves lets go after the one that arrives has taken the
    // board: what makes the board playable goes only with its last holder.
    hold.count -= 1;
    if (hold.count > 0) return;
    holders.delete(host);
    host.classList.remove('cb-live-input');
    host.removeAttribute('data-keys');
    if (hold.role) host.setAttribute('role', hold.role);
    host.removeAttribute('tabindex');
  };
}
