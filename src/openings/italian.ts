import { toItalian } from '../board/notation';

/**
 * The Italian names of the openings. Every family (the part of a Lichess
 * name before the colon) has one. A variation has the name Italian players
 * call it by, where there is one; otherwise its chess words are put into
 * Italian by their shape («Two Pawns Attack», «Attacco dei Due Pedoni») and
 * the name of a player, of a place or of an animal stays as Lichess writes it.
 * The English name is always shown beside, and the search finds both.
 */

/** The 149 families of `lichess-org/chess-openings`, by their English name. */
export const FAMILIES: Readonly<Record<string, string>> = {
  'Alekhine Defense': 'Difesa Alekhine',
  'Amar Opening': 'Apertura Amar',
  'Amazon Attack': 'Attacco Amazzone',
  'Amsterdam Attack': 'Attacco Amsterdam',
  "Anderssen's Opening": 'Apertura Anderssen',
  'Australian Defense': 'Difesa Australiana',
  'Barnes Defense': 'Difesa Barnes',
  'Barnes Opening': 'Apertura Barnes',
  'Basque Opening': 'Apertura Basca',
  'Benko Gambit': 'Gambetto Benko',
  'Benko Gambit Accepted': 'Gambetto Benko Accettato',
  'Benko Gambit Declined': 'Gambetto Benko Rifiutato',
  'Benoni Defense': 'Difesa Benoni',
  'Bird Opening': 'Apertura Bird',
  "Bishop's Opening": 'Apertura d’Alfiere',
  'Blackmar-Diemer Gambit': 'Gambetto Blackmar-Diemer',
  'Blackmar-Diemer Gambit Accepted': 'Gambetto Blackmar-Diemer Accettato',
  'Blackmar-Diemer Gambit Declined': 'Gambetto Blackmar-Diemer Rifiutato',
  'Blumenfeld Countergambit': 'Controgambetto Blumenfeld',
  'Blumenfeld Countergambit Accepted': 'Controgambetto Blumenfeld Accettato',
  'Bogo-Indian Defense': 'Difesa Bogo-Indiana',
  'Bongcloud Attack': 'Attacco Bongcloud',
  'Borg Defense': 'Difesa Borg',
  'Canard Opening': 'Apertura Canard',
  'Caro-Kann Defense': 'Difesa Caro-Kann',
  'Carr Defense': 'Difesa Carr',
  'Catalan Opening': 'Apertura Catalana',
  'Center Game': 'Partita del Centro',
  'Center Game Accepted': 'Partita del Centro Accettata',
  'Clemenz Opening': 'Apertura Clemenz',
  'Colle System': 'Sistema Colle',
  'Creepy Crawly Formation': 'Formazione Creepy Crawly',
  'Czech Defense': 'Difesa Ceca',
  'Danish Gambit': 'Gambetto Danese',
  'Danish Gambit Accepted': 'Gambetto Danese Accettato',
  'Danish Gambit Declined': 'Gambetto Danese Rifiutato',
  'Dresden Opening': 'Apertura di Dresda',
  'Duras Gambit': 'Gambetto Duras',
  'Dutch Defense': 'Difesa Olandese',
  'Döry Defense': 'Difesa Döry',
  // In Italian «Est-Indiana» is the King's Indian: this one, without c4, gets the plain adjective.
  'East Indian Defense': 'Difesa Indiana Orientale',
  'Elephant Gambit': 'Gambetto Elefante',
  'English Defense': 'Difesa Inglese',
  'English Opening': 'Partita Inglese',
  'English Orangutan': 'Orango Inglese',
  'Englund Gambit': 'Gambetto Englund',
  'Englund Gambit Declined': 'Gambetto Englund Rifiutato',
  Formation: 'Formazione',
  'Four Knights Game': 'Partita dei Quattro Cavalli',
  'French Defense': 'Difesa Francese',
  'Fried Fox Defense': 'Difesa Fried Fox',
  'Global Opening': 'Apertura Global',
  'Goldsmith Defense': 'Difesa Goldsmith',
  'Grob Opening': 'Apertura Grob',
  'Grünfeld Defense': 'Difesa Grünfeld',
  'Gunderam Defense': 'Difesa Gunderam',
  'Hippopotamus Defense': 'Difesa Ippopotamo',
  'Horwitz Defense': 'Difesa Horwitz',
  'Hungarian Opening': 'Apertura Ungherese',
  'Indian Defense': 'Difesa Indiana',
  'Irish Gambit': 'Gambetto Irlandese',
  'Italian Game': 'Partita Italiana',
  'Kangaroo Defense': 'Difesa Canguro',
  "King's Gambit": 'Gambetto di Re',
  "King's Gambit Accepted": 'Gambetto di Re Accettato',
  "King's Gambit Declined": 'Gambetto di Re Rifiutato',
  "King's Indian Attack": 'Attacco Est-Indiano',
  "King's Indian Attack, with Bf5": 'Attacco Est-Indiano, con Af5',
  "King's Indian Attack, with e6": 'Attacco Est-Indiano, con e6',
  "King's Indian Defense": 'Difesa Est-Indiana',
  "King's Knight Opening": 'Apertura di Cavallo di Re',
  "King's Pawn Game": 'Partita di Pedone di Re',
  "King's Pawn Opening": 'Apertura di Pedone di Re',
  'Kádas Opening': 'Apertura Kádas',
  'Lasker Simul Special': 'Speciale di Lasker in simultanea',
  'Latvian Gambit': 'Gambetto Lettone',
  'Latvian Gambit Accepted': 'Gambetto Lettone Accettato',
  'Lemming Defense': 'Difesa Lemming',
  'Lion Defense': 'Difesa del Leone',
  'London System': 'Sistema di Londra',
  'London System, with Bd3': 'Sistema di Londra, con Ad3',
  'London System, with Be2': 'Sistema di Londra, con Ae2',
  'Marienbad System': 'Sistema Marienbad',
  'Mexican Defense': 'Difesa Messicana',
  'Mieses Opening': 'Apertura Mieses',
  'Mikenas Defense': 'Difesa Mikenas',
  'Modern Defense': 'Difesa Moderna',
  'Montevideo Defense': 'Difesa Montevideo',
  'Neo-Grünfeld Defense': 'Difesa Neo-Grünfeld',
  'Nimzo-Indian Defense': 'Difesa Nimzo-Indiana',
  'Nimzo-Larsen Attack': 'Attacco Nimzo-Larsen',
  'Nimzowitsch Defense': 'Difesa Nimzowitsch',
  'Old Indian Defense': 'Difesa Vecchia Indiana',
  'Owen Defense': 'Difesa Owen',
  'Paleface Attack': 'Attacco Paleface',
  "Petrov's Defense": 'Difesa Russa',
  'Philidor Defense': 'Difesa Philidor',
  'Pirc Defense': 'Difesa Pirc',
  'Polish Defense': 'Difesa Polacca',
  'Polish Opening': 'Apertura Polacca',
  'Polish Opening, with d5': 'Apertura Polacca, con d5',
  'Ponziani Opening': 'Apertura Ponziani',
  'Portuguese Opening': 'Apertura Portoghese',
  "Pseudo Queen's Indian Defense": 'Pseudo Difesa Ovest-Indiana',
  'Pterodactyl Defense': 'Difesa Pterodattilo',
  "Queen's Gambit": 'Gambetto di Donna',
  "Queen's Gambit Accepted": 'Gambetto di Donna Accettato',
  "Queen's Gambit Declined": 'Gambetto di Donna Rifiutato',
  "Queen's Indian Accelerated": 'Ovest-Indiana Accelerata',
  "Queen's Indian Defense": 'Difesa Ovest-Indiana',
  "Queen's Indian Defense, with e3": 'Difesa Ovest-Indiana, con e3',
  "Queen's Indian Defense, with e3, Bb4+ Line": 'Difesa Ovest-Indiana, con e3 e Ab4+',
  "Queen's Pawn Game": 'Partita di Pedone di Donna',
  "Queen's Pawn, Mengarini Attack": 'Pedone di Donna, Attacco Mengarini',
  'Rapport-Jobava System': 'Sistema Rapport-Jobava',
  'Rapport-Jobava System, with e6': 'Sistema Rapport-Jobava, con e6',
  'Rat Defense': 'Difesa del Ratto',
  'Richter-Veresov Attack': 'Attacco Richter-Veresov',
  'Robatsch Defense': 'Difesa Robatsch',
  'Rubinstein Opening': 'Apertura Rubinstein',
  'Ruy Lopez': 'Partita Spagnola',
  'Réti Opening': 'Apertura Réti',
  'Saragossa Opening': 'Apertura Saragozza',
  'Scandinavian Defense': 'Difesa Scandinava',
  'Scotch Game': 'Partita Scozzese',
  'Semi-Slav Defense': 'Difesa Semi-Slava',
  'Semi-Slav Defense Accepted': 'Difesa Semi-Slava Accettata',
  'Sicilian Defense': 'Difesa Siciliana',
  'Slav Defense': 'Difesa Slava',
  'Slav Indian': 'Indiana Slava',
  'Sodium Attack': 'Attacco Sodio',
  'St. George Defense': 'Difesa San Giorgio',
  'Tarrasch Defense': 'Difesa Tarrasch',
  'Three Knights Opening': 'Apertura dei Tre Cavalli',
  'Torre Attack': 'Attacco Torre',
  'Trompowsky Attack': 'Attacco Trompowsky',
  'Valencia Opening': 'Apertura Valencia',
  'Van Geet Opening': 'Apertura Van Geet',
  "Van't Kruijs Opening": 'Apertura Van’t Kruijs',
  'Vienna Gambit, with Max Lange Defense': 'Gambetto Viennese, con la Difesa Max Lange',
  'Vienna Game': 'Partita Viennese',
  'Vulture Defense': 'Difesa dell’Avvoltoio',
  'Wade Defense': 'Difesa Wade',
  'Ware Defense': 'Difesa Ware',
  'Ware Opening': 'Apertura Ware',
  'Yusupov-Rubinstein System': 'Sistema Yusupov-Rubinstein',
  'Zaire Defense': 'Difesa Zaire',
  'Zukertort Defense': 'Difesa Zukertort',
  'Zukertort Opening': 'Apertura Zukertort',
};

