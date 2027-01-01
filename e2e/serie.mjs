/**
 * Le serie nel browser, in un posto solo: le legge `npm run e2e` (una dopo l'altra) e le legge
 * la CI, che ne fa un lavoro ciascuna e le esegue tutte insieme. In fila durano più di un'ora e
 * mezza; insieme, quanto la più lunga: circa un quarto d'ora.
 *
 *   npm run build && node e2e/serie.mjs            tutte, una dopo l'altra, fino alla prima che fallisce
 *   node e2e/serie.mjs aperture                    una sola, per nome
 *   node e2e/serie.mjs --elenco                    i nomi, come li vuole la `matrix` della CI
 *
 * Una serie nuova si aggiunge qui e basta: la CI la prende da sola.
 */
import { spawnSync } from 'node:child_process';

/** Le misure delle finestre in tre parti: da sola quella serie dura mezz'ora. */
const WINDOWS = 3;

export const SERIES = [
  { name: 'run', file: 'e2e/run.mjs' },
  { name: 'lichess', file: 'e2e/lichess.mjs' },
  { name: 'partita', file: 'e2e/partita.mjs' },
  { name: 'rivedi', file: 'e2e/rivedi.mjs' },
  { name: 'allenati', file: 'e2e/allenati.mjs' },
  { name: 'aperture', file: 'e2e/aperture.mjs' },
  { name: 'osserva', file: 'e2e/osserva.mjs' },
  { name: 'cerchio', file: 'e2e/cerchio.mjs' },
  { name: 'frecce', file: 'e2e/frecce.mjs' },
  { name: 'analisi', file: 'e2e/analisi.mjs' },
  { name: 'motore', file: 'e2e/motore.mjs' },
  { name: 'pulsanti', file: 'e2e/pulsanti.mjs' },
  { name: 'motore-completo', file: 'e2e/motore.mjs', env: { EDITION: 'full' } },
  ...Array.from({ length: WINDOWS }, (_, i) => ({ name: `finestre-${i + 1}`, file: 'e2e/controllo-finestre.mjs', args: [`${i + 1}/${WINDOWS}`] })),
];

const run = (serie) => spawnSync(process.execPath, [serie.file, ...(serie.args ?? [])], { stdio: 'inherit', env: { ...process.env, ...serie.env } }).status ?? 1;

if (process.argv[1]?.endsWith('serie.mjs')) {
  const [asked] = process.argv.slice(2);
  if (asked === '--elenco') {
    console.log(JSON.stringify({ serie: SERIES.map((serie) => serie.name) }));
  } else {
    const chosen = asked ? SERIES.filter((serie) => serie.name === asked) : SERIES;
    if (chosen.length === 0) {
      console.error(`Nessuna serie si chiama «${asked}». Ci sono: ${SERIES.map((serie) => serie.name).join(', ')}.`);
      process.exit(2);
    }
    for (const serie of chosen) {
      const began = Date.now();
      const status = run(serie);
      console.log(`\n[${serie.name}] ${status === 0 ? 'passata' : 'FALLITA'} in ${Math.round((Date.now() - began) / 1000)} s`);
      if (status !== 0) process.exit(status);
    }
  }
}
