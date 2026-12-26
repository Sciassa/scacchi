/**
 * What the tab of the browser says while the player looks elsewhere: that a
 * game has been found, and when it is their turn.
 */
export interface TabState {
  /** Goes before the name of the section. Empty: nothing to say. */
  readonly title: string;
  /** The icon of the tab carries a mark: the player is awaited. */
  readonly alert: boolean;
}

export interface TabInput {
  /** A game on Lichess is on the board, and not over. */
  readonly playing: boolean;
  readonly myTurn: boolean;
  /** Half-moves played so far. */
  readonly plies: number;
  readonly waiting: boolean;
}

export function tabState({ playing, myTurn, plies, waiting }: TabInput): TabState {
  if (playing) {
    if (myTurn) return { title: 'Tocca a te', alert: true };
    return { title: plies < 2 ? 'Partita trovata' : 'In partita', alert: false };
  }
  return { title: waiting ? 'Cerco un avversario' : '', alert: false };
}