/**
 * The variations Italian players call by an Italian name. A Lichess name
 * lists its parts with commas ("Najdorf Variation, English Attack"): each
 * part is looked up by itself, and one that is not here stays as it is.
 */
export const VARIATIONS: Readonly<Record<string, string>> = {
  'Main Line': 'Linea principale',
  'Classical Variation': 'Variante Classica',
  'Exchange Variation': 'Variante di Cambio',
  'Advance Variation': 'Variante di Spinta',
  Closed: 'Chiusa',
  Open: 'Aperta',
  'Closed Variation': 'Variante Chiusa',
  'Fianchetto Variation': 'Variante del Fianchetto',
  'Symmetrical Variation': 'Variante Simmetrica',
  'Modern Variation': 'Variante Moderna',
  'Winawer Variation': 'Variante Winawer',
  'Dragon Variation': 'Variante del Dragone',
  'Accelerated Dragon': 'Dragone Accelerato',
  'Najdorf Variation': 'Variante Najdorf',
  'Scheveningen Variation': 'Variante Scheveningen',
  'Taimanov Variation': 'Variante Taimanov',
  'Kan Variation': 'Variante Kan',
  'Paulsen Variation': 'Variante Paulsen',
  'Richter-Rauzer Variation': 'Variante Richter-Rauzer',
  'Alapin Variation': 'Variante Alapin',
  'Rubinstein Variation': 'Variante Rubinstein',
  'Tarrasch Variation': 'Variante Tarrasch',
  'Sämisch Variation': 'Variante Sämisch',
  'Steinitz Variation': 'Variante Steinitz',
  'Nimzowitsch Variation': 'Variante Nimzowitsch',
  'McCutcheon Variation': 'Variante McCutcheon',
  'Meran Variation': 'Variante di Merano',
  'Botvinnik Variation': 'Variante Botvinnik',
  'Tartakower Variation': 'Variante Tartakower',
  'Leningrad Variation': 'Variante di Leningrado',
  'Stonewall Variation': 'Variante Stonewall',
  'Poisoned Pawn Variation': 'Variante del Pedone Avvelenato',
  'Four Knights Variation': 'Variante dei Quattro Cavalli',
  'Three Knights Variation': 'Variante dei Tre Cavalli',
  'Two Knights Variation': 'Variante dei Due Cavalli',
  'Two Knights Defense': 'Difesa dei Due Cavalli',
  'Morphy Defense': 'Difesa Morphy',
  'Berlin Defense': 'Difesa Berlinese',
  'Orthodox Defense': 'Difesa Ortodossa',
  'Orthodox Variation': 'Variante Ortodossa',
  'Chigorin Defense': 'Difesa Chigorin',
  'Chigorin Variation': 'Variante Chigorin',
  'Classical Defense': 'Difesa Classica',
  'Steinitz Defense': 'Difesa Steinitz',
  'Modern Steinitz Defense': 'Difesa Steinitz Moderna',
  'Schliemann Defense': 'Difesa Schliemann',
  'Lasker Defense': 'Difesa Lasker',
  'Tarrasch Defense': 'Difesa Tarrasch',
  'Semi-Tarrasch Defense': 'Difesa Semi-Tarrasch',
  'Evans Gambit': 'Gambetto Evans',
  'Evans Gambit Declined': 'Gambetto Evans Rifiutato',
  'Giuoco Piano': 'Giuoco Piano',
  'Giuoco Pianissimo': 'Giuoco Pianissimo',
  'Scotch Gambit': 'Gambetto Scozzese',
  "Bishop's Gambit": 'Gambetto d’Alfiere',
  'Falkbeer Countergambit': 'Controgambetto Falkbeer',
  'Albin Countergambit': 'Controgambetto Albin',
  'Smith-Morra Gambit': 'Gambetto Smith-Morra',
  'Smith-Morra Gambit Accepted': 'Gambetto Smith-Morra Accettato',
  'Wing Gambit': 'Gambetto d’Ala',
  'Kieseritzky Gambit': 'Gambetto Kieseritzky',
  'Greco Gambit': 'Gambetto Greco',
  'Vienna Gambit': 'Gambetto Viennese',
  'Staunton Gambit': 'Gambetto Staunton',
  'Marshall Gambit': 'Gambetto Marshall',
  'Marshall Attack': 'Attacco Marshall',
  'Four Pawns Attack': 'Attacco dei Quattro Pedoni',
  'Yugoslav Attack': 'Attacco Jugoslavo',
  'Panov Attack': 'Attacco Panov',
  'Austrian Attack': 'Attacco Austriaco',
  'English Attack': 'Attacco Inglese',
  'Max Lange Attack': 'Attacco Max Lange',
  'Torre Attack': 'Attacco Torre',
  'Sozin Attack': 'Attacco Sozin',
  'Fried Liver Attack': 'Attacco Fegatello',
  'Maróczy Bind': 'Morsa Maróczy',
  'Colle System': 'Sistema Colle',
  'London System': 'Sistema di Londra',
  'Carlsbad Variation': 'Variante Carlsbad',
  'Breyer Variation': 'Variante Breyer',
  'Moscow Variation': 'Variante di Mosca',
  'Petrosian Variation': 'Variante Petrosian',
  'Averbakh Variation': 'Variante Averbakh',
  'Capablanca Variation': 'Variante Capablanca',
  'Alekhine Variation': 'Variante Alekhine',
  'Smyslov Variation': 'Variante Smyslov',
  'Keres Variation': 'Variante Keres',
  'Karpov Variation': 'Variante Karpov',
  'Russian Variation': 'Variante Russa',
};

