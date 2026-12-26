import { describe, expect, it } from 'vitest';

import { endingOf, verdict } from './outcome';

const said = (status: string, winner: unknown, me: 'white' | 'black', hints = {}): string => {
  const ending = endingOf(status, winner, hints)!;
  const v = verdict(ending, me);
  return `${v.headline}. ${v.detail}`;
};

describe('how a game of Lichess ended', () => {
  it('is not over while it is created or started', () => {
    expect(endingOf('created', undefined)).toBeNull();
    expect(endingOf('started', undefined)).toBeNull();
  });

  it('has a sentence for every outcome', () => {
    expect(said('mate', 'white', 'white')).toBe('Hai vinto. Scacco matto');
    expect(said('mate', 'white', 'black')).toBe('Hai perso. Scacco matto');
    expect(said('resign', 'black', 'black')).toBe('Hai vinto. L’avversario ha abbandonato');
    expect(said('resign', 'black', 'white')).toBe('Hai perso. Hai abbandonato');
    expect(said('outoftime', 'white', 'white')).toBe('Hai vinto. L’avversario ha finito il tempo');
    expect(said('outoftime', 'white', 'black')).toBe('Hai perso. Hai finito il tempo');
    expect(said('outoftime', undefined, 'black')).toBe('Patta. Tempo finito, ma senza materiale per dare matto');
    expect(said('insufficientMaterialClaim', undefined, 'white')).toBe('Patta. Tempo finito, ma senza materiale per dare matto');
    expect(said('stalemate', undefined, 'white')).toBe('Patta. Stallo');
    expect(said('draw', undefined, 'white')).toBe('Patta. La partita finisce in parità');
    expect(said('draw', undefined, 'white', { agreed: true })).toBe('Patta. Patta d’accordo');
    expect(said('draw', undefined, 'white', { insufficient: true })).toBe('Patta. Materiale insufficiente per dare matto');
    expect(said('aborted', undefined, 'white')).toBe('Annullata. Partita annullata prima di cominciare: nessun punto in gioco');
    expect(said('noStart', 'white', 'white')).toBe('Hai vinto. L’avversario non ha iniziato la partita');
    expect(said('noStart', 'white', 'black')).toBe('Hai perso. Non hai fatto la prima mossa in tempo');
    expect(said('noStart', undefined, 'black')).toBe('Annullata. Non è stata fatta la prima mossa');
    expect(said('timeout', 'white', 'white')).toBe('Hai vinto. L’avversario ha lasciato la partita');
    expect(said('timeout', 'white', 'black')).toBe('Hai perso. Hai lasciato la partita');
  });

  it('says that Lichess closed the game for every status it does not know', () => {
    expect(said('cheat', 'white', 'white')).toBe('Hai vinto. Partita chiusa da Lichess');
    expect(said('unknownFinish', undefined, 'white')).toBe('Chiusa. Partita chiusa da Lichess');
    expect(said('variantEnd', 'black', 'white')).toBe('Hai perso. Partita chiusa da Lichess');
    expect(said('somethingNew', undefined, 'black')).toBe('Chiusa. Partita chiusa da Lichess');
  });
});
