/**
 * The shadow of the pieces: a soft, short one under each, drawn once.
 *
 * A `filter` on thirty-two pieces would be worked out again whenever one of
 * them is painted. Here each silhouette is blurred a single time, when the
 * set is chosen, into a small picture that becomes a second background of the
 * piece (a rule written by `paintPieces`): from then on a shadow costs what a
 * background costs, and moves with its piece on the compositor.
 */
import { paintPieces, PIECE_CODES, pieceUrl, type PieceCode, type PieceSetId } from './pieces';
import { warm } from './air';
import { keepOnly, picture } from './solid';

/** The picture of a shadow is this much wider than the piece, so that the blur is never cut. */
export const SHADE_ROOM = 1.2;
/** All in hundredths of the side of the piece's picture: how far down the shadow falls, how soft it is. */
const FALL = 1.7;
const BLUR = 3.4;
const DARK = 0.5;
const SIDE = 192;

async function shadeOf(url: string): Promise<string> {
  // Decoded once and kept: a piece that flies is made from the same picture (`solid.ts`).
  const image = await picture(url);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext('2d');
  if (!g) return '';
  const side = SIDE / SHADE_ROOM;
  const pad = (SIDE - side) / 2;
  // Only the shadow is wanted: the piece itself is drawn outside the canvas.
  const AWAY = SIDE * 4;
  g.shadowColor = `rgba(0,0,0,${DARK})`;
  g.shadowBlur = (BLUR / 100) * side;
  g.shadowOffsetX = AWAY;
  g.shadowOffsetY = (FALL / 100) * side;
  g.drawImage(image, pad - AWAY, pad, side, side);
  return canvas.toDataURL('image/png');
}

let wanted: PieceSetId | null = null;

/**
 * Gives the pieces of a set their shadows. Until they are ready (an instant,
 * once per set) the pieces simply have none; `data-shades` on the root says
 * which set has them.
 */
export function applyPieceShadows(set: PieceSetId, root: HTMLElement = document.documentElement): void {
  if (typeof Image === 'undefined' || wanted === set) return;
  wanted = set;
  delete root.dataset.shades;
  void Promise.all(PIECE_CODES.map(async (code): Promise<[PieceCode, string]> => [code, await shadeOf(pieceUrl(set, code))])).then(
    (shades) => {
      if (wanted !== set) return;
      paintPieces(set, Object.fromEntries(shades.filter(([, shade]) => shade)));
      root.dataset.shades = set;
      // What a flight of these pieces is made of, worked out while nothing else goes on; the set before is forgotten.
      keepOnly(new Set(PIECE_CODES.map((code) => pieceUrl(set, code))));
      warm(PIECE_CODES);
    },
    () => {
      // A browser that cannot draw them: the pieces stay without a shadow.
    },
  );
}
