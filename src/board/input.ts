/**
 * Moving pieces: click a piece then a square, or drag it there.
 *
 * The input layer only reports what the player wants. Whoever owns the board
 * decides what happens next (play it at once, send it to a server, refuse it).
 */
import type { Color, NormalMove, Role, Square } from 'chessops/types';

import type { Board } from './Board';
import { cellFromPoint, squareAt } from './geometry';
import type { Target } from './legal';
import { motion } from './motion';

export interface InputOptions {
  /** Which side the player may move right now. Null: the board is locked. */
  movable: () => Color | 'both' | null;
  /** A legal move was chosen. `dropped`: the piece is already on its square. */
  onMove: (move: NormalMove, meta: { dropped: boolean }) => void;
}

const DRAG_THRESHOLD = 4;
const PROMOTION_ROLES: readonly { role: Role; char: string; name: string }[] = [
  { role: 'queen', char: 'q', name: 'Donna' },
  { role: 'rook', char: 'r', name: 'Torre' },
  { role: 'bishop', char: 'b', name: 'Alfiere' },
  { role: 'knight', char: 'n', name: 'Cavallo' },
];

/** Enables input on a board. Returns a function that removes it. */
export function attachInput(board: Board, options: InputOptions): () => void {
  const host = board.host;
  let selected: Square | null = null;
  let targets = new Map<Square, Target>();
  let picker: HTMLElement | null = null;
  let endDrag: (() => void) | null = null;

  const squareUnder = (e: PointerEvent): Square | null => {
    const cell = cellFromPoint(e.clientX, e.clientY, host.getBoundingClientRect());
    return cell ? squareAt(cell, board.orientation) : null;
  };

  const mayMove = (square: Square): boolean => {
    const side = options.movable();
    const piece = board.position.board.get(square);
    return !!piece && piece.color === board.position.turn && (side === 'both' || side === piece.color);
  };

  const select = (square: Square | null): void => {
    selected = square;
    const list = square === null ? [] : board.targetsFrom(square);
    targets = new Map(list.map((t) => [t.square, t]));
    board.showTargets(list);
  };

  const commit = (target: Target, dropped: boolean): void => {
    select(null);
    if (target.promotion) openPicker(target);
    else options.onMove(target.move, { dropped });
  };

  /* ---------- promotion ---------- */

  const closePicker = (): void => {
    picker?.remove();
    picker = null;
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
    if (!motion.calm) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
    buttons[0]?.focus({ preventScroll: true });
  };

  /* ---------- pointer ---------- */

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !e.isPrimary) return;
    endDrag?.();
    const square = squareUnder(e);
    if (square === null) return;

    // A piece is selected and this is one of its squares: move there.
    const target = selected !== null && square !== selected ? targets.get(square) : undefined;
    if (target) {
      e.preventDefault();
      commit(target, false);
      return;
    }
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
    let dragging = false;

    const onMove = (m: PointerEvent): void => {
      const x = m.clientX - x0;
      const y = m.clientY - y0;
      if (!dragging) {
        if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
        dragging = true;
        for (const a of el.getAnimations()) a.cancel();
        el.classList.add('cb-drag');
      }
      // Written straight to the element: the piece follows the pointer in the
      // same frame the event arrives in, at whatever rate the monitor runs.
      el.style.transform = `translate(${x}px,${y}px) scale(1.1)`;
    };

    const release = (): void => {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onCancel);
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
      endDrag = null;
    };

    const settle = (back: boolean): void => {
      const held = el.style.transform;
      el.style.transform = '';
      el.classList.remove('cb-drag');
      if (back && held && !motion.calm) {
        el.classList.add('cb-moving');
        const done = (): void => el.classList.remove('cb-moving');
        el.animate([{ transform: held }, { transform: 'none' }], {
          duration: 140,
          easing: 'cubic-bezier(.2,.8,.2,1)',
        }).finished.then(done, done);
      }
    };

    const onUp = (u: PointerEvent): void => {
      release();
      if (!dragging) {
        // A second click on the selected piece puts it down.
        if (wasSelected) select(null);
        return;
      }
      const over = squareUnder(u);
      const drop = over !== null && over !== square ? targets.get(over) : undefined;
      // A promotion waits for the picker: the pawn goes back meanwhile.
      settle(!drop || drop.promotion);
      if (drop) commit(drop, !drop.promotion);
    };

    const onCancel = (): void => {
      release();
      if (dragging) settle(true);
    };

    endDrag = onCancel;
    host.setPointerCapture(e.pointerId);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerup', onUp);
    host.addEventListener('pointercancel', onCancel);
  };

  // The position changed under the player's hand: drop the selection, the
  // drag and the picker, which all refer to the old position.
  const forget = board.onStop(() => {
    endDrag?.();
    closePicker();
    selected = null;
    targets = new Map();
  });

  host.addEventListener('pointerdown', onPointerDown);
  host.classList.add('cb-live-input');

  return () => {
    forget();
    endDrag?.();
    closePicker();
    select(null);
    host.removeEventListener('pointerdown', onPointerDown);
    host.classList.remove('cb-live-input');
  };
}
