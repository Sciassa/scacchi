/**
 * Demo data: a slice of the masters opening tree.
 * Recorded once, used by the demo mode and by the tests. No account, no token.
 */
/** A move played from a position, with the results of the games that followed. */
export interface DemoOpeningMove {
  readonly san: string;
  readonly white: number;
  readonly draws: number;
  readonly black: number;
}

/**
 * Keys are the moves played so far, in English SAN separated by spaces.
 * The empty key is the starting position.
 */
export const DEMO_OPENING_TREE: Readonly<Record<string, readonly DemoOpeningMove[]>> = {
  '': [
    { san: 'e4', white: 431551, draws: 610338, black: 326236 },
    { san: 'd4', white: 342556, draws: 488326, black: 239633 },
    { san: 'Nf3', white: 99692, draws: 137007, black: 66600 },
    { san: 'c4', white: 68689, draws: 91659, black: 45968 },
    { san: 'g3', white: 7322, draws: 8237, black: 5210 },
    { san: 'b3', white: 3831, draws: 4392, black: 3414 },
  ],
  'e4': [
    { san: 'c5', white: 194269, draws: 273851, black: 159166 },
    { san: 'e5', white: 94478, draws: 172904, black: 65253 },
    { san: 'e6', white: 55138, draws: 65586, black: 37612 },
    { san: 'c6', white: 35852, draws: 48754, black: 27018 },
    { san: 'd6', white: 17488, draws: 17026, black: 11945 },
    { san: 'g6', white: 13014, draws: 11809, black: 11038 },
  ],
  'e4 c5': [
    { san: 'Nf3', white: 162059, draws: 229527, black: 127951 },
    { san: 'Nc3', white: 14644, draws: 18821, black: 13460 },
    { san: 'c3', white: 11039, draws: 17413, black: 10746 },
    { san: 'd4', white: 922, draws: 1435, black: 1247 },
    { san: 'd3', white: 1085, draws: 1108, black: 1027 },
    { san: 'b3', white: 999, draws: 1059, black: 1065 },
  ],
  'e4 e5': [
    { san: 'Nf3', white: 86453, draws: 162376, black: 58350 },
    { san: 'Bc4', white: 3274, draws: 4183, black: 2170 },
    { san: 'Nc3', white: 2565, draws: 3718, black: 2213 },
    { san: 'f4', white: 1467, draws: 1790, black: 1732 },
    { san: 'd4', white: 594, draws: 701, black: 668 },
    { san: 'Ne2', white: 27, draws: 21, black: 19 },
  ],
  'e4 e5 Nf3': [
    { san: 'Nc6', white: 73758, draws: 137422, black: 52242 },
    { san: 'Nf6', white: 9501, draws: 22439, black: 4256 },
    { san: 'd6', white: 2654, draws: 2293, black: 1629 },
    { san: 'f5', white: 255, draws: 63, black: 57 },
    { san: 'Qe7', white: 137, draws: 93, black: 74 },
    { san: 'd5', white: 134, draws: 62, black: 92 },
  ],
  'e4 e5 Nf3 Nc6': [
    { san: 'Bb5', white: 47651, draws: 94329, black: 30675 },
    { san: 'Bc4', white: 14817, draws: 24055, black: 11800 },
    { san: 'd4', white: 6751, draws: 10947, black: 5674 },
    { san: 'Nc3', white: 4054, draws: 7561, black: 3598 },
    { san: 'c3', white: 510, draws: 601, black: 483 },
    { san: 'g3', white: 139, draws: 133, black: 77 },
  ],
  'e4 e5 Nf3 Nc6 Bb5': [
    { san: 'a6', white: 35424, draws: 65189, black: 22977 },
    { san: 'Nf6', white: 7029, draws: 23616, black: 4543 },
    { san: 'f5', white: 1730, draws: 1866, black: 894 },
    { san: 'g6', white: 1012, draws: 1208, black: 754 },
    { san: 'Nge7', white: 899, draws: 933, black: 639 },
    { san: 'Bc5', white: 766, draws: 810, black: 431 },
  ],
  'e4 e5 Nf3 Nc6 Bc4': [
    { san: 'Bc5', white: 7272, draws: 13710, black: 5915 },
    { san: 'Nf6', white: 6995, draws: 9890, black: 5536 },
    { san: 'Be7', white: 450, draws: 403, black: 234 },
    { san: 'd6', white: 248, draws: 221, black: 192 },
    { san: 'g6', white: 47, draws: 45, black: 41 },
  ],
  'e4 e5 Nf3 Nc6 Bc4 Bc5': [
    { san: 'c3', white: 3918, draws: 8013, black: 3065 },
    { san: 'O-O', white: 1477, draws: 2570, black: 1220 },
    { san: 'd3', white: 1287, draws: 2064, black: 1024 },
    { san: 'b4', white: 479, draws: 778, black: 510 },
    { san: 'Nc3', white: 108, draws: 224, black: 87 },
    { san: 'd4', white: 20, draws: 70, black: 21 },
  ],
  'e4 e5 Nf3 Nc6 Bc4 Nf6': [
    { san: 'd3', white: 5245, draws: 7485, black: 3994 },
    { san: 'Ng5', white: 1184, draws: 1582, black: 880 },
    { san: 'd4', white: 493, draws: 721, black: 561 },
    { san: 'Nc3', white: 24, draws: 58, black: 41 },
    { san: 'O-O', white: 24, draws: 32, black: 50 },
    { san: 'Qe2', white: 32, draws: 20, black: 25 },
  ],
};

