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

/** Points the board's CSS variables at a piece set. */
export function applyPieceSet(set: PieceSetId, root: HTMLElement = document.documentElement): void {
  for (const code of PIECE_CODES) {
    root.style.setProperty(`--pc-${code}`, `url("${pieceUrl(set, code)}")`);
  }
}
