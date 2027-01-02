/**
 * Every sentence is read back and held against the data: the label, each
 * number, the words that go with it, the move. For all the games of the
 * sample (thirty-four), with the label worked out again here from the raw
 * evaluations, apart from the code that the app uses.
 */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame } from './game';
import { consequenceOf, pending, piecesInWords, swingAlong } from './material';
import { betterTitle } from './why';
import { betterAt, errorsCount, evalAfter, judgmentAt, standBefore, verdictAt } from './reading';
import { betweenColours, change, describeMove, gift, openingInWords, praiseSentence, sentenceFor, signed, standing, stays, wordsFor } from './sentence';

interface RawEntry { eval?: number; mate?: number; best?: string; variation?: string; judgment?: { name: string } }
const RAW = (recorded as unknown as Record<string, unknown>[]).map((game) => JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as { id: string; analysis: RawEntry[]; moves: string });
const GAMES = RAW.map((raw) => readGame(raw, 'tu')!);

const ENGLISH: Record<string, string> = { C: 'N', A: 'B', T: 'R', D: 'Q', R: 'K' };
const english = (italian: string): string => italian.replace(/[CATDR]/g, (letter) => ENGLISH[letter]!);
const bare = (san: string): string => san.replace(/[+#]/g, '');

/** The probability of Lichess, written again here: ten pawns at most, a mate as ten pawns. */
const percent = (entry: { eval?: number; mate?: number }): number => {
  const cp = entry.mate !== undefined ? Math.sign(entry.mate) * 1000 : Math.max(-1000, Math.min(1000, entry.eval!));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
};
const gradeOf = (lost: number): string => (lost >= 20 ? 'blunder' : lost >= 10 ? 'mistake' : lost >= 5 ? 'inacc' : lost <= 2 ? 'excellent' : 'good');
const LABEL: Record<string, string> = { inacc: 'Imprecisione', mistake: 'Errore', blunder: 'Errore grave' };

/** What a raw evaluation is called, seen with `sign` (1 for White). */
function called(entry: { eval?: number; mate?: number }, sign: number): { words: RegExp; number: string | null; mate: number | null } {
  if (entry.mate !== undefined) return { words: /matto in/, number: null, mate: Math.abs(entry.mate) };
  const cp = entry.eval! * sign;
  const pawns = Math.round(Math.abs(cp) / 10) / 10;
  const text = `${cp > 0 ? '+' : '−'}${pawns.toFixed(1).replace('.', ',')}`;
  if (pawns < 0.5) return { words: /pari/, number: pawns === 0 ? '0,0' : text, mate: null };
  const size = pawns < 1.5 ? 'leggero ' : pawns < 3 ? '' : pawns <= 6 ? 'netto ' : '';
  const tail = pawns > 6 ? ' decisivo' : '';
  return { words: new RegExp(`${size}(s?vantaggio)${tail}`), number: text, mate: null };
}

/** Every value a text states, in order: "+3,5", "−2,2", "0,0". */
const valuesIn = (text: string): string[] => [...text.matchAll(/[+−]\d+,\d|(?<![\d,])0,0/g)].map((match) => match[0]);
const matesIn = (text: string): number[] => [...text.matchAll(/matto in (\d+)/g)].map((match) => Number(match[1]));

describe('the label of a move', () => {
  it('is worked out from the evaluations with the scale of the app: 188 Errori gravi, 182 Errori and 282 Imprecisioni in the sample', () => {
    const total = { blunder: 0, mistake: 0, inacc: 0 };
    const lichess = { Blunder: 0, Mistake: 0, Inaccuracy: 0 };
    let unnamed = 0;
    for (const [i, game] of GAMES.entries()) {
      const raw = RAW[i]!;
      for (const [ply, entry] of raw.analysis.entries()) {
        if (entry.judgment) lichess[entry.judgment.name as keyof typeof lichess]++;
        const before = ply === 0 ? { eval: 15 } : raw.analysis[ply - 1]!;
        if ((entry.eval === undefined && entry.mate === undefined) || (before.eval === undefined && before.mate === undefined)) continue;
        const white = ply % 2 === 0;
        const lost = white ? percent(before) - percent(entry) : percent(entry) - percent(before);
        const grade = gradeOf(lost);
        const judged = judgmentAt(game, ply);
        if (grade === 'excellent' || grade === 'good') {
          expect(judged).toBeNull();
          continue;
        }
        // A move that lost 5 points and for which Lichess gives nothing better was its own first choice: never an error.
        if (!entry.best) {
          unnamed++;
          expect(judged).toBeNull();
          expect(verdictAt(game, ply)).toBeNull();
          continue;
        }
        expect(judged?.severity).toBe(grade);
        expect(judged!.lost).toBeCloseTo(lost, 6);
        expect(verdictAt(game, ply)).toBe(grade);
        total[grade as keyof typeof total]++;
      }
      const counted = { white: errorsCount(game, 'white'), black: errorsCount(game, 'black') };
      expect(counted.white.blunder + counted.black.blunder).toBe(judgmentsOf(game, 'blunder'));
    }
    // What Lichess itself calls them, with its own thresholds: more Errori gravi, fewer Errori.
    expect(lichess).toEqual({ Blunder: 250, Mistake: 128, Inaccuracy: 289 });
    expect(total).toEqual({ blunder: 188, mistake: 182, inacc: 282 });
    expect(unnamed).toBe(4);
  });

  it('in demo0002 calls for White what its player expects', () => {
    const game = GAMES.find((found) => found.id === 'demo0002')!;
    expect(game.me).toBe('white');
    const named = (severity: string): string[] => game.sans.flatMap((san, ply) => (ply % 2 === 0 && judgmentAt(game, ply)?.severity === severity ? [`${ply / 2 + 1}. ${san}`] : []));
    expect(named('blunder')).toEqual(['27. Qd3', '32. Rg6']);
    expect(named('mistake')).toEqual(['8. b3', '11. Be3', '12. Ra2', '23. f5', '33. Qg4']);
    expect(named('inacc')).toEqual(['22. Rf2', '34. Rxg7']);
  });

  it('follows the order of the labels: mate, the only move, Geniale and Grande mossa, the errors, the book, the best, the rest', () => {
    const game = GAMES.find((found) => found.id === 'demo0002')!;
    const blunder = game.sans.findIndex((_, ply) => judgmentAt(game, ply)?.severity === 'blunder');
    expect(verdictAt(game, blunder, true)).toBe('only');
    expect(verdictAt({ ...game, labels: { [blunder]: { kind: 'brilliant', first: false } } }, blunder)).toBe('brilliant');
    expect(verdictAt({ ...game, labels: { [blunder]: { kind: 'best', first: true } } }, blunder)).toBe('blunder');
    // In the opening Lichess names, a move is of the book unless it gives up 5 points.
    const book = game.opening!.ply;
    expect(book).toBeGreaterThan(1);
    expect(verdictAt(game, 0)).toBe('book');
    expect(verdictAt({ ...game, labels: { 0: { kind: 'best', first: true } } }, 0)).toBe('book');
    expect(verdictAt({ ...game, labels: { 0: { kind: 'great', first: true } } }, 0)).toBe('great');
    const quiet = game.sans.findIndex((_, ply) => ply >= book && !judgmentAt(game, ply) && ply < game.analysis!.length);
    expect(['excellent', 'good']).toContain(verdictAt(game, quiet));
    expect(verdictAt({ ...game, labels: { [quiet]: { kind: 'best', first: true } } }, quiet)).toBe('best');
    expect(verdictAt({ ...game, status: 'mate' }, game.sans.length - 1)).toBe('mate');
    expect(verdictAt({ ...game, analysis: undefined }, quiet)).toBeNull();
  });

  it('takes a better move from Stockfish where Lichess gives none, and only then calls the move an error', () => {
    for (const game of GAMES) {
      for (let ply = 0; ply < (game.analysis?.length ?? 0); ply++) {
        if (game.analysis![ply]!.best || verdictAt(game, ply) !== null) continue;
        const hinted = { ...game, hints: { [ply]: { best: 'a2a3', line: ['a3'] } } };
        expect(betterAt(hinted, ply)).toEqual({ best: 'a2a3', line: ['a3'], by: 'Stockfish' });
        expect(['inacc', 'mistake', 'blunder']).toContain(verdictAt(hinted, ply));
        expect(judgmentAt(hinted, ply)!.by).toBe('Stockfish');
        return;
      }
    }
    throw new Error('no such move in the sample');
  });
});

function judgmentsOf(game: (typeof GAMES)[number], severity: string): number {
  let count = 0;
  for (let ply = 0; ply < (game.analysis?.length ?? 0); ply++) if (judgmentAt(game, ply)?.severity === severity) count++;
  return count;
}

describe('the sentence for an error', () => {
  it('says who is ahead and by how much with the values of the analysis, and the better move, and nothing that is not in the data', () => {
    let checked = 0;
    for (const [i, game] of GAMES.entries()) {
      const raw = RAW[i]!;
      const sign = game.me === 'white' ? 1 : -1;
      const pos = Chess.default();
      for (const [ply, san] of raw.moves.split(' ').entries()) {
        const judgment = judgmentAt(game, ply);
        if (judgment) {
          const entry = raw.analysis[ply]!;
          const sentence = sentenceFor(judgment, game.me);
          const mine = pos.turn === game.me;

          // 1. The label, and whose move it was.
          expect(sentence.label).toBe(mine ? LABEL[judgment.severity] : `${LABEL[judgment.severity]} dell’avversario`);

          // 2. The better move is the best move of Lichess for the position before. It has a place of its
          //    own beside the board (`betterTitle`): the sentence does not say it a second time.
          const said = (mine ? /^Meglio \d+(?:\. |… )(\S+)$/ : /^Per lui era meglio \d+(?:\. |… )(\S+)$/).exec(betterTitle(judgment, game.me))![1]!;
          expect(bare(english(said))).toBe(bare(makeSan(pos, parseUci(entry.best!)!)));
          expect(bare(english(sentence.facts.best))).toBe(bare(english(said)));
          expect(sentence.text).not.toMatch(/Meglio|La migliore era/);

          // 3. Every value is the evaluation of Lichess seen from my side, and the words are those of its size.
          const before = called(ply === 0 ? { eval: 15 } : raw.analysis[ply - 1]!, sign);
          const after = called(entry, sign);
          const expected = [before, after].filter((side) => side.number !== null && !/pari/.test(side.words.source)).map((side) => side.number);
          const levels = /pari/.test(before.words.source) && /pari/.test(after.words.source) ? [before.number, after.number] : [];
          const stated = valuesIn(sentence.change);
          const mates = [before, after].flatMap((side) => (side.mate === null ? [] : [side.mate]));
          if (mine) {
            expect(stated).toEqual(levels.length > 0 ? levels : expected);
            expect(matesIn(sentence.change)).toEqual(mates);
          } else {
            // Of an error of the opponent the words say where I stand now; where I stood, only to compare.
            for (const value of stated) expect([before.number, after.number]).toContain(value);
            if (after.number !== null && !/pari/.test(after.words.source)) expect(stated.at(-1)).toBe(after.number);
            expect(matesIn(sentence.change)).toEqual(after.mate === null ? [] : [after.mate]);
          }
          // «Eri già in svantaggio (−2,1). Così lo diventi di più (−4,0)»: there the second value has no word of its own.
          const deeper = sentence.change.includes('lo diventi di più');
          expect(sentence.change).toMatch(mine ? before.words : /./);
          expect(sentence.change).toMatch(deeper ? /svantaggio/ : after.words);

          // 4. The sign speaks of me: a value with a plus is mine, one with a minus is the opponent's.
          for (const match of sentence.change.matchAll(/([^.:]*)\(([+−])\d/g)) {
            const theirs = /avversario|svantaggio|lo diventi/.test(match[1]!);
            expect(theirs).toBe(match[2] === '−');
          }

          // 5. Never a count of pawns, never «sta meglio», never two numbers side by side without words.
          expect(sentence.text).not.toMatch(/pedon|sta meglio|circa/);
          checked++;
        }
        pos.play(parseSan(pos, san)!);
      }
    }
    expect(checked).toBe(188 + 182 + 282);
  });

  it('reads as its player asked', () => {
    const judgment = { ply: 21, color: 'black' as const, severity: 'blunder' as const, lost: 40, san: 'Qd7', best: 'c8f5', bestSan: 'Bf5', line: ['Bf5'], by: 'Lichess' as const, before: { cp: -350 }, after: { cp: 220 } };
    expect(sentenceFor(judgment, 'black').text).toBe('Eri in netto vantaggio (+3,5). Ora è in vantaggio l’avversario (−2,2).');
    expect(sentenceFor(judgment, 'white').text).toBe('L’avversario ha sbagliato: ora sei in vantaggio (+2,2).');
    expect(sentenceFor(judgment, 'black', { loses: 'una torre' }).text).toBe('Eri in netto vantaggio (+3,5). Ora è in vantaggio l’avversario (−2,2). Così perdi una torre.');
    expect(sentenceFor(judgment, 'white', { loses: 'una torre' }).why).toBe('Così perde una torre.');
    // The better move is the title beside the board, with its number.
    expect(betterTitle(judgment, 'black')).toBe('Meglio 11… Af5');
    expect(betterTitle(judgment, 'white')).toBe('Per lui era meglio 11… Af5');
    expect(betterTitle({ ...judgment, ply: 52, color: 'white' }, 'white')).toBe('Meglio 27. Af5');
    // «Così» is said once.
    const deeper = { ...judgment, color: 'white' as const, before: { cp: -380 }, after: { cp: -620 } };
    expect(sentenceFor(deeper, 'white', { loses: 'una torre' }).text).toBe('Eri già in netto svantaggio (−3,8). Così lo diventi di più (−6,2). Perdi una torre.');
  });

  it('covers every pair of standings', () => {
    const s = (cp: number) => standing({ cp });
    const m = (mate: number) => standing({ mate });
    expect(change(s(580), s(340))).toBe('Resti in netto vantaggio, ma meno di prima: da +5,8 a +3,4.');
    expect(change(s(-210), s(-400))).toBe('Eri già in svantaggio (−2,1). Così lo diventi di più (−4,0).');
    expect(change(s(0), m(-3))).toBe('La partita era pari. Così l’avversario ha matto in 3.');
    expect(change(s(40), s(-40))).toBe('La partita resta pari, ma il tuo margine scende: da +0,4 a −0,4.');
    expect(change(s(0), s(-260))).toBe('La partita era pari. Ora è in vantaggio l’avversario (−2,6).');
    expect(change(s(520), s(180))).toBe('Eri in netto vantaggio (+5,2). Ora sei in vantaggio (+1,8).');
    expect(change(s(300), s(10))).toBe('Eri in netto vantaggio (+3,0). Ora la partita è pari.');
    expect(change(s(700), s(90))).toBe('Eri in vantaggio decisivo (+7,0). Ora sei in leggero vantaggio (+0,9).');
    expect(change(m(3), s(250))).toBe('Avevi matto in 3. Ora sei in vantaggio (+2,5).');
    expect(change(s(-80), m(-4))).toBe('Eri già in leggero svantaggio (−0,8). Così l’avversario ha matto in 4.');
    expect(change(s(-80), s(-700))).toBe('Eri già in leggero svantaggio (−0,8). Così lo diventi di più (−7,0).');
    expect(change(null, s(-420))).toBe('Ora è in netto vantaggio l’avversario (−4,2).');
    expect(change(null, null)).toBe('');
    expect(gift('mistake', s(-100), s(240))).toBe('L’avversario ha sbagliato: ora sei in vantaggio (+2,4).');
    expect(gift('inacc', s(-100), s(0))).toBe('L’avversario è stato impreciso: ora la partita è pari.');
    expect(gift('blunder', s(-700), s(-200))).toBe('L’avversario ha sbagliato, ma resta in vantaggio (−2,0).');
    expect(gift('blunder', s(100), m(2))).toBe('L’avversario ha sbagliato: ora hai matto in 2.');
    expect(gift('mistake', s(320), s(540))).toBe('L’avversario ha sbagliato: resti in netto vantaggio, più di prima: da +3,2 a +5,4.');
  });

  it('calls level what is written under half a pawn, and sizes the rest as it is written', () => {
    expect(standing({ cp: 44 })).toEqual({ kind: 'level', cp: 44 });
    expect(standing({ cp: -44 })).toEqual({ kind: 'level', cp: -44 });
    // 45 hundredths are written 0,5: the word goes with what is read.
    expect(standing({ cp: 45 })).toEqual({ kind: 'ahead', band: 'slight', cp: 45 });
    expect(standing({ cp: 144 })).toEqual({ kind: 'ahead', band: 'slight', cp: 144 });
    expect(standing({ cp: -150 })).toEqual({ kind: 'behind', band: 'plain', cp: -150 });
    expect(standing({ cp: 300 })).toEqual({ kind: 'ahead', band: 'clear', cp: 300 });
    expect(standing({ cp: 600 })).toEqual({ kind: 'ahead', band: 'clear', cp: 600 });
    expect(standing({ cp: 610 })).toEqual({ kind: 'ahead', band: 'decisive', cp: 610 });
    expect(standing({ mate: -3 })).toEqual({ kind: 'mated', moves: 3 });
    expect(standing(null)).toBeNull();
    expect(signed(-4)).toBe('0,0');
    expect(signed(-6)).toBe('−0,1');
    expect(signed(350)).toBe('+3,5');
  });
});

describe('the words for a move that is not an error', () => {
  it('read as their player asked', () => {
    expect(wordsFor('excellent', true, 'white', { cp: 190 }, { cp: 180 })).toBe('Ottima: quasi come la migliore. Resti in vantaggio (+1,8).');
    expect(wordsFor('good', true, 'white', { cp: 190 }, { cp: 130 }, { better: 'Nf3' })).toBe('Buona. C’era di un po’ meglio: Cf3.');
    expect(wordsFor('good', true, 'white', { cp: 190 }, { cp: 130 })).toBe('Buona. Sei in leggero vantaggio (+1,3).');
    expect(wordsFor('book', true, 'white', { cp: 20 }, { cp: 30 }, { opening: 'Alekhine Defense: Two Pawns Attack' })).toBe('Da manuale: è la Difesa Alekhine.');
    expect(wordsFor('book', true, 'white', null, null)).toBe('Da manuale.');
    expect(wordsFor('best', true, 'black', { cp: -80 }, { cp: -90 })).toBe('La migliore. Resti in leggero vantaggio (+0,9).');
    expect(wordsFor('only', false, 'white', { cp: 0 }, { cp: 0 })).toBe('Era l’unica mossa possibile.');
    expect(wordsFor('mate', true, 'white', null, null)).toBe('Hai dato scacco matto.');
    expect(wordsFor('best', false, 'white', { cp: -300 }, { cp: -310 })).toBe('L’avversario gioca la migliore. Resta in netto vantaggio l’avversario (−3,1).');
    expect(wordsFor(null, true, 'white', { cp: 100 }, { cp: 0 })).toBe('La partita è pari.');
    expect(wordsFor(null, true, 'white', null, null)).toBe('');
    expect(stays(standing({ mate: 4 }), standing({ mate: 3 })!)).toBe('Hai matto in 3');
    expect(openingInWords('Queen\'s Gambit Declined: Exchange Variation')).toBe('è il Gambetto di Donna Rifiutato');
    expect(openingInWords('Zukertort Opening')).toMatch(/^(è l’Apertura |Zukertort)/);
  });

  it('for every move of the sample says the value Lichess gives after it, with the words of its size', () => {
    let said = 0;
    for (const [i, game] of GAMES.entries()) {
      const raw = RAW[i]!;
      const sign = game.me === 'white' ? 1 : -1;
      for (let ply = 0; ply < raw.analysis.length; ply++) {
        const verdict = verdictAt(game, ply);
        if (verdict === 'inacc' || verdict === 'mistake' || verdict === 'blunder') continue;
        const text = wordsFor(verdict, (ply % 2 === 0) === (game.me === 'white'), game.me, standBefore(game, ply), evalAfter(game, ply), { opening: game.opening?.name });
        expect(text).not.toBe('');
        expect(text).not.toMatch(/pedon|sta meglio|undefined|null/);
        if (verdict === 'book') {
          expect(text).toMatch(/^Da manuale/);
          continue;
        }
        const after = called(raw.analysis[ply]!, sign);
        expect(valuesIn(text)).toEqual(after.number !== null && !/pari/.test(after.words.source) ? [after.number] : []);
        expect(text).toMatch(after.words);
        said++;
      }
    }
    expect(said).toBeGreaterThan(1500);
  });
});

describe('one consequence, counted on the board', () => {
  const start = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

  it('says what the move costs when the answer of the engine takes it', () => {
    // The rook is left where the bishop takes it.
    expect(consequenceOf('4k3/8/8/8/8/8/1b6/R3K3 w - - 0 1', 'Ke2', ['Bxa1'], ['Ra8+', 'Ke7'], 'white')).toEqual({ loses: 'una torre' });
    // A knight takes a defended pawn.
    expect(consequenceOf('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1', 'Nxe5', ['dxe5'], ['Kd2', 'Kd7'], 'white')).toEqual({ loses: 'un cavallo per un pedone' });
  });

  it('says what the better move won, only when the line comes to rest with it', () => {
    const fork = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    expect(consequenceOf(fork, 'Ke2', ['Ra2+', 'Kd3'], ['Nc7+', 'Kd7', 'Nxa8'], 'white')).toEqual({ gains: 'una torre' });
    // The line stops before the capture: nothing has been won yet.
    expect(consequenceOf(fork, 'Ke2', ['Ra2+', 'Kd3'], ['Nc7+', 'Kd7'], 'white')).toEqual({});
    // After a capture the position is in the middle of an exchange: taking back is not winning.
    expect(consequenceOf(fork, 'Ke2', ['Ra2+', 'Kd3'], ['Nc7+', 'Kd7', 'Nxa8'], 'white', true)).toEqual({});
  });

  it('says nothing when the count is not a plain one', () => {
    // A pawn promotes on the way.
    expect(swingAlong('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', ['a8=Q+', 'Ke7'], 'white')).toBeNull();
    // The line cannot be played.
    expect(swingAlong('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['Qh5'], 'white')).toBeNull();
    // An even exchange changes nothing.
    expect(swingAlong('4k3/8/8/3r4/8/8/3R4/4K3 w - - 0 1', ['Rxd5'], 'white')).toEqual({ lost: [], won: ['rook'], net: 5 });
    expect(piecesInWords(['pawn', 'pawn'])).toBe('due pedoni');
    expect(piecesInWords(['queen'])).toBe('la donna');
    expect(piecesInWords(['knight', 'pawn'])).toBe('un cavallo e un pedone');
    expect(piecesInWords(['rook', 'knight', 'pawn'])).toBe('');
    expect(piecesInWords([])).toBe('');
  });

  it('for every error of the sample, whatever it says can be counted again on the board', () => {
    const letters: Record<string, string> = { donna: 'q', torre: 'r', torri: 'r', alfiere: 'b', alfieri: 'b', cavallo: 'n', cavalli: 'n', pedone: 'p', pedoni: 'p' };
    const many: Record<string, number> = { un: 1, una: 1, la: 1, due: 2, tre: 3, quattro: 4 };
    /** "un cavallo e due pedoni" as letters: "npp". */
    const read = (text: string): string =>
      text
        .split(' e ')
        .map((part) => {
          const [count, name] = part.split(' ');
          return letters[name!]!.repeat(many[count!]!);
        })
        .join('');
    /** The pieces of each colour in a position, as sorted letters. */
    const pieces = (pos: Chess): { white: string; black: string } => {
      const board = makeFen(pos.toSetup()).split(' ')[0]!.replace(/[\d/kK]/g, '');
      return { white: [...board].filter((c) => c === c.toUpperCase()).join('').toLowerCase(), black: [...board].filter((c) => c === c.toLowerCase()).join('') };
    };
    const less = (was: string, is: string): string => {
      const left = [...is];
      return [...was].filter((c) => { const at = left.indexOf(c); if (at < 0) return true; left.splice(at, 1); return false; }).sort().join('');
    };
    let told = 0;
    for (const game of GAMES) {
      const pos = Chess.default();
      for (const [ply, san] of game.sans.entries()) {
        const judgment = judgmentAt(game, ply);
        if (judgment) {
          const fen = makeFen(pos.toSetup());
          // The game itself stands in for the answer of the engine, which a test does not have.
          const reply = game.sans.slice(ply + 1, ply + 7);
          const found = consequenceOf(fen, san, reply, judgment.line, judgment.color, game.sans[ply - 1]?.includes('x') ?? false);
          const text = found.loses ?? found.gains;
          if (text) {
            const line = found.loses ? [san, ...reply] : judgment.line;
            // The last position of the line where nothing is left to take with profit.
            const walk = start(fen);
            let rest = walk.clone();
            let rested = false;
            for (const move of line) {
              const parsed = parseSan(walk, move);
              if (!parsed) break;
              walk.play(parsed);
              if (!pending(walk)) { rest = walk.clone(); rested = true; }
            }
            expect(rested).toBe(true);
            const [was, is] = [pieces(pos), pieces(rest)];
            const mover = judgment.color;
            const other = mover === 'white' ? 'black' : 'white';
            const [first, second = ''] = text.split(' per ');
            const [gone, got] = found.loses ? [less(was[mover], is[mover]), less(was[other], is[other])] : [less(was[other], is[other]), less(was[mover], is[mover])];
            expect([...read(first!)].sort().join('')).toBe(gone);
            expect(second ? [...read(second)].sort().join('') : '').toBe(got);
            told++;
          }
        }
        pos.play(parseSan(pos, san)!);
      }
    }
    expect(told).toBeGreaterThan(20);
  });
});

describe('a game between two others', () => {
  it('names the colours, and writes the number without a sign', () => {
    expect(betweenColours({ cp: 31 })).toBe('pari (0,3)');
    expect(betweenColours({ cp: 0 })).toBe('pari (0,0)');
    expect(betweenColours({ cp: -120 })).toBe('leggero vantaggio del Nero (1,2)');
    expect(betweenColours({ cp: 240 })).toBe('vantaggio del Bianco (2,4)');
    expect(betweenColours({ cp: -350 })).toBe('netto vantaggio del Nero (3,5)');
    expect(betweenColours({ cp: 910 })).toBe('vantaggio decisivo del Bianco (9,1)');
    expect(betweenColours({ mate: 3 })).toBe('il Bianco ha matto in 3');
    expect(betweenColours({ mate: -1 })).toBe('il Nero ha matto in 1');
  });
});

describe('what a move does', () => {
  const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const say = (fen: string, uci: string): string => describeMove(at(fen), parseUci(uci)!);

  it('is told from the rules alone', () => {
    expect(say('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'g1f3')).toBe('Il cavallo va in f3.');
    expect(say('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 'h5f7')).toBe('La donna prende il pedone in f7. Scacco matto.');
    expect(say('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4d5')).toBe('Il pedone prende il pedone in d5.');
    expect(say('rnbqkbnr/ppp2ppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', 'e5d6')).toBe('Il pedone prende en passant in d6.');
    expect(say('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1h1')).toBe('Arrocco corto.');
    expect(say('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1')).toBe('Arrocco lungo.');
    expect(say('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1', 'e8a8')).toBe('Arrocco lungo.');
    expect(say('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q')).toBe('Il pedone va in e8 e diventa donna.');
    expect(say('3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7d8n')).toBe('Il pedone prende la torre in d8 e diventa cavallo.');
    expect(say('4k3/8/8/8/8/8/R7/4K3 w - - 0 1', 'a2a8')).toBe('La torre va in a8. Scacco.');
    expect(say('7k/5Q2/8/8/8/8/8/K7 w - - 0 1', 'f7f6')).toBe('La donna va in f6. Scacco.');
    expect(say('k7/8/1Q6/8/8/8/8/7K w - - 0 1', 'b6c7')).toBe('La donna va in c7. Stallo.');
  });

  it('agrees with the notation for every move of the sample games', () => {
    for (const game of GAMES.slice(0, 12)) {
      const pos = Chess.default();
      for (const san of game.sans) {
        const move = parseSan(pos, san)!;
        const text = describeMove(pos, move);
        expect(text.includes('prende')).toBe(san.includes('x'));
        expect(text.endsWith('Scacco.')).toBe(san.endsWith('+'));
        expect(text.endsWith('Scacco matto.')).toBe(san.endsWith('#'));
        expect(text.startsWith('Arrocco')).toBe(san.startsWith('O-O'));
        expect(text.includes('diventa')).toBe(san.includes('='));
        pos.play(move);
      }
    }
  });
});

describe('the labels Lichess does not give', () => {
  it('says what is offered and where, and whose first choice it is', () => {
    expect(praiseSentence({ kind: 'brilliant', first: true }, 'Nxb5')).toBe('Offre il Cavallo in b5. È la prima scelta di Stockfish.');
    expect(praiseSentence({ kind: 'brilliant', first: true }, 'Qb8+')).toBe('Offre la Donna in b8. È la prima scelta di Stockfish.');
    expect(praiseSentence({ kind: 'brilliant', first: false }, 'Rxd7')).toBe('Offre la Torre in d7. Per Stockfish è a meno di 2 punti dalla sua prima scelta.');
  });
  it('says how far the second choice was, in the notation of the app', () => {
    expect(praiseSentence({ kind: 'great', first: true, second: 'Nf3', gap: 14 }, 'Bg5')).toBe('È la prima scelta di Stockfish. La seconda, Cf3, vale 14 punti di probabilità di vittoria in meno.');
    expect(praiseSentence({ kind: 'best', first: true }, 'e4')).toBe('È la prima scelta di Stockfish.');
  });
});
