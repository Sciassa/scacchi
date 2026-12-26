/**
 * The game the demo opponent plays in Gioca and the one Aspetto shows the
 * effects on: Morphy against the Duke of Brunswick and Count Isouard, Paris
 * 1858. Public domain. Only the moves: nothing here judges them.
 */
export interface DemoGame {
  readonly title: string;
  readonly white: string;
  readonly black: string;
  /** English SAN, as Lichess sends it. */
  readonly moves: readonly string[];
}

export const DEMO_GAME: DemoGame = {
  title: 'Morphy contro il duca di Brunswick e il conte Isouard, Parigi 1858',
  white: 'Paul Morphy',
  black: 'Duca di Brunswick e conte Isouard',
  moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' '),
};