/** The Italian name of a family; a family this table does not know keeps the name Lichess gives it. */
export const italianFamily = (family: string): string => FAMILIES[family] ?? family;

/**
 * A name as Lichess writes it ("Sicilian Defense: Najdorf Variation"), in
 * Italian where Italian has it: the family, and each part of the variation.
 */
export function italianOf(name: string): string {
  const at = name.indexOf(':');
  if (at < 0) return italianFamily(name.trim());
  const variation = name.slice(at + 1).trim();
  return variation === '' ? italianFamily(name.slice(0, at).trim()) : `${italianFamily(name.slice(0, at).trim())}: ${italianVariation(variation)}`;
}

/**
 * The parts that a rule would say badly, or that have no chess word to go
 * by: said as an Italian player would say them.
 */
const SAID: Readonly<Record<string, string>> = {
  'Double Fianchetto': 'Doppio Fianchetto',
  'Two Knights': 'Due Cavalli',
  'Three Knights': 'Tre Cavalli',
  "Queen's Knight": 'Cavallo di Donna',
  'Sicilian Two Knights': 'Siciliana dei Due Cavalli',
  'Old Benoni': 'Vecchia Benoni',
  'Old Sicilian': 'Vecchia Siciliana',
  'French Benoni': 'Benoni Francese',
  'Hyperaccelerated Dragon': 'Dragone Iperaccelerato',
  'Hungarian Dragon': 'Dragone Ungherese',
  'Chinese Dragon': 'Dragone Cinese',
  'Berlin Wall': 'Muro di Berlino',
  'Double Spanish': 'Doppia Spagnola',
  'Dubov Italian': 'Italiana Dubov',
  'Döry Indian': 'Indiana Döry',
  "King's English": 'Inglese di Re',
  'Delayed Exchange': 'Cambio Ritardato',
  'Central Exchange': 'Cambio Centrale',
  Exchange: 'Cambio',
  Advance: 'Spinta',
  Hedgehog: 'Riccio',
  Unpin: 'Schiodatura',
  'Metger Unpin': 'Schiodatura Metger',
  'Full Symmetry': 'Simmetria Completa',
  'Standard Development': 'Sviluppo Normale',
  'Endgame Offer': 'Offerta del Finale',
  'Correspondence Refutation': 'Confutazione per Corrispondenza',
  'Kingside Move Order': 'Ordine di Mosse sull’Ala di Re',
  'Accelerated Move Order': 'Ordine di Mosse Accelerato',
  'Anti-Qxd4 Move Order': 'Ordine di Mosse Anti-Qxd4',
  'Anti-Qxd4 Move Order Accepted': 'Ordine di Mosse Anti-Qxd4 Accettato',
  'Early b3': 'con b3 anticipata',
  'Sicilian Invitation': 'Invito alla Siciliana',
  'Pirc Invitation': 'Invito alla Pirc',
  'Slav Invitation': 'Invito alla Slava',
  'Bird Invitation': 'Invito alla Bird',
  "Queen's Gambit Invitation": 'Invito al Gambetto di Donna',
  "King's Gambit Reversed": 'Gambetto di Re a Colori Invertiti',
  "Fool's Mate": 'Matto dell’Imbecille',
  'Sea-Cadet Mate': 'Matto del Cadetto di Marina',
  "Blackmar's Second Gambit": 'Secondo Gambetto Blackmar',
  'Neo-Catalan': 'Neo-Catalana',
  'Neo-Catalan Declined': 'Neo-Catalana Rifiutata',
  'Extended Bishop Swap': 'Cambio degli Alfieri Allargato',
  'Rare Defenses': 'Difese Rare',
  'Early Deviations': 'Deviazioni Iniziali',
  'Double Grob': 'Doppio Grob',
  'Modern Pterodactyl': 'Pterodactyl Moderno',
  'Accelerated Gurgenidze': 'Gurgenidze Accelerata',
  'Fully Accepted Variation': 'Variante Pienamente Accettata',
  'Kling and Horwitz Counterattack': 'Contrattacco Kling e Horwitz',
  'Poisoned Pawn Accepted': 'Pedone Avvelenato Accettato',
  'Reversed Closed Sicilian': 'Siciliana Chiusa a Colori Invertiti',
  'Delayed .. Nc6': 'con .. Nc6 ritardata',
  'Double-Dutch Gambit': 'Gambetto Doppio Olandese',
  'Pseudo-Tarrasch Bishop Attack': 'Attacco d’Alfiere Pseudo-Tarrasch',
  'Queenside Storm Line': 'Linea dell’Assalto sull’Ala di Donna',
  "King's English Variation": 'Variante Inglese di Re',
  "Simagin's Lesser Variation": 'Variante Minore Simagin',
  "Simagin's Improved Variation": 'Variante Simagin Migliorata',
  'Bouncing Bishop Variation': 'Variante dell’Alfiere che Rimbalza',
  'Drunken Knight Variation': 'Variante del Cavallo Ubriaco',
  'Prickly Pawn Pass System': 'Sistema Prickly Pawn Pass',
  "King's Head Opening": 'Apertura King’s Head',
  "Beginner's Trap": 'Trappola del Principiante',
  // Lichess writes it so, to tell it from the other «Spassky System» of the same family.
  'Spassky System3': 'Sistema Spassky 3',
};

