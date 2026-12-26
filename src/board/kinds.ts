/** How a move is judged. Drives highlight colour, label and effect. */
export type MoveKind =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'only'
  | 'inacc'
  | 'mistake'
  | 'blunder'
  | 'mate';

export interface KindInfo {
  /** Symbol shown on the board label. Empty: the move gets no label. */
  readonly glyph: string;
  /** Italian name, shown in the label and read by screen readers. */
  readonly label: string;
  /**
   * True when the label needs black text to reach AA contrast on its colour,
   * false when it needs white. Checked against the tokens in color.test.ts.
   */
  readonly darkText: boolean;
}

export const KINDS: Readonly<Record<MoveKind, KindInfo>> = {
  brilliant: { glyph: '!!', label: 'Geniale', darkText: true },
  great: { glyph: '!', label: 'Grande mossa', darkText: true },
  best: { glyph: '★', label: 'La migliore', darkText: true },
  good: { glyph: '', label: 'Buona mossa', darkText: false },
  book: { glyph: '', label: 'Mossa di apertura', darkText: false },
  only: { glyph: '', label: 'Mossa obbligata', darkText: false },
  inacc: { glyph: '?!', label: 'Imprecisione', darkText: true },
  mistake: { glyph: '?', label: 'Errore', darkText: true },
  blunder: { glyph: '??', label: 'Errore grave', darkText: false },
  mate: { glyph: '#', label: 'Scacco matto', darkText: true },
};

/** Kinds that carry a label, in the order the interface lists them. */
export const LABELLED_KINDS = [
  'brilliant',
  'great',
  'best',
  'inacc',
  'mistake',
  'blunder',
  'mate',
] as const satisfies readonly MoveKind[];

export const hasLabel = (kind: MoveKind): boolean => KINDS[kind].glyph !== '';

/** CSS colour of a kind: its own token, or the plain last-move yellow. */
export const kindColor = (kind: MoveKind): string =>
  hasLabel(kind) ? `var(--k-${kind})` : 'var(--last)';
