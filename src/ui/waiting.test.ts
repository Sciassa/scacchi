import { describe, expect, it } from 'vitest';

import { EXPLAIN_AFTER, RETRY_AFTER, waitingText } from './waiting';

const base = { purpose: 'watch', what: 'le trasmissioni' } as const;

describe('a wait is never mute', () => {
  it('for three seconds the screen\'s own words are enough', () => {
    expect(waitingText({ ...base, waited: 0 })).toEqual({ text: '', retry: false });
    expect(waitingText({ ...base, waited: EXPLAIN_AFTER - 1, flight: { purpose: 'review' } })).toEqual({ text: '', retry: false });
  });

  it('then it says what it is waiting for', () => {
    expect(waitingText({ ...base, waited: EXPLAIN_AFTER })).toEqual({ text: 'Lichess non ha ancora risposto: aspetto le trasmissioni.', retry: false });
    // Its own request is the one in flight: nothing else is in the way.
    expect(waitingText({ ...base, waited: 4000, flight: { purpose: 'watch' } }).text).toBe('Lichess non ha ancora risposto: aspetto le trasmissioni.');
  });

  it('and, behind another request, which one', () => {
    expect(waitingText({ ...base, waited: 4000, flight: { purpose: 'review' } }).text).toBe(
      'Lichess sta ancora rispondendo a un’altra richiesta (le tue partite): gliene faccio una alla volta. Subito dopo chiedo le trasmissioni.',
    );
    expect(waitingText({ purpose: 'review', what: 'la partita', waited: 5000, flight: { purpose: 'openings' } }).text).toContain('(le aperture)');
  });

  it('after ten seconds there is «Riprova»', () => {
    expect(waitingText({ ...base, waited: RETRY_AFTER - 1 }).retry).toBe(false);
    expect(waitingText({ ...base, waited: RETRY_AFTER }).retry).toBe(true);
  });

  it('an error of Lichess being asked again is said at once, with the seconds left', () => {
    expect(waitingText({ ...base, waited: 200, hiccup: { status: 502, left: 1900 } })).toEqual({ text: 'Lichess ha risposto con un errore (502): riprovo da solo tra 2 secondi.', retry: false });
    expect(waitingText({ ...base, waited: 6000, hiccup: { status: 503, left: 400 } }).text).toBe('Lichess ha risposto con un errore (503): riprovo da solo tra 1 secondo.');
    expect(waitingText({ ...base, waited: 12_000, hiccup: { status: 500, left: 14_100 } })).toEqual({ text: 'Lichess ha risposto con un errore (500): riprovo da solo tra 15 secondi.', retry: true });
  });
});
