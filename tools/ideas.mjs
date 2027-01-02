/**
 * The ideas of the openings, from what was written by hand to what the app
 * reads. The texts are written in batches, each sentence with the passages
 * of its sources (`evidence`); this tool gathers them:
 *
 *   node tools/ideas.mjs batch-1.json batch-2.json …
 *
 * writes `src/openings/data/ideas.json` (what the app loads), `evidence.json`
 * (the passages, which the app does not load) and `FONTI.md` (both, to be
 * read). Without arguments it writes the three again from the first two.
 * It adds nothing of its own: a family that is in no batch is in no file.
 *
 * A typical mistake that Stockfish did not confirm (`rejected` in
 * `traps.json`, written by `tools/traps.mjs`) is left out of what the app
 * reads, here: so the order is this tool, then that one, then this again.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = new URL('../src/openings/data/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8'));
const write = (name, value) => writeFileSync(new URL(name, DATA), typeof value === 'string' ? value : `${JSON.stringify(value, null, 1)}\n`);

/** The courses that are not one family of the catalogue: their line and where their variations are. */
const OWN = { 'Open Game': { title: 'Risposta classica 1… e5', ucis: ['e2e4', 'e7e5'], family: "King's Pawn Game" } };

const catalogue = read('catalogue.json');
const most = new Map();
for (const [, name, , games] of catalogue.o) {
  const family = name.split(':')[0].trim();
  most.set(family, Math.max(most.get(family) ?? -1, games ?? 0));
}
const byGames = (a, b) => (most.get(b) ?? -1) - (most.get(a) ?? -1) || (a < b ? -1 : 1);

/** What Stockfish found in each mistake, where it has been asked (`tools/traps.mjs`). */
let checked = { traps: {}, rejected: {} };
try {
  checked = read('traps.json');
} catch {
  // Not asked yet.
}
const keyOf = (trap) => [trap.line, trap.wrong, trap.punish, trap.right ?? ''].join(' | ');
/** An idea without the mistake Stockfish did not confirm, and without the moves only that mistake cited. */
function confirmed(name, idea, quotes) {
  const trap = idea.trap;
  if (!trap || checked.rejected?.[name]?.key !== keyOf(trap)) return idea;
  const { trap: _dropped, ...rest } = idea;
  delete quotes.trap;
  const text = `${rest.gist} ${rest.white} ${rest.black}`;
  return { ...rest, moves: rest.moves.filter((move) => text.includes(move.say)) };
}

let ideas;
let evidence;
if (process.argv.length > 2) {
  const families = {};
  const courses = {};
  evidence = {};
  for (const path of process.argv.slice(2)) {
    const batch = JSON.parse(readFileSync(path, 'utf8'));
    for (const [name, entry] of Object.entries(batch.families ?? {})) {
      const { evidence: quotes, side, gist, brief, white, black, word, trap, moves, sources } = entry;
      evidence[name] = { ...quotes };
      const idea = confirmed(name, { side, gist, ...(brief ? { brief } : {}), white, black, ...(word ? { word } : {}), ...(trap ? { trap } : {}), moves, sources }, evidence[name]);
      if (OWN[name]) courses[name] = { ...OWN[name], ...idea };
      else if (most.has(name)) families[name] = idea;
      else throw new Error(`${name}: not a family of the catalogue`);
    }
  }
  const sorted = (object) => Object.fromEntries(Object.keys(object).sort(byGames).map((name) => [name, object[name]]));
  ideas = {
    from: 'Wikibooks, Chess Opening Theory, and Wikipedia (CC BY-SA 4.0): see FONTI.md',
    read: new Date().toISOString().slice(0, 7),
    families: sorted(families),
    courses,
  };
  evidence = sorted(evidence);
  write('ideas.json', ideas);
  write('evidence.json', evidence);
} else {
  ideas = read('ideas.json');
  evidence = read('evidence.json');
  for (const part of [ideas.families, ideas.courses]) for (const name of Object.keys(part)) part[name] = confirmed(name, part[name], evidence[name] ?? {});
  write('ideas.json', ideas);
  write('evidence.json', evidence);
}

