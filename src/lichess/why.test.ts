import { describe, expect, it } from 'vitest';
import { LichessError, type FailureKind } from './http.svelte';
import { whyNot } from './why';

describe('why a request to Lichess failed', () => {
  const cases: readonly [FailureKind, number, string][] = [
    ['network', 0, 'Lichess non risponde'],
    ['rate', 429, 'pausa di un minuto'],
    ['auth', 401, 'Accedi di nuovo'],
    ['forbidden', 0, 'Durante una partita'],
    ['cancelled', 0, 'Riprova'],
    ['interrupted', 0, 'Riprova'],
    ['refused', 403, 'manca un permesso'],
    ['refused', 404, 'non trova'],
    ['refused', 503, 'errore 503'],
    ['refused', 400, 'non ha accettato'],
  ];

  it('has a sentence of its own for every way of failing, and each says what to do or why', () => {
    const said = cases.map(([kind, status, part]) => {
      const text = whyNot(new LichessError(kind, status), 'creare lo Studio');
      expect(text).toContain(part);
      expect(text.endsWith('.')).toBe(true);
      return text;
    });
    expect(new Set(said).size).toBe(cases.length - 1); // cancelled and interrupted say the same
  });

  it('names what was being done', () => {
    for (const [kind, status] of cases) {
      if (kind === 'auth' || kind === 'forbidden') continue;
      expect(whyNot(new LichessError(kind, status), 'accettare la sfida')).toContain('accettare la sfida');
    }
  });

  it('quotes the reason Lichess gives, when it gives one', () => {
    expect(whyNot(new LichessError('refused', 400, 'Too many chapters'), 'scrivere la linea')).toBe('Lichess non ha accettato di scrivere la linea: «Too many chapters».');
  });

  it('does not blame Lichess for a fault of ours', () => {
    expect(whyNot(new TypeError('x'), 'aprire la partita')).toBe('Non riesco a aprire la partita: qualcosa è andato storto qui. Ricarica la pagina e riprova.');
  });

  it('never shows a token, an address or a status of its own invention', () => {
    for (const [kind, status] of cases) expect(whyNot(new LichessError(kind, status, ''), 'uscire')).not.toMatch(/https?:|Bearer|undefined|null/);
  });
});
