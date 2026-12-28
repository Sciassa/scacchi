/**
 * Drawing on the board with the right button: drag for an arrow, click for a
 * circle, the same gesture again to take it away, Maiusc for the second
 * colour. What is drawn is mine only: it goes nowhere, and nothing here ever
 * draws by itself.
 *
 * The layout is read once, when the button goes down. While the hand moves
 * only the square under it is worked out, from that one measure, and the
 * arrow is redrawn when the square changes, in the next frame.
 */
import type { Square } from 'chessops/types';

import type { Board } from './Board';
import { cellFromPoint, squareAt } from './geometry';

export function attachDrawing(board: Board): () => void {
  const host = board.host;
  let end: (() => void) | null = null;
  /** A right press was seen: the context menu that follows belongs to it. */
  let pressed = false;

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button === 0) {
      pressed = false;
      // A left click wipes what was drawn on this position.
      if (e.isPrimary) board.clearShapes();
      return;
    }
    if (e.button !== 2) return;
    pressed = true;
    e.preventDefault();
    end?.();

    const rect = host.getBoundingClientRect();
    const under = (p: PointerEvent): Square | null => {
      const cell = cellFromPoint(p.clientX, p.clientY, rect);
      return cell ? squareAt(cell, board.orientation) : null;
    };
    const from = under(e);
    if (from === null) return;
    const alt = e.shiftKey;
    let over: Square | null = from;
    let dragged = false;
    let frame = 0;

    const paint = (): void => {
      frame = 0;
      board.previewShape(over === null || over === from ? null : { from, to: over, alt });
    };
    const onMove = (m: PointerEvent): void => {
      // Another button of the same mouse arrives as a movement: the left one gives up
      // the drawing, the right one let go while the left is still down ends it.
      if (m.button === 0 && m.buttons & 1) return onCancel();
      if (m.button === 2) return onUp(m);
      const now = under(m);
      if (now === over) return;
      over = now;
      dragged = true;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const release = (): void => {
      cancelAnimationFrame(frame);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onCancel);
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
      end = null;
    };
    const onUp = (u: PointerEvent): void => {
      release();
      const to = under(u);
      if (to === null) return board.previewShape(null);
      if (to !== from) {
        // The arrow is there already, as it was being dragged: it stays, without appearing twice.
        const shown = board.shapes.every((shape) => shape.from !== from || shape.to !== to);
        board.previewShape(null);
        return board.toggleShape({ from, to, alt }, shown && dragged);
      }
      board.previewShape(null);
      // A plain click takes back what there is to take back (a premove, a piece chosen), and only otherwise draws.
      if (!dragged && board.rightClick()) return;
      board.toggleShape({ from, to: from, alt });
    };
    const onCancel = (): void => {
      release();
      board.previewShape(null);
    };

    end = onCancel;
    host.setPointerCapture(e.pointerId);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerup', onUp);
    host.addEventListener('pointercancel', onCancel);
  };

  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    // No right button went down on the board: a long press on a touch screen, the menu key, or the
    // right button while a piece was being dragged. It takes back, as it always did, and draws nothing.
    if (!pressed) board.rightClick();
    pressed = false;
  };

  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('contextmenu', onContextMenu);
  return () => {
    end?.();
    host.removeEventListener('pointerdown', onPointerDown);
    host.removeEventListener('contextmenu', onContextMenu);
  };
}
