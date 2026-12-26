/**
 * Demo data: a short queue of puzzles from famous games.
 * Recorded once, used by the demo mode and by the tests. No account, no token.
 */
export interface DemoPuzzle {
  readonly theme: string;
  readonly source: string;
  readonly fen: string;
  /** Solution in English SAN: the solver's moves alternate with the replies. */
  readonly solution: readonly string[];
  readonly hint: string;
  readonly explanation: string;
}

export const DEMO_PUZZLES: readonly DemoPuzzle[] = [
  {
    theme: 'Sacrificio di donna',
    source: 'Morphy contro il duca di Brunswick, Parigi 1858',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    solution: ['Qb8+', 'Nxb8', 'Rd8#'],
    hint: 'Il cavallo in d7 chiude la colonna d. Come lo sposti?',
    explanation: 'La donna costringe il cavallo a lasciare d7. La colonna d si apre e la torre dà matto.',
  },
  {
    theme: 'Doppio scacco',
    source: 'Réti contro Tartakower, Vienna 1910',
    fen: 'rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq - 0 9',
    solution: ['Qd8+', 'Kxd8', 'Bg5+', 'Kc7', 'Bd8#'],
    hint: 'Attira il re su una casa dove due pezzi lo colpiscono insieme.',
    explanation: 'L’alfiere in g5 scopre la torre: due scacchi insieme, quindi il re può solo muoversi. In d8 è matto.',
  },
  {
    theme: 'Matto affogato',
    source: 'Schema classico di Philidor',
    fen: 'r4r1k/pp4pp/7N/8/8/1Q6/PP3PPP/6K1 w - - 0 1',
    solution: ['Qg8+', 'Rxg8', 'Nf7#'],
    hint: 'Se il re non ha case libere, basta un cavallo.',
    explanation: 'La torre nera deve prendere in g8 e toglie al re l’ultima casa. Il cavallo fa il resto.',
  },
  {
    theme: 'Deviazione',
    source: 'Anderssen contro Kieseritzky, Londra 1851',
    fen: 'r1bk2nr/p2p1pNp/n2B4/1p1NP2P/6P1/3P1Q2/P1P1K3/q5b1 w - - 1 22',
    solution: ['Qf6+', 'Nxf6', 'Be7#'],
    hint: 'Il cavallo in g8 difende e7. Costringilo a muoversi.',
    explanation: 'Il cavallo prende in f6 e smette di difendere e7: l’alfiere entra e dà matto.',
  },
  {
    theme: 'Matto in quattro',
    source: 'Anderssen contro Dufresne, Berlino 1852',
    fen: '1r2k1r1/pbppnp1p/1b3P2/8/Q7/B1PB1q2/P4PPP/3R2K1 w - - 0 21',
    solution: ['Qxd7+', 'Kxd7', 'Bf5+', 'Ke8', 'Bd7+', 'Kf8', 'Bxe7#'],
    hint: 'Porta il re allo scoperto, poi usa il doppio scacco.',
    explanation: 'Attirato in d7, il re subisce il doppio scacco di torre e alfiere e non trova più riparo.',
  },
];