type Gender = 'm' | 'f' | 'fp';

/** The chess word a part ends with, in Italian, where it goes first: «Variante Najdorf». */
const HEADS: Readonly<Record<string, readonly [string, Gender]>> = {
  Variation: ['Variante', 'f'],
  Variations: ['Varianti', 'fp'],
  Gambit: ['Gambetto', 'm'],
  Defense: ['Difesa', 'f'],
  Attack: ['Attacco', 'm'],
  Line: ['Linea', 'f'],
  Sideline: ['Linea Secondaria', 'f'],
  System: ['Sistema', 'm'],
  Countergambit: ['Controgambetto', 'm'],
  Counterattack: ['Contrattacco', 'm'],
  Formation: ['Formazione', 'f'],
  Trap: ['Trappola', 'f'],
  Opening: ['Apertura', 'f'],
  Game: ['Partita', 'f'],
  Sacrifice: ['Sacrificio', 'm'],
  Invitation: ['Invito', 'm'],
  Transfer: ['Trasposizione', 'f'],
  Hybrid: ['Ibrido', 'm'],
  Fianchetto: ['Fianchetto', 'm'],
  Plan: ['Piano', 'm'],
  Break: ['Rottura', 'f'],
  Connection: ['Connessione', 'f'],
  Extension: ['Estensione', 'f'],
};

