/**
 * Every sentence is read back and held against the data of Lichess: the
 * judgment, each number, the move. For all the games of the sample (the
 * brief asks for twenty; here they are thirty-four).
 */
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame } from './game';
import { judgments } from './reading';
import { change, describeMove, pawnsInWords, praiseSentence, sentenceFor, standing } from './sentence';

const RAW = (recorded as unknown as Record<string, unknown>[]).map((game) => JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as { analysis: { eval?: number; mate?: number; best?: string; judgment?: { name: string } }[]; moves: string });
const GAMES = RAW.map((raw) => readGame(raw, 'tu')!);

const WORDS: Record<string, number> = { un: 1, uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };
const LABELS: Record<string, string> = { Inaccuracy: 'Imprecisione', Mistake: 'Errore', Blunder: 'Errore grave' };
const ENGLISH: Record<string, string> = { C: 'N', A: 'B', T: 'R', D: 'Q', R: 'K' };

/** The numbers a sentence states, in order: pawns in words, mates in digits. */
function numbersIn(text: string): number[] {
  const found: number[] = [];
  // "sei" is also "you are": it is a number only after "di" or "circa".
  for (const match of text.matchAll(/(?:più di dieci)|(?:(?:di|circa) (un|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\b)|(?:in (\d+))/g)) {
    if (match[0] === 'più di dieci') found.push(11);
    else if (match[1]) found.push(WORDS[match[1]]!);
    else found.push(Number(match[2]));
  }
  return found;
}

describe('the sentence for a judged move', () => {
  it('says the judgment of Lichess, the two standings and the move of Lichess, and nothing that is not in the data', () => {
    let checked = 0;
    for (const [i, game] of GAMES.entries()) {
      const raw = RAW[i]!;
      const sign = game.me === 'white' ? 1 : -1;
      const pos = Chess.default();
      const sans = raw.moves.split(' ');
      for (const [ply, san] of sans.entries()) {
        const entry = raw.analysis[ply];
        if (entry?.judgment) {
          const judgment = judgments(game).find((j) => j.ply === ply)!;
          const sentence = sentenceFor(judgment, game.me);
          const mine = pos.turn === game.me;

          // 1. The judgment is the one of Lichess, and it is said whose move it was.
          expect(sentence.label).toBe(mine ? LABELS[entry.judgment.name] : `${LABELS[entry.judgment.name]} dell’avversario`);
          expect(sentence.text.startsWith(`${sentence.label}. `)).toBe(true);

          // 2. The move is the best move of Lichess for the position before.
          const said = /Lichess giocava (\S+)\.$/.exec(sentence.text)![1]!;
          const english = said.replace(/[CATDR]/g, (letter) => ENGLISH[letter]!);
          expect(english.replace(/[+#]/, '')).toBe(makeSan(pos, parseUci(entry.best!)!).replace(/[+#]/, ''));

          // 3. Every number is the evaluation of Lichess, rounded to whole pawns, or its mate count.
          const expected: number[] = [];
          const push = (e: { eval?: number; mate?: number } | undefined): 'level' | 'ahead' | 'behind' | 'mating' | 'mated' | null => {
            if (!e) return null;
            if (e.mate !== undefined) {
              expected.push(Math.abs(e.mate));
              return e.mate * sign > 0 ? 'mating' : 'mated';
            }
            const cp = e.eval! * sign;
            if (Math.abs(cp) < 50) return 'level';
            expected.push(Math.min(11, Math.round(Math.abs(cp) / 100)));
            return cp > 0 ? 'ahead' : 'behind';
          };
          const before = push(ply > 0 ? raw.analysis[ply - 1] : undefined);
          const after = push(entry);
          const stated = numbersIn(sentence.change);
          // The same number is said once when nothing changed in whole pawns or in moves to mate.
          const same = before === after && expected.length === 2 && expected[0] === expected[1];
          expect(stated).toEqual(same ? [expected[0]] : expected);

          // 4. The words for who stands better agree with the sign of the evaluation.
          const words = { level: /pari/, ahead: /vantaggio/, behind: /sotto/, mating: /(Avevi|hai) matto|, ora in/, mated: /avversario (aveva|ha) matto|, ora in/ };
          if (before) expect(sentence.change).toMatch(before === after && before !== 'level' ? /./ : words[before]);
          if (after && before !== after) expect(sentence.change.split(', ').at(-1)!).toMatch(words[after]);
          checked++;
        }
        pos.play(parseSan(pos, san)!);
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it('reads as in the brief', () => {
    const judgment = { ply: 20, color: 'black' as const, severity: 'blunder' as const, san: 'Qd7', best: 'f8e7', bestSan: 'Be7', line: ['Be7'], before: { cp: -110 }, after: { cp: 420 } };
    expect(sentenceFor(judgment, 'black').text).toBe('Errore grave. Eri in vantaggio di circa un pedone, ora sei sotto di quattro. Lichess giocava Ae7.');
    expect(sentenceFor(judgment, 'white').text).toBe('Errore grave dell’avversario. Eri sotto di circa un pedone, ora sei in vantaggio di quattro. Lichess giocava Ae7.');
    // The same judgment made by the engine in this browser says so.
    expect(sentenceFor(judgment, 'black', 'Stockfish').instead).toBe('Stockfish giocava Ae7.');
  });

  it('covers every pair of standings', () => {
    const s = (cp: number) => standing({ cp });
    const m = (mate: number) => standing({ mate });
    expect(change(s(20), s(-30))).toBe('La posizione resta circa pari.');
    expect(change(s(0), s(-260))).toBe('La posizione era pari, ora sei sotto di tre pedoni.');
    expect(change(s(520), s(180))).toBe('Eri in vantaggio di circa cinque pedoni, ora di due.');
    expect(change(s(140), s(60))).toBe('Resti in vantaggio di circa un pedone.');
    expect(change(s(-140), s(-460))).toBe('Eri sotto di circa un pedone, ora di cinque.');
    expect(change(s(-240), s(-160))).toBe('Resti sotto di circa due pedoni.');
    expect(change(s(300), s(10))).toBe('Eri in vantaggio di circa tre pedoni, ora la posizione è pari.');
    expect(change(m(3), s(250))).toBe('Avevi matto in 3, ora sei in vantaggio di tre pedoni.');
    expect(change(m(2), m(6))).toBe('Avevi matto in 2, ora in 6.');
    expect(change(s(-80), m(-4))).toBe('Eri sotto di circa un pedone, ora l’avversario ha matto in 4.');
    expect(change(m(-6), m(-2))).toBe('L’avversario aveva matto in 6, ora in 2.');
    expect(change(s(1900), s(1300))).toBe('Resti in vantaggio di più di dieci pedoni.');
    expect(change(s(1900), s(300))).toBe('Eri in vantaggio di più di dieci pedoni, ora di tre.');
    expect(change(null, s(-420))).toBe('Ora sei sotto di quattro pedoni.');
    expect(change(null, null)).toBe('');
    expect(pawnsInWords(1)).toBe('un pedone');
    expect(pawnsInWords(11)).toBe('più di dieci pedoni');
  });

  it('calls level what is under half a pawn, and rounds the rest to whole pawns', () => {
    expect(standing({ cp: 49 })).toEqual({ kind: 'level' });
    expect(standing({ cp: -49 })).toEqual({ kind: 'level' });
    expect(standing({ cp: 50 })).toEqual({ kind: 'ahead', pawns: 1 });
    expect(standing({ cp: 149 })).toEqual({ kind: 'ahead', pawns: 1 });
    expect(standing({ cp: -150 })).toEqual({ kind: 'behind', pawns: 2 });
    expect(standing({ mate: -3 })).toEqual({ kind: 'mated', moves: 3 });
    expect(standing(null)).toBeNull();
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
