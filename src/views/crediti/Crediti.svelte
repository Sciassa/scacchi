<script lang="ts">
  import { more } from '../../ui/more';
  import { PIECE_SET_IDS, PIECE_SETS } from '../../board/pieces';
  import Icon from '../../ui/Icon.svelte';
  import { showLight } from '../../ui/light.svelte';
  import { hrefFor } from '../../ui/route';
  import { stage } from '../../ui/stage.svelte';
  import { zoneIn, zoneOut } from '../../ui/transitions';

  interface Credit {
    readonly what: string;
    readonly who: string;
    readonly license: string;
    readonly link?: string;
    readonly note?: string;
  }

  const SOFTWARE: readonly Credit[] = [
    {
      what: 'chessops',
      who: 'Niklas Fiekas',
      license: 'GPL 3.0 o successiva',
      link: 'https://github.com/niklasf/chessops',
      note: 'Regole, FEN, PGN e notazione.',
    },
    {
      what: 'Stockfish 19',
      who: 'Autori di Stockfish, Nathan Rugg e Chess.com',
      license: 'GPL 3.0',
      link: 'https://github.com/nmrugg/stockfish.js',
      note: 'Analizza le partite finite, qui. Senza modifiche: il link porta al codice sorgente.',
    },
    { what: 'Svelte', who: 'Autori di Svelte', license: 'MIT', link: 'https://svelte.dev', note: 'Interfaccia.' },
    {
      what: 'Mona Sans',
      who: 'The Mona Sans Project Authors',
      license: 'SIL OFL 1.1',
      link: 'https://github.com/github/mona-sans',
      note: 'Il carattere di tutta l’app, in tre larghezze.',
    },
    {
      what: 'Phosphor Icons',
      who: 'Phosphor Icons',
      license: 'MIT',
      link: 'https://phosphoricons.com',
      note: 'Le icone.',
    },
  ];

  const PIECES: readonly Credit[] = PIECE_SET_IDS.map((id) => {
    const set = PIECE_SETS[id];
    return {
      what: set.name,
      who: set.author,
      license: set.license,
      ...(set.source ? { link: set.source } : {}),
      note: id === 'merida' ? 'Colori modificati: toni crema e nero sfumato.' : 'Invariati.',
    };
  });

  /** The drawings are never changed: the colours chosen in Aspetto are put on them by the app, and the licences ask to say so. */
  const ADAPTED = 'Con altri colori scelti in Aspetto: colori adattati, forme invariate.';

  $effect(() => showLight({ type: 'ambient' }));
  // Nothing can be played here: the board only keeps the place company.
  $effect(() => stage.board?.host.setAttribute('aria-label', 'Scacchiera'));
</script>

<section class="zone right credits" aria-labelledby="credits-title" in:zoneIn out:zoneOut {@attach more}>
  <header>
    <h2 id="credits-title">Software libero.</h2>
    <p class="lead">
      Scacchi è distribuito con licenza GNU GPL versione 3 o successiva. Non è affiliato a Lichess.
    </p>
    <div class="links">
      <a class="quiet" href="https://github.com/sciassa/scacchi" rel="noreferrer">
        <Icon name="arrow-up-right" />Codice sorgente
      </a>
      <a class="quiet" href="https://www.gnu.org/licenses/gpl-3.0.html" rel="noreferrer">
        <Icon name="arrow-up-right" />Testo della licenza
      </a>
      <a class="quiet" href={hrefFor('aspetto')}><Icon name="palette" />Torna ad Aspetto</a>
    </div>
  </header>

  {#snippet table(title: string, rows: readonly Credit[], after = '')}
    <div class="group">
      <div class="head">
        <h3>{title}</h3>
        {#if after}<p class="soft after">{after}</p>{/if}
      </div>
      <ul>
        {#each rows as row (row.what)}
          <li>
            <span class="what">
              {#if row.link}<a href={row.link} rel="noreferrer">{row.what}</a>{:else}{row.what}{/if}
            </span>
            <span>{row.who}</span>
            <span class="soft">{row.license}</span>
            {#if row.note}<span class="soft note">{row.note}</span>{/if}
          </li>
        {/each}
      </ul>
    </div>
  {/snippet}

  <div class="groups">
    {@render table('Pezzi', PIECES, ADAPTED)}
    {@render table('Software, carattere e icone', SOFTWARE)}
  </div>

  <div class="group data">
    <h3>Dati</h3>
    <p class="soft text">
      Partite, puzzle, aperture, finali e trasmissioni sono di Lichess. L’analisi di una partita è quella di
      Lichess quando c’è; altrimenti la fa Stockfish nel tuo browser, a partita finita, con le formule di Lichess. Il token di
      accesso resta in questo browser e va solo a Lichess. I pezzi vengono dalla repository di Lichess, tranne Novecento. Il
      catalogo delle aperture è <a href="https://github.com/lichess-org/chess-openings" rel="noreferrer">chess-openings</a> di
      Lichess (CC0).
    </p>
    <p class="soft text">
      La demo usa risposte vere di Lichess, registrate una volta: partite e puzzle dal suo database aperto (CC0) con i
      nomi sostituiti, aperture dei maestri, finali, un turno di una trasmissione. D’esempio sono solo i numeri di «il mio
      livello» e il riepilogo dei puzzle. La partita di prova è Morphy, Parigi 1858. Le idee delle aperture sono riscritte da
      <a href="https://en.wikibooks.org/wiki/Chess_Opening_Theory" rel="noreferrer">Chess Opening Theory</a> di Wikibooks e da
      Wikipedia (CC BY-SA 4.0).
    </p>
  </div>
</section>

<style>
  .credits {
    gap: 2.3rem;
    padding-left: calc(var(--gutter-right) * 1.3);
    overflow-y: auto;
    scrollbar-width: none;
  }
  /* One large sentence says what matters; the lists are quiet. */
  h2 {
    font-size: clamp(2.2rem, 100cqw / 13, 4.4rem);
    font-weight: 700;
    line-height: 1;
  }
  .lead {
    max-width: 44ch;
    margin-top: 1.1rem;
    font-size: 1.32rem;
    text-wrap: pretty;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 2.2rem;
    margin-top: 0.8rem;
  }
  .groups {
    display: grid;
    gap: 2.6rem 3.4rem;
  }
  h3 {
    margin-bottom: 0.7rem;
    font-size: 1.35rem;
    font-weight: 640;
    font-stretch: 108%;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.1rem 1.4rem;
    padding: 0.65rem 0;
    border-top: 1px solid var(--line);
  }
  li:last-child {
    border-bottom: 1px solid var(--line);
  }
  .what {
    font-weight: 620;
  }
  /* What is true of the whole list, said once beside its name. */
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 1.2rem;
  }
  .after {
    margin: 0 0 0.7rem;
    font-size: var(--small);
  }
  .text {
    max-width: 96ch;
    text-wrap: pretty;
  }
  .data {
    display: grid;
    gap: var(--s2) 3.4rem;
  }
  .data h3 {
    margin-bottom: 0;
  }
  /* Sized on the zone, not on the window: the board beside it never shrinks. */
  @container (min-width: 30rem) {
    li {
      grid-template-columns: 11.5rem minmax(0, 1fr);
    }
  }
  @container (min-width: 66rem) {
    .groups,
    .data {
      grid-template-columns: 1fr 1fr;
      align-items: start;
    }
    .data h3 {
      grid-column: 1 / -1;
    }
  }
  :global(.narrow-layout) .credits {
    overflow: visible;
    padding-left: 1.1rem;
  }
</style>
