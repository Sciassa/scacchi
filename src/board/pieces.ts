/**
 * Piece sets. The SVG files live in riferimento/pezzi, with their credits;
 * the build inlines them, so a board never paints without its pieces.
 */
const files = import.meta.glob<string>('../../riferimento/pezzi/*/*.svg', {
  eager: true,
  query: '?url',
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
  /** One-line credit shown under the picker. */
  readonly credit: string;
  readonly source?: string;
}

export const PIECE_SETS: Readonly<Record<PieceSetId, PieceSet>> = {
  merida: {
    id: 'merida',
    name: 'Merida',
    author: 'Armando Hernández Marroquín',
    license: 'GPL v2 o successiva',
    credit: 'Pezzi Merida di Armando Hernández Marroquín, licenza GPL v2 o successiva, con colori adattati.',
  },
  novecento: {
    id: 'novecento',
    name: 'Novecento',
    author: 'Disegnati per questo progetto',
    license: 'CC0',
    credit: 'Pezzi Novecento, disegnati per questo progetto e liberi da vincoli (CC0).',
  },
  cburnett: {
    id: 'cburnett',
    name: 'Cburnett',
    author: 'Colin M.L. Burnett',
    license: 'GPL v2 o successiva',
    credit: 'Pezzi di Colin M.L. Burnett, licenza GPL v2 o successiva.',
  },
  kosal: {
    id: 'kosal',
    name: 'Kosal',
    author: 'Philatype',
    license: 'CC BY 4.0',
    credit: 'Pezzi Kosal di Philatype, licenza CC BY 4.0.',
    source: 'https://github.com/philatype/kosal',
  },
  chessnut: {
    id: 'chessnut',
    name: 'Chessnut',
    author: 'Alexis Luengas',
    license: 'Apache 2.0',
    credit: 'Pezzi Chessnut di Alexis Luengas, licenza Apache 2.0.',
    source: 'https://github.com/LexLuengas/chessnut-pieces',
  },
};

export function pieceUrl(set: PieceSetId, code: PieceCode): string {
  const url = files[`../../riferimento/pezzi/${set}/${code}.svg`];
  if (!url) throw new Error(`Missing piece image: ${set}/${code}`);
  return url;
}

let sheet: HTMLStyleElement | null = null;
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
 */
export function paintPieces(set: PieceSetId, shades: Partial<Record<PieceCode, string>> = {}): void {
  painted = set;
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
 * Chooses a piece set: for the boards (`paintPieces`), and as `--pc-wk` and
 * the others for the few places that show a piece outside a board.
 */
export function applyPieceSet(set: PieceSetId, root: HTMLElement = document.documentElement): void {
  for (const code of PIECE_CODES) {
    root.style.setProperty(`--pc-${code}`, `url("${pieceUrl(set, code)}")`);
  }
  paintPieces(set);
}
