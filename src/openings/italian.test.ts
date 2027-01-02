import { describe, expect, it } from 'vitest';

import { buildCatalogue, type RawCatalogue } from './catalogue';
import raw from './data/catalogue.json';
import { italianOf, italianVariation, movesInItalian } from './italian';

const catalogue = buildCatalogue(raw as unknown as RawCatalogue);

describe('a move inside the name of an opening', () => {
  it('is written as everywhere else, C A T D R', () => {
    expect(italianOf('Old Indian Defense: Czech Variation, with Nc3')).toMatch(/con Cc3$/);
    expect(movesInItalian("with Bc4 and h6")).toBe('con Ac4 e h6');
    expect(movesInItalian('Anti-Qxd4 Move Order')).toBe('Anti-Dxd4 Move Order');
    expect(movesInItalian('Re3 Variation')).toBe('Te3 Variation');
    expect(movesInItalian('with e3')).toBe('con e3');
    expect(movesInItalian('with .. d6')).toBe('con .. d6');
  });

  it('never touches a word: no name without a move changes', () => {
    expect(movesInItalian('Nimzowitsch Variation')).toBe('Nimzowitsch Variation');
    expect(movesInItalian('Rubinstein Attack')).toBe('Rubinstein Attack');
    expect(movesInItalian('Keres Defense')).toBe('Keres Defense');
    expect(movesInItalian('B4 System')).toBe('B4 System');
  });

  it('holds for every name of the catalogue: none keeps N, B, Q or K before a square', () => {
    const english = /(?<![A-Za-zÀ-ÿ0-9])[NBQK][a-h]?[1-8]?x?[a-h][1-8](?![A-Za-z])/;
    const left = catalogue.openings.map((opening) => italianOf(opening.name)).filter((name) => english.test(name));
    expect(left).toEqual([]);
  });
});

describe('the name of a variation', () => {
  it('keeps the name Italian players call it by', () => {
    expect(italianVariation('Najdorf Variation, English Attack')).toBe('Variante Najdorf, Attacco Inglese');
    expect(italianVariation('Fried Liver Attack')).toBe('Attacco Fegatello');
    expect(italianVariation('Main Line')).toBe('Linea principale');
  });

  it('otherwise says its chess words in Italian, by the shape of the name', () => {
    expect(italianVariation('Two Pawns Attack')).toBe('Attacco dei Due Pedoni');
    expect(italianVariation('Zilbermints Gambit')).toBe('Gambetto Zilbermints');
    expect(italianVariation('Smith-Morra Gambit Declined')).toBe('Gambetto Smith-Morra Rifiutato');
    expect(italianVariation('Steinitz Defense Deferred')).toBe('Difesa Steinitz Differita');
    expect(italianVariation('Falkbeer Countergambit Accepted')).toBe('Controgambetto Falkbeer Accettato');
    expect(italianVariation('Four Knights System')).toBe('Sistema dei Quattro Cavalli');
    expect(italianVariation("King's Indian Attack")).toBe('Attacco Est-Indiano');
    expect(italianVariation("Queen's Indian Formation")).toBe('Formazione Ovest-Indiana');
  });

  it('puts the adjectives behind the name, agreed with the chess word', () => {
    expect(italianVariation('Closed Showalter Variation')).toBe('Variante Showalter Chiusa');
    expect(italianVariation('Accelerated London System')).toBe('Sistema di Londra Accelerato');
    expect(italianVariation('Norwegian Defense')).toBe('Difesa Norvegese');
    expect(italianVariation('Anglo-Dutch Variation')).toBe('Variante Anglo-Olandese');
    expect(italianVariation('Modern Variations')).toBe('Varianti Moderne');
    expect(italianVariation('Kunin Double Gambit')).toBe('Doppio Gambetto Kunin');
    expect(italianVariation('Makogonov Exchange Variation')).toBe('Variante di Cambio Makogonov');
  });

  it('says a part without a chess word as an adjective of the variation, or leaves the name alone', () => {
    expect(italianVariation('Closed')).toBe('Chiusa');
    expect(italianVariation('Symmetrical')).toBe('Simmetrica');
    expect(italianVariation('Reversed Grünfeld')).toBe('Grünfeld a Colori Invertiti');
    expect(italianVariation('Sämisch Deferred')).toBe('Sämisch Differita');
    expect(italianVariation('Monkey\'s Bum')).toBe("Monkey's Bum");
    expect(italianVariation('Kieseritzky')).toBe('Kieseritzky');
  });

  it('leaves the name of a player as Lichess writes it, and says the English possessive with «di»', () => {
    expect(italianVariation("Bird's Attack")).toBe('Attacco di Bird');
    expect(italianVariation("From's Gambit")).toBe('Gambetto di From');
    expect(italianVariation("Keene's Defense")).not.toBe(italianVariation('Keene Defense'));
    expect(italianVariation('La Bourdonnais-Denker Gambit')).toBe('Gambetto La Bourdonnais-Denker');
    expect(italianVariation('Rio de Janeiro Variation')).toBe('Variante Rio de Janeiro');
  });

  it('writes a move inside it as everywhere else', () => {
    expect(italianVariation('Re3 Variation')).toBe('Variante Te3');
    expect(italianVariation('Bd3 Line')).toBe('Linea Ad3');
    expect(italianVariation('Delayed .. Nc6')).toBe('con .. Cc6 ritardata');
  });

  it('holds for the whole catalogue: no chess word is left in English', () => {
    const english =
      /(?<![A-Za-zÀ-ÿ’'-])(Variations?|Gambit|Defenses?|Attack|Line|Sideline|System|Countergambit|Counterattack|Formation|Trap|Opening|Game|Accepted|Declined|Deferred|Reversed|Sacrifice|Invitation|Transfer|Hybrid|Knights?|Pawns?|Bishops?|Exchange|Advance|Modern|Classical|Closed|Open|Delayed|Accelerated|Double|Two|Three|Four|Kingside|Queenside|Old|Main|Normal|Central|with|and|Early|Move|Order)(?![A-Za-zÀ-ÿ’'-])/;
    // A nickname is a name: it stays whole.
    const nicknames = new Set(['Sistema Prickly Pawn Pass']);
    const left = new Set<string>();
    for (const opening of catalogue.openings) {
      if (opening.variation === '') continue;
      for (const part of italianVariation(opening.variation).split(', ')) if (english.test(part) && !nicknames.has(part)) left.add(part);
    }
    expect([...left]).toEqual([]);
  });

  it('and every family and variation still has its own name: two of a family never become one', () => {
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const opening of catalogue.openings) {
      const said = italianOf(opening.name);
      const before = seen.get(said);
      if (before !== undefined && before !== opening.name) clash.push(`${before} / ${opening.name} → ${said}`);
      seen.set(said, opening.name);
    }
    expect(clash).toEqual([]);
  });
});