/** What may follow the chess word, or a name by itself: a gambit is accepted, a defence is deferred. */
const AFTER: Readonly<Record<string, readonly [string, string]>> = {
  Accepted: ['Accettato', 'Accettata'],
  Declined: ['Rifiutato', 'Rifiutata'],
  Deferred: ['Differito', 'Differita'],
  Reversed: ['a Colori Invertiti', 'a Colori Invertiti'],
};

/** The adjectives, masculine and feminine: in Italian they follow the name and agree with the chess word. */
const ADJECTIVES: Readonly<Record<string, readonly [string, string]>> = {
  Modern: ['Moderno', 'Moderna'],
  Classical: ['Classico', 'Classica'],
  Old: ['Antico', 'Antica'],
  Closed: ['Chiuso', 'Chiusa'],
  Open: ['Aperto', 'Aperta'],
  Accelerated: ['Accelerato', 'Accelerata'],
  Hyperaccelerated: ['Iperaccelerato', 'Iperaccelerata'],
  Delayed: ['Ritardato', 'Ritardata'],
  Deferred: ['Differito', 'Differita'],
  Improved: ['Migliorato', 'Migliorata'],
  Inverted: ['Invertito', 'Invertita'],
  Normal: ['Normale', 'Normale'],
  Central: ['Centrale', 'Centrale'],
  Symmetrical: ['Simmetrico', 'Simmetrica'],
  Symmetric: ['Simmetrico', 'Simmetrica'],
  Traditional: ['Tradizionale', 'Tradizionale'],
  Double: ['Doppio', 'Doppia'],
  Western: ['Occidentale', 'Occidentale'],
  Eastern: ['Orientale', 'Orientale'],
  Quiet: ['Tranquillo', 'Tranquilla'],
  Flexible: ['Flessibile', 'Flessibile'],
  New: ['Nuovo', 'Nuova'],
  Positional: ['Posizionale', 'Posizionale'],
  Defensive: ['Difensivo', 'Difensiva'],
  Original: ['Originale', 'Originale'],
  Immediate: ['Immediato', 'Immediata'],
  Orthodox: ['Ortodosso', 'Ortodossa'],
  Accepted: ['Accettato', 'Accettata'],
  Declined: ['Rifiutato', 'Rifiutata'],
  // In Italian the King's Indian is «Est-Indiana» and the Queen's Indian «Ovest-Indiana».
  "King's Indian": ['Est-Indiano', 'Est-Indiana'],
  "Queen's Indian": ['Ovest-Indiano', 'Ovest-Indiana'],
  Russian: ['Russo', 'Russa'],
  Dutch: ['Olandese', 'Olandese'],
  Spanish: ['Spagnolo', 'Spagnola'],
  Polish: ['Polacco', 'Polacca'],
  Hungarian: ['Ungherese', 'Ungherese'],
  Norwegian: ['Norvegese', 'Norvegese'],
  Czech: ['Ceco', 'Ceca'],
  Swiss: ['Svizzero', 'Svizzera'],
  Austrian: ['Austriaco', 'Austriaca'],
  Yugoslav: ['Jugoslavo', 'Jugoslava'],
  English: ['Inglese', 'Inglese'],
  French: ['Francese', 'Francese'],
  Scandinavian: ['Scandinavo', 'Scandinava'],
  Indian: ['Indiano', 'Indiana'],
  Italian: ['Italiano', 'Italiana'],
  German: ['Tedesco', 'Tedesca'],
  Danish: ['Danese', 'Danese'],
  Scotch: ['Scozzese', 'Scozzese'],
  American: ['Americano', 'Americana'],
  Argentine: ['Argentino', 'Argentina'],
  Ukrainian: ['Ucraino', 'Ucraina'],
  Chinese: ['Cinese', 'Cinese'],
  Mexican: ['Messicano', 'Messicana'],
  Finnish: ['Finlandese', 'Finlandese'],
  Romanian: ['Rumeno', 'Rumena'],
  Portuguese: ['Portoghese', 'Portoghese'],
  Lithuanian: ['Lituano', 'Lituana'],
  Baltic: ['Baltico', 'Baltica'],
  Siberian: ['Siberiano', 'Siberiana'],
  Icelandic: ['Islandese', 'Islandese'],
  Valencian: ['Valenciano', 'Valenciana'],
  Sicilian: ['Siciliano', 'Siciliana'],
  Catalan: ['Catalano', 'Catalana'],
  Slav: ['Slavo', 'Slava'],
  Vienna: ['Viennese', 'Viennese'],
  Berlin: ['Berlinese', 'Berlinese'],
};

