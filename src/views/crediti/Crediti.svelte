<script lang="ts">
  import { PIECE_SET_IDS, PIECE_SETS } from '../../board/pieces';
  import { hrefFor } from '../../ui/route';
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
    { what: 'Svelte', who: 'Autori di Svelte', license: 'MIT', link: 'https://svelte.dev', note: 'Interfaccia.' },
    {
      what: 'Mona Sans',
      who: 'The Mona Sans Project Authors',
      license: 'SIL Open Font License 1.1',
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
</script>

<section class="zone right legacy credits" aria-labelledby="credits-title" in:zoneIn out:zoneOut>
  <header>
    <h2 class="title" id="credits-title">Crediti</h2>
    <p class="lead">
      Scacchi è software libero, distribuito con licenza GNU GPL versione 3 o successiva. Non è affiliato a Lichess.
    </p>
    <div class="actions">
      <a class="button" href="https://github.com/sciassa/scacchi" rel="noreferrer">Codice sorgente</a>
      <a class="button" href="https://www.gnu.org/licenses/gpl-3.0.html" rel="noreferrer">Testo della licenza</a>
      <a class="button" href={hrefFor('aspetto')}>Torna ad Aspetto</a>
    </div>
  </header>

  {#snippet table(title: string, rows: readonly Credit[])}
    <div class="group">
      <h2>{title}</h2>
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

  {@render table('Pezzi', PIECES)}
  {@render table('Software e carattere', SOFTWARE)}

  <div class="group">
    <h2>Dati</h2>
    <p class="soft text">
      I file dei pezzi provengono dalla repository di Lichess (lichess-org/lila), che ne elenca le licenze. La partita, i
      puzzle e le statistiche di apertura della modalità demo sono dati di esempio: partite storiche di pubblico dominio
      e conteggi tratti dal database dei maestri di Lichess.
    </p>
  </div>
</section>

<style>
  .credits {
    display: grid;
    align-content: start;
    gap: var(--s6);
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: #3a414b transparent;
  }
  header {
    display: grid;
    gap: 14px;
  }
  .lead {
    max-width: 60ch;
    font-size: 1.1em;
    text-wrap: pretty;
  }
  h2 {
    margin-bottom: 10px;
    font-size: 1.08em;
    font-weight: 600;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2px 24px;
    padding: 12px 0;
    border-top: 1px solid var(--line);
  }
  .what {
    font-weight: 600;
  }
  .text {
    max-width: 70ch;
    text-wrap: pretty;
  }
  /* Sized on the zone, not on the window: the board beside it never shrinks. */
  @container (min-width: 640px) {
    li {
      grid-template-columns: 12em minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.6fr);
      align-items: baseline;
    }
  }
</style>
