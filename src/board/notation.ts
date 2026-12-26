/** Italian piece letters: Cavallo, Alfiere, Torre, Donna, Re. */
const LETTERS: Readonly<Record<string, string>> = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };

const NAMES: Readonly<Record<string, string>> = {
  N: 'cavallo',
  B: 'alfiere',
  R: 'torre',
  Q: 'donna',
  K: 're',
};

/** English SAN to Italian SAN: Nxb5 becomes Cxb5, e8=Q becomes e8=D. */
export function toItalian(san: string): string {
  return san.replace(/[NBRQK]/g, (c) => LETTERS[c] ?? c);
}

/** "10. " for White's tenth move, "10… " for Black's. Ply counts from 1. */
export function moveNumber(ply: number): string {
  return `${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '…'} `;
}

/** A sentence a screen reader can say: "cavallo prende b5, scacco". */
export function speakSan(san: string): string {
  const suffix = san.endsWith('#') ? ', scacco matto' : san.endsWith('+') ? ', scacco' : '';
  const core = san.replace(/[+#]$/, '');
  if (core === 'O-O') return `arrocco corto${suffix}`;
  if (core === 'O-O-O') return `arrocco lungo${suffix}`;

  const match = /^([NBRQK])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([NBRQ]))?$/.exec(core);
  if (!match) return toItalian(san);
  const [, piece, from, capture, to, promotion] = match;
  const parts = [piece ? NAMES[piece] : 'pedone'];
  if (from) parts.push(`da ${from}`);
  parts.push(capture ? `prende ${to}` : `${to}`);
  if (promotion) parts.push(`e promuove a ${NAMES[promotion]}`);
  return parts.join(' ') + suffix;
}