/** What the chess word is about: it follows it with its preposition, «Attacco dei Due Pedoni». */
const ABOUT: Readonly<Record<string, string>> = {
  'Two Pawns': 'dei Due Pedoni',
  'Three Pawns': 'dei Tre Pedoni',
  'Four Pawns': 'dei Quattro Pedoni',
  'Two Knights': 'dei Due Cavalli',
  'Three Knights': 'dei Tre Cavalli',
  'Four Knights': 'dei Quattro Cavalli',
  "King's Knight": 'del Cavallo di Re',
  "King's Knight's": 'del Cavallo di Re',
  'Three Pawn': 'dei Tre Pedoni',
  'Six Pawns': 'dei Sei Pedoni',
  Knights: 'dei Cavalli',
  'Pawn Push': 'della Spinta di Pedone',
  'Pawn Storm': 'dell’Assalto di Pedoni',
  'Pawn Center': 'del Centro di Pedoni',
  'Pawn Return': 'del Pedone Restituito',
  'Pawn Grab': 'della Presa del Pedone',
  'Bishop Check': 'dello Scacco d’Alfiere',
  "Knight's Tour": 'del Giro del Cavallo',
  "Queen's Knight": 'del Cavallo di Donna',
  "King's Bishop": 'dell’Alfiere di Re',
  "Queen's Bishop": 'dell’Alfiere di Donna',
  "King's Pawn": 'del Pedone di Re',
  "Queen's Pawn": 'del Pedone di Donna',
  "King's": 'di Re',
  "Queen's": 'di Donna',
  "Bishop's": 'd’Alfiere',
  "Knight's": 'di Cavallo',
  Wing: 'd’Ala',
  Center: 'del Centro',
  Exchange: 'di Cambio',
  Advance: 'di Spinta',
  Fianchetto: 'del Fianchetto',
  Pawn: 'del Pedone',
  Knight: 'del Cavallo',
  Bishop: 'dell’Alfiere',
  Queen: 'della Donna',
  King: 'del Re',
  Rook: 'della Torre',
  Rooks: 'delle Torri',
  'Poisoned Pawn': 'del Pedone Avvelenato',
  'Double Pawn': 'di Due Pedoni',
  Hedgehog: 'del Riccio',
  Dragon: 'del Dragone',
  Kingside: 'sull’Ala di Re',
  Queenside: 'sull’Ala di Donna',
  Main: 'Principale',
  Pin: 'dell’Inchiodatura',
  Retreat: 'della Ritirata',
  Castling: 'dell’Arrocco',
  Check: 'dello Scacco',
  London: 'di Londra',
  Leningrad: 'di Leningrado',
  Moscow: 'di Mosca',
  Paris: 'di Parigi',
  Meran: 'di Merano',
  Warsaw: 'di Varsavia',
  Venice: 'di Venezia',
  Zurich: 'di Zurigo',
  Stockholm: 'di Stoccolma',
  Cologne: 'di Colonia',
  Lisbon: 'di Lisbona',
  Brussels: 'di Bruxelles',
  Edinburgh: 'di Edimburgo',
};