/** Italian names of the openings, by the same keys. */
export const DEMO_OPENING_NAMES: Readonly<Record<string, string>> = {
  '': 'Posizione iniziale',
  'e4': 'Partita di re',
  'd4': 'Partita di donna',
  'Nf3': 'Apertura Réti',
  'c4': 'Apertura inglese',
  'e4 c5': 'Difesa siciliana',
  'e4 e6': 'Difesa francese',
  'e4 c6': 'Difesa Caro-Kann',
  'e4 e5 f4': 'Gambetto di re',
  'e4 e5 Bc4': 'Partita di alfiere',
  'e4 e5 Nc3': 'Partita viennese',
  'e4 e5 Nf3 Nf6': 'Difesa russa',
  'e4 e5 Nf3 d6': 'Difesa Philidor',
  'e4 e5 Nf3 Nc6 Bb5': 'Partita spagnola',
  'e4 e5 Nf3 Nc6 d4': 'Partita scozzese',
  'e4 e5 Nf3 Nc6 Bc4': 'Partita italiana',
  'e4 e5 Nf3 Nc6 Bc4 Bc5': 'Giuoco Piano',
  'e4 e5 Nf3 Nc6 Bc4 Nf6': 'Difesa dei due cavalli',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 b4': 'Gambetto Evans',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 d3': 'Giuoco Pianissimo',
};

/** What each side wants from the position, by the same keys. */
export const DEMO_OPENING_IDEAS: Readonly<Record<string, { readonly white: string; readonly black: string }>> = {
  '': {
    white: 'Occupare il centro e sviluppare i pezzi in fretta.',
    black: 'Contestare il centro e pareggiare lo sviluppo.',
  },
  'e4': {
    white: 'Aprire linee per donna e alfiere e prendere spazio al centro.',
    black: 'Scegliere: rispondere in modo simmetrico con e5, o sbilanciare subito con c5.',
  },
  'd4': {
    white: 'Un centro solido, con la donna già a sostegno del pedone.',
    black: 'Impedire e4, con d5 oppure con il cavallo in f6.',
  },
  'e4 c5': {
    white: 'Aprire il centro con d4 e usare il vantaggio di sviluppo per attaccare.',
    black: 'Cambiare un pedone laterale con uno centrale e giocare sulla colonna c.',
  },
  'e4 e6': {
    white: 'Tenere più spazio e limitare l’alfiere di c8.',
    black: 'Attaccare il centro con d5 e poi con c5.',
  },
  'e4 c6': {
    white: 'Mantenere spazio e sviluppo più rapido.',
    black: 'Giocare d5 senza chiudere l’alfiere di c8.',
  },
  'e4 e5 Nf3 Nc6 Bb5': {
    white: 'Mettere pressione sul cavallo che difende e5 e preparare il centro.',
    black: 'Allontanare l’alfiere con a6 e b5, poi completare lo sviluppo.',
  },
  'e4 e5 Nf3 Nc6 Bc4': {
    white: 'Puntare su f7 e arroccare presto.',
    black: 'Sviluppare con guadagno di tempo, attaccando e4 quando può.',
  },
  'e4 e5 Nf3 Nc6 Bc4 Bc5': {
    white: 'Preparare d4 con c3, oppure giocare lento con d3 e portare il cavallo da b1 verso il lato di re.',
    black: 'Tenere e5, arroccare e cercare al momento giusto la spinta d5.',
  },
  'e4 e5 Nf3 Nc6 Bc4 Nf6': {
    white: 'Difendere e4 con d3, o attaccare subito f7 con il cavallo in g5.',
    black: 'Attaccare e4 e, se il cavallo va in g5, rispondere con d5.',
  },
  'e4 e5 Nf3 Nc6 Bc4 Bc5 b4': {
    white: 'Offrire un pedone per guadagnare tempo e un centro forte.',
    black: 'Prendere il pedone e restituirlo al momento giusto.',
  },
};
