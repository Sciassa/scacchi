/**
 * Piece sets. The SVG files live in riferimento/pezzi, with their credits;
 * the build carries their text, so a board never paints without its pieces,
 * and a picture can be given in the colours chosen (`tint.ts`).
 */
import { recolour, withRim, type PieceTint, type Rims } from './tint';

const files = import.meta.glob<string>('../../riferimento/pezzi/*/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});

export const PIECE_SET_IDS = ['merida', 'novecento', 'cburnett', 'kosal', 'chessnut'] as const;
export type PieceSetId = (typeof PIECE_SET_IDS)[number];

export const PIECE_CODES = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'] as const;
export type PieceCode = (typeof PIECE_CODES)[number];

export interface PieceSet {
  readonly id: PieceSetId;
  readonly name: string;
  readonly author: string;
  readonly license: string;
  readonly source?: string;
}

export const PIECE_SETS: Readonly<Record<PieceSetId, PieceSet>> = {
  merida: {
    id: 'merida',
    name: 'Merida',
    author: 'Armando Hernández Marroquín',
    license: 'GPL v2 o successiva',
  },
  novecento: {
    id: 'novecento',
    name: 'Novecento',
    author: 'Disegnati per questo progetto',
    license: 'CC0',
  },
  cburnett: {
    id: 'cburnett',
    name: 'Cburnett',
    author: 'Colin M.L. Burnett',
    license: 'GPL v2 o successiva',
  },
  kosal: {
    id: 'kosal',
    name: 'Kosal',
    author: 'Philatype',
    license: 'CC BY 4.0',
    source: 'https://github.com/philatype/kosal',
  },
  chessnut: {
    id: 'chessnut',
    name: 'Chessnut',
    author: 'Alexis Luengas',
    license: 'Apache 2.0',
    source: 'https://github.com/LexLuengas/chessnut-pieces',
  },
};

/** The drawing of a piece as it is in the repository. */
export function pieceSource(set: PieceSetId, code: PieceCode): string {
  const svg = files[`../../riferimento/pezzi/${set}/${code}.svg`];
  if (!svg) throw new Error(`Missing piece image: ${set}/${code}`);
  return svg;
}

/** How the pieces are shown: in which colours, and with a line around which of them. */
export interface PieceLook {
  /** `null`: as they were drawn. */
  readonly tint: PieceTint | null;
  readonly rims: Rims;
}
export const PLAIN_LOOK: PieceLook = { tint: null, rims: { white: null, black: null } };

let look: PieceLook = PLAIN_LOOK;
const keyOf = (l: PieceLook): string => `${l.tint?.light ?? ''}/${l.tint?.dark ?? ''}/${l.rims.white ?? ''}/${l.rims.black ?? ''}`;
/** The pictures of the look in use, made once each. */
let made = new Map<string, string>();

/** The drawing of a piece as a look shows it. Pure. */
export function pieceSvg(set: PieceSetId, code: PieceCode, shown: PieceLook): string {
  const white = code[0] === 'w';
  const source = pieceSource(set, code);
  const coloured = shown.tint ? recolour(source, white, shown.tint) : source;
  const rim = white ? shown.rims.white : shown.rims.black;
  return rim ? withRim(coloured, rim) : coloured;
}

/** The picture of a piece, as an address a style or an image can use: in the look in use, or in the one given. */
export function pieceUrl(set: PieceSetId, code: PieceCode, shown: PieceLook = look): string {
  const key = `${set}/${code}`;
  if (shown !== look && keyOf(shown) !== keyOf(look)) return `data:image/svg+xml,${encodeURIComponent(pieceSvg(set, code, shown))}`;
  let url = made.get(key);
  if (!url) made.set(key, (url = `data:image/svg+xml,${encodeURIComponent(pieceSvg(set, code, look))}`));
  return url;
}

/** Changes the look the pictures are given in. True if it is another one. */
export function setPieceLook(next: PieceLook): boolean {
  if (keyOf(next) === keyOf(look)) return false;
  look = next;
  made = new Map();
  return true;
}

/** The look in use, as a word: what was made for one look is not kept for another. */
export const lookKey = (): string => keyOf(look);
/** What the outline of the pieces depends on, and so their shadows: the set and the lines around them, not the colours. */
export const outlineKey = (set: PieceSetId): string => `${set}/${look.rims.white ?? ''}/${look.rims.black ?? ''}`;

let sheet: HTMLStyleElement | null = null;
let shaded: { of: string; pictures: Partial<Record<PieceCode, string>> } = { of: '', pictures: {} };
/** The set the boards are painted with now. */
let painted: PieceSetId = 'merida';

/** The picture of a piece as the boards show it now: what a piece that leaves the board is made from. */
export const paintedUrl = (code: PieceCode): string => pieceUrl(painted, code);

/**
 * Writes the pictures of a set where the boards read them: one rule for each
 * piece, with its picture and, when there is one, the picture of its shadow
 * (`shade.ts`). Rules, not variables: a picture is tens of thousands of
 * characters, and a variable that long is read again every time the style of
 * a piece is worked out, which while a piece is dragged is every frame.
 * `given`: the shadows just made for this set.
 */
export function paintPieces(set: PieceSetId, given?: Partial<Record<PieceCode, string>>): void {
  painted = set;
  // The shadows made for these outlines stay when only the colours change.
  if (given) shaded = { of: outlineKey(set), pictures: given };
  const shades = shaded.of === outlineKey(set) ? shaded.pictures : {};
  if (typeof document === 'undefined') return;
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = 'cb-set';
  }
  if (!sheet.isConnected) document.head.append(sheet);
  sheet.textContent = PIECE_CODES.map((code) => {
    const shade = shades[code];
    return `.cb-pc.${code},.cb-cast.${code}{background-image:url("${pieceUrl(set, code)}")${shade ? `,url("${shade}")` : ''}}`;
  }).join('\n');
}

/**
 * Keeps the pictures as they are now for the pieces marked `cb-was`, while
 * the rest take the new ones: a board turns its pieces one by one and takes
 * the mark off each as it shows its other face. Returns what forgets them.
 */
export function keepPainted(): () => void {
  if (typeof document === 'undefined' || !sheet) return () => {};
  const was = document.createElement('style');
  was.id = 'cb-set-was';
  was.textContent = sheet.textContent.replaceAll('.cb-pc.', '.cb-pc.cb-was.').replaceAll('.cb-cast.', '.cb-cast.cb-was.');
  document.getElementById('cb-set-was')?.remove();
  document.head.append(was);
  return () => was.remove();
}

/**
 * Chooses a piece set: for the boards (`paintPieces`), and as `--pc-wk` and
 * the others for the few places that show a piece outside a board.
 */
export function applyPieceSet(set: PieceSetId, root: HTMLElement = document.documentElement): void {
  for (const code of PIECE_CODES) {
    root.style.setProperty(`--pc-${code}`, `url("${pieceUrl(set, code)}")`);
  }
  paintPieces(set);
}