const all = { ...ideas.families, ...ideas.courses };
const lines = [
  '# Le idee delle aperture: da dove vengono',
  '',
  'I testi di `ideas.json` (in una frase, che cosa vuole il Bianco, che cosa vuole il Nero, la parola, l’errore tipico) sono scritti a mano, in italiano,',
  `a partire dalle pagine elencate qui sotto, lette nel mese ${ideas.read}. Sotto ogni frase c’è il passo che la sostiene, nella lingua della fonte.`,
  'Una frase senza fonte non c’è: dove le fonti non descrivono un errore tipico con le sue mosse, l’errore manca, e con lui il passo «L’errore da punire».',
  'Le mosse citate sono verificate da `src/openings/ideas.test.ts`, che le rigioca una per una; ogni errore tipico è stato fatto guardare anche a Stockfish',
  '(`tools/traps.mjs`): la mossa detta sbagliata deve perdere davvero e la punizione deve funzionare.',
  '',
  'Fonti: Wikibooks, *Chess Opening Theory* (CC BY-SA 4.0) e Wikipedia in inglese e in italiano (CC BY-SA 4.0).',
  '',
  '## La parola',
  '',
  'Sotto il nome di un’apertura, in Esplora, c’è una parola sola. Viene da ciò che la fonte dice, con questi criteri:',
  '',
  '- **Solida**: la fonte la dice solida, sana, sicura, affidabile, difficile da scardinare.',
  '- **Vivace**: la fonte la dice tagliente, tattica, aggressiva, dinamica, a doppio taglio, complicata, rischiosa.',
  '- **Classica**: la fonte la dice classica, tra le più antiche, o fedele ai principi classici (centro e sviluppo rapido).',
  '- **Diretta**: la fonte la dice diretta, semplice, lineare, forzante, o che apre il centro o attacca subito.',
  '',
  'Dove nessuna delle quattro è sostenuta da un passo, la parola non c’è.',
  '',
];
const quotes = (name, key) => (evidence[name]?.[key] ?? []).map((quote) => `- «${quote.quote.replace(/\s+/g, ' ').trim()}» — <${quote.url}>`);
for (const [name, idea] of Object.entries(all)) {
  lines.push(`## ${name}`, '');
  const part = (title, text, key) => lines.push(`**${title}** ${text}`, '', ...quotes(name, key), '');
  part('In una frase.', idea.gist, 'gist');
  if (idea.brief) lines.push(`**In breve** (la stessa frase accorciata, per le aperture consigliate per iniziare; stessi passi). ${idea.brief}`, '');
  part('Il Bianco.', idea.white, 'white');
  part('Il Nero.', idea.black, 'black');
  if (idea.word) part('La parola.', idea.word, 'word');
  if (idea.trap) {
    part('L’errore tipico.', idea.trap.say, 'trap');
    const found = checked.traps?.[name];
    if (found) lines.push(`- Stockfish (${checked.engine}, ${checked.nodes.toLocaleString('it-IT')} nodi per posizione): ${found.said}`, '');
  }
}
const dropped = Object.entries(checked.rejected ?? {});
if (dropped.length > 0) {
  lines.push('## Errori tipici tolti', '', 'Le fonti li descrivono, ma Stockfish non li conferma con la misura dell’app (la mossa sbagliata deve perdere almeno 10 punti di probabilità di vittoria su 100,', 'ogni mossa della punizione deve restare entro 5 dalla migliore): nell’app non ci sono, e a quelle aperture manca il passo «L’errore da punire».', '');
  for (const [name, found] of dropped) lines.push(`- **${name}** (${found.key.split(' | ').slice(0, 3).join(' · ')}): ${found.said}`);
  lines.push('');
}
const without = [...most.keys()].filter((name) => !ideas.families[name]).sort();
if (without.length > 0) lines.push('## Famiglie senza testo', '', `Per queste ${without.length} famiglie del catalogo nessuna delle fonti dice a che cosa serve la mossa che le definisce: non hanno testo, e il loro percorso ha solo i passi che si ricavano dalle mosse.`, '', ...without.map((name) => `- ${name}`), '');
write('FONTI.md', `${lines.join('\n').trimEnd()}\n`);
console.log(`${Object.keys(ideas.families).length} families, ${Object.keys(ideas.courses).length} courses of their own; ${Object.values(all).filter((idea) => idea.trap).length} with a mistake, ${Object.values(all).filter((idea) => idea.word).length} with a word.`);
