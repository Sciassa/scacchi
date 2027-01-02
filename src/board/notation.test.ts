import { describe, expect, it } from 'vitest';

import { moveNumber, speakSan, speakSquare, toItalian } from './notation';

describe('toItalian', () => {
  it('uses the letters C A T D R', () => {
    expect(toItalian('Nxb5')).toBe('Cxb5');
    expect(toItalian('Bxb5+')).toBe('Axb5+');
    expect(toItalian('Rd8#')).toBe('Td8#');
    expect(toItalian('Qb8+')).toBe('Db8+');
    expect(toItalian('Kd8')).toBe('Rd8');
    expect(toItalian('e8=Q')).toBe('e8=D');
  });

  it('leaves pawn moves and castling alone', () => {
    expect(toItalian('e4')).toBe('e4');
    expect(toItalian('dxe5')).toBe('dxe5');
    expect(toItalian('O-O-O')).toBe('O-O-O');
  });
});

describe('moveNumber', () => {
  it('numbers White and Black moves', () => {
    expect(moveNumber(1)).toBe('1. ');
    expect(moveNumber(2)).toBe('1… ');
    expect(moveNumber(19)).toBe('10. ');
  });
});

describe('speakSan', () => {
  it('reads moves as sentences', () => {
    expect(speakSan('e4')).toBe('pedone e4');
    expect(speakSan('Nxb5')).toBe('cavallo prende b5');
    expect(speakSan('Nbd7')).toBe('cavallo da b d7');
    expect(speakSan('Rd8#')).toBe('torre d8, scacco matto');
    expect(speakSan('O-O-O')).toBe('arrocco lungo');
    expect(speakSan('O-O+')).toBe('arrocco corto, scacco');
    expect(speakSan('exd8=Q+')).toBe('pedone da e prende d8 e promuove a donna, scacco');
  });
});

describe('speakSquare', () => {
  it('names the square and what stands on it', () => {
    expect(speakSquare(28, { role: 'pawn', color: 'white' })).toBe('e4, pedone bianco');
    expect(speakSquare(59, { role: 'queen', color: 'black' })).toBe('d8, donna nera');
    expect(speakSquare(0, { role: 'rook', color: 'white' })).toBe('a1, torre bianca');
    expect(speakSquare(36, undefined)).toBe('e5, vuota');
  });
});