const agreed = (adjective: readonly [string, string], gender: Gender): string => {
  const [masculine, feminine] = adjective;
  if (gender === 'm') return masculine;
  if (gender === 'f') return feminine;
  return feminine.endsWith('a') ? `${feminine.slice(0, -1)}e` : feminine.endsWith('e') ? `${feminine.slice(0, -1)}i` : feminine;
};

/** An adjective, also behind a prefix («Semi-Slav», «Franco-Sicilian»): the prefix stays, the adjective agrees. */
function adjective(word: string, gender: Gender): string | null {
  const known = ADJECTIVES[word];
  if (known) return agreed(known, gender);
  const at = word.lastIndexOf('-');
  const last = at < 0 ? undefined : ADJECTIVES[word.slice(at + 1)];
  return last ? `${word.slice(0, at + 1)}${agreed(last, gender)}` : null;
}

/**
 * A part of a name by its shape. English puts the chess word last («Two
 * Pawns Attack», «Modern Steinitz Defense», «Smith-Morra Gambit Accepted»):
 * Italian puts it first, then the name, which stays as it is, then the
 * adjectives, agreed. A part without a chess word is an adjective by itself
 * («Closed», of the variation), a name said with «Reversed» or «Accepted»,
 * or a name: that one is returned as it is.
 */
