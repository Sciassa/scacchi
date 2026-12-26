/**
 * Demo data: one complete game, already analysed.
 * Recorded once, used by the demo mode and by the tests. No account, no token.
 */
import type { MoveKind } from '../board/kinds';

/** Engine evaluation of a position, from White's point of view. */
export type DemoEval =
  | { readonly type: 'cp'; readonly value: number; readonly line: string }
  | { readonly type: 'mate'; readonly value: number; readonly line: string };

export interface DemoMove {
  /** English SAN, as Lichess sends it. */
  readonly san: string;
  readonly kind: MoveKind;
  /** Plain-language explanation of the move. */
  readonly comment: string;
}

export interface DemoGame {
  readonly title: string;
  readonly white: string;
  readonly black: string;
  readonly moves: readonly DemoMove[];
  /**
   * evals[n] judges the position after n plies, with the best line from there
   * in English SAN. The last one is null: the game ended in checkmate.
   */
  readonly evals: readonly (DemoEval | null)[];
}

export const DEMO_GAME: DemoGame = {
  title: 'Morphy contro il duca di Brunswick e il conte Isouard, Parigi 1858',
  white: 'Paul Morphy',
  black: 'Duca di Brunswick e conte Isouard',
  moves: [
    { san: 'e4', kind: 'book', comment: 'Occupa il centro e apre la strada ad alfiere e donna.' },
    { san: 'e5', kind: 'book', comment: 'Il Nero risponde allo stesso modo: metà centro per uno.' },
    { san: 'Nf3', kind: 'book', comment: 'Sviluppa il cavallo e attacca subito il pedone e5.' },
    { san: 'd6', kind: 'book', comment: 'Difesa Philidor: protegge e5, ma chiude l’alfiere di f8 dietro i pedoni.' },
    { san: 'd4', kind: 'book', comment: 'Colpisce il centro. Il Bianco minaccia di vincere il pedone e5.' },
    { san: 'Bg4', kind: 'good', comment: 'Inchioda il cavallo, ma il pedone e5 resta un problema. Cambiare in d4 era più semplice.' },
    { san: 'dxe5', kind: 'good', comment: 'Ora riprendere in e5 costa un pedone: dopo il cambio delle donne il cavallo non è più inchiodato.' },
    { san: 'Bxf3', kind: 'inacc', comment: 'Per non perdere il pedone il Nero cede l’alfiere, e il Bianco sviluppa la donna gratis.' },
    { san: 'Qxf3', kind: 'best', comment: 'La donna riprende ed entra in gioco senza perdere tempo.' },
    { san: 'dxe5', kind: 'best', comment: 'Il materiale torna pari, ma il Bianco ha già un pezzo attivo in più.' },
    { san: 'Bc4', kind: 'good', comment: 'Punta su f7, la casa più debole del Nero, e minaccia già il matto.' },
    { san: 'Nf6', kind: 'mistake', comment: 'Para il matto ma non vede il doppio attacco che arriva. Serviva la donna in f6 o in d7.' },
    { san: 'Qb3', kind: 'great', comment: 'Doppio attacco: la donna guarda insieme f7 e b7, e il Nero non può difendere tutto.' },
    { san: 'Qe7', kind: 'good', comment: 'Difende f7 e prepara il cambio delle donne se il Bianco prende in b7.' },
    { san: 'Nc3', kind: 'good', comment: 'Morphy rinuncia al pedone b7: preferisce portare in gioco un altro pezzo.' },
    { san: 'c6', kind: 'best', comment: 'Ora la donna nera protegge b7 lungo la settima traversa.' },
    { san: 'Bg5', kind: 'best', comment: 'Inchioda il cavallo alla donna. Tutti i pezzi bianchi puntano verso il re.' },
    { san: 'b5', kind: 'mistake', comment: 'Attacca l’alfiere, ma apre le linee con il re ancora al centro. È l’errore decisivo.' },
    { san: 'Nxb5', kind: 'brilliant', comment: 'Morphy sacrifica il cavallo per due pedoni: apre la strada all’alfiere verso il re, che non ha più riparo.' },
    { san: 'cxb5', kind: 'inacc', comment: 'Accetta il sacrificio. Dare scacco in b4 e cambiare le donne limitava i danni.' },
    { san: 'Bxb5+', kind: 'great', comment: 'Scacco che riprende un secondo pedone. Ogni altra mossa buttava via il vantaggio.' },
    { san: 'Nbd7', kind: 'good', comment: 'Il cavallo si mette in mezzo, ma resta inchiodato davanti al re.' },
    { san: 'O-O-O', kind: 'best', comment: 'In una mossa sola mette al sicuro il re e porta la torre sulla colonna d, contro il pezzo inchiodato.' },
    { san: 'Rd8', kind: 'good', comment: 'Il Nero aggiunge un difensore. I suoi pezzi, però, ormai possono solo difendere.' },
    { san: 'Rxd7', kind: 'great', comment: 'Sacrifica la torre per il cavallo: toglie il difensore migliore e tiene aperto l’attacco.' },
    { san: 'Rxd7', kind: 'good', comment: 'Riprende, ma ora è la torre a essere inchiodata dall’alfiere.' },
    { san: 'Rd1', kind: 'best', comment: 'L’ultimo pezzo entra in gioco. Il Bianco attacca con tutto, il Nero ha metà squadra ferma.' },
    { san: 'Qe6', kind: 'good', comment: 'Offre il cambio delle donne e libera il cavallo dall’inchiodatura.' },
    { san: 'Bxd7+', kind: 'best', comment: 'Prende con scacco e tiene il Nero sotto pressione, senza lasciargli tempo.' },
    { san: 'Nxd7', kind: 'inacc', comment: 'Riprende con il cavallo e apre la strada al matto in due mosse.' },
    { san: 'Qb8+', kind: 'brilliant', comment: 'Sacrifica la donna! Il cavallo deve prenderla, lascia d7 e la colonna d si apre.' },
    { san: 'Nxb8', kind: 'only', comment: 'È l’unica mossa legale.' },
    { san: 'Rd8#', kind: 'mate', comment: 'La torre dà matto, protetta dall’alfiere in g5. A Morphy bastano due pezzi.' },
  ],
  evals: [
    { type: 'cp', value: 32, line: 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4' },
    { type: 'cp', value: 26, line: 'e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Bc5' },
    { type: 'cp', value: 30, line: 'Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nxe5' },
    { type: 'cp', value: 18, line: 'Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nxe5 Be7' },
    { type: 'cp', value: 69, line: 'd4 exd4 Nxd4 Nc6 Nc3 Nf6 Bf4 g6 Nxc6' },
    { type: 'cp', value: 65, line: 'exd4 Nxd4 Nf6 Nc3 Nc6 Bf4 g6 Nxc6 bxc6' },
    { type: 'cp', value: 104, line: 'Be3 Nc6 d5 Nce7 c4 g6 Nc3 Bh6 h3' },
    { type: 'cp', value: 86, line: 'Nd7 exd6 Bxd6 h3 Bh5 Be2 Qe7 Nc3 Ngf6' },
    { type: 'cp', value: 189, line: 'Qxf3 dxe5 Qb3 Nd7 Be3 Bc5 Bxc5 Nxc5 Qb5+' },
    { type: 'cp', value: 180, line: 'dxe5 Qb3 Nd7 Be3 Bc5 Bxc5 Nxc5 Qb5+ Nd7' },
    { type: 'cp', value: 175, line: 'Qb3 Nd7 Be3 Bc5 Bxc5 Nxc5 Qb5+ Nd7 Qxb7' },
    { type: 'cp', value: 118, line: 'Qf6 Qb3 Nd7 Qxb7 Rb8 Qa6 Qxa6 Bxa6 Nc5' },
    { type: 'cp', value: 301, line: 'Qb3 Bc5 Bxf7+ Ke7 Bc4 Rf8 O-O Nc6 Qg3' },
    { type: 'cp', value: 339, line: 'Bc5 Bxf7+ Ke7 Bg5 Nc6 Bh5 Rf8 O-O Nd4' },
    { type: 'cp', value: 334, line: 'Qxb7 Qb4+ Qxb4 Bxb4+ Bd2 a5 Nc3 a4 f3' },
    { type: 'cp', value: 265, line: 'c6 Bg5 Kd8 a3 Kc7 Bxf7 Nbd7 O-O h6' },
    { type: 'cp', value: 270, line: 'Bg5 Kd8 O-O-O+ Kc7 Bxf7 Nbd7 a4 h6 Be3' },
    { type: 'cp', value: 298, line: 'Kd8 O-O-O+ Kc7 Bxf7 Nbd7 a4 a5 f3 Nc5' },
    { type: 'cp', value: 474, line: 'Nxb5 Qb4+ Qxb4 Bxb4+ c3 cxb5 Bxb5+ Nbd7 cxb4' },
    { type: 'cp', value: 488, line: 'Qb4+ Nc3 Qxb3 axb3 a5 f3 Nbd7 Na4 Bb4+' },
    { type: 'cp', value: 723, line: 'Bxb5+ Kd8 O-O-O+ Kc8 Rd3 Qb4 Rc3+ Kb7 Qxf7+' },
    { type: 'cp', value: 785, line: 'Kd8 O-O-O+ Kc7 Rd3 Qb4 Qxf7+ Be7 Rc3+ Kb6' },
    { type: 'cp', value: 807, line: 'O-O-O Qc5 Bxf6 gxf6 Bxd7+ Ke7 Rd5 Bh6+ Kb1' },
    { type: 'cp', value: 805, line: 'Qc5 Bxf6 gxf6 Bxd7+ Ke7 Kb1 Bh6 Rd5 Rhb8' },
    { type: 'cp', value: 854, line: 'Rxd7 Nxd7 Bxe7 Bxe7 Qa4 O-O Bxd7 Rb8 c3' },
    { type: 'cp', value: 837, line: 'Nxd7 Bxe7 Bxe7 Qa4 O-O Bxd7 Rb8 c3 Rb6' },
    { type: 'cp', value: 866, line: 'Rd1 Qb4 Bxf6 Bc5 Qxb4 Bxb4 Bxd7+ Kf8 Bxe5' },
    { type: 'cp', value: 863, line: 'Qb4 Bxf6 Bc5 Qxb4 Bxb4 Bxe5 Ba5 Bf4 Bb6' },
    { type: 'cp', value: 1064, line: 'Bxd7+ Qxd7 Qb8+ Ke7 Qxe5+ Kd8 Bxf6+ gxf6 Qxf6+' },
    { type: 'cp', value: 1148, line: 'Qxd7 Qb8+ Ke7 Qxe5+ Kd8 Bxf6+ gxf6 Qxf6+ Kc8' },
    { type: 'mate', value: 2, line: 'Qb8+ Nxb8 Rd8#' },
    { type: 'mate', value: 1, line: 'Nxb8 Rd8#' },
    { type: 'mate', value: 1, line: 'Rd8#' },
    null,
  ],
};