function byShape(part: string): string {
  const words = part.split(' ');
  let at = -1;
  for (let i = words.length - 1; i >= 0 && at < 0; i--) if (HEADS[words[i]!]) at = i;
  const tail = words.slice(at + 1);
  if (at < 0) {
    if (words.length === 1) return adjective(part, 'f') ?? part;
    // «Reversed Grünfeld», «Steinitz Deferred», «Smith-Morra Declined»: a name, and what is said of it.
    const first = AFTER[words[0]!];
    const last = AFTER[words.at(-1)!];
    if (first && words[0] === 'Reversed') return `${byShape(words.slice(1).join(' '))} ${first[0]}`;
    if (last) return `${byShape(words.slice(0, -1).join(' '))} ${words.at(-1) === 'Deferred' ? last[1] : last[0]}`;
    return part;
  }
  if (tail.some((word) => !AFTER[word])) return part;
  const [word, gender] = HEADS[words[at]!]!;
  let head = word;
  const body = words.slice(0, at);
  // «Reversed Chigorin Defense»: said at the end, as when English says it last.
  if (body.length > 1 && body[0] === 'Reversed') tail.push(body.shift()!);
  const known = (): boolean => ABOUT[body.join(' ')] !== undefined || ADJECTIVES[body.join(' ')] !== undefined;
  const after: string[] = [];
  const about: string[] = [];
  // The adjectives around the name go behind it: «Modern Steinitz Defense», «Difesa Steinitz Moderna».
  while (body.length > 1 && !known()) {
    const lead = adjective(body[0]!, gender);
    if (!lead) break;
    after.push(lead);
    body.shift();
  }
  while (body.length > 1 && !known()) {
    const last = body.at(-1)!;
    // «Kunin Double Gambit» is a double gambit, «Makogonov Exchange Variation» an exchange variation, of that name.
    if (last === 'Double') head = `${agreed(ADJECTIVES.Double!, gender)} ${head}`;
    else if (last === 'Exchange' || last === 'Advance' || last === 'Main' || last === 'Fianchetto') about.push(ABOUT[last]!);
    else {
      const trail = adjective(last, gender);
      if (!trail) break;
      after.push(trail);
    }
    body.pop();
  }
  const name = body.join(' ');
  // A player's name with the English possessive is said with «di»: «Bird's Attack», «Attacco di Bird».
  const plain = body.length === 1 && !ABOUT[name] && name.endsWith("'s") ? `di ${name.slice(0, -2)}` : name;
  const said = name === '' ? [] : [ABOUT[name] ?? adjective(name, gender) ?? (HEADS[body.at(-1)!] ? byShape(name) : plain)];
  return [head, ...about, ...said, ...after, ...tail.map((each) => AFTER[each]![gender === 'm' ? 0 : 1])].join(' ');
}

/** The name of a variation, each of its parts in Italian: by name where Italian has one, otherwise by its shape. */
export const italianVariation = (variation: string): string =>
  variation
    .split(',')
    .map((part) => part.trim())
    .map((part) => movesInItalian(VARIATIONS[part] ?? SAID[part] ?? byShape(part)))
    .join(', ');

/** A move inside a name Lichess gives: a piece letter before a square, never a letter inside a word. */
const MOVE_IN_NAME = /(?<![A-Za-zÀ-ÿ])[NBRQK][a-h]?[1-8]?x?[a-h][1-8](?![A-Za-z])/g;

/**
 * A part that stays in English may still carry a move ("with Nc3", "Modern Bc4 Variation",
 * "Anti-Qxd4 Move Order"): the move is written as everywhere else, C A T D R, and «with … and …»
 * around moves is said in Italian. Nothing else of the name is touched.
 */
export const movesInItalian = (part: string): string =>
  part
    .replace(/^with(?=\s+(?:\.\.\s*)?[a-hNBRQK])/, 'con')
    .replace(/(?<=[a-h][1-8]\+?) and (?=[a-hNBRQK])/g, ' e ')
    .replace(MOVE_IN_NAME, (move) => toItalian(move));
