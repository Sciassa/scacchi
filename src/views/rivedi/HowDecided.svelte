<script lang="ts">
  /*
   * «Come si decide?»: the scale the labels of a move come from, in plain
   * words. The numbers are read from `engine/judge.ts`, so the sheet says
   * what the code does.
   */
  import { EXCELLENT_WITHIN, SCALE } from '../../engine/judge';
  import { more } from '../../ui/more';

  let { open = $bindable(false) }: { open: boolean } = $props();
  let dialog: HTMLDialogElement;

  const from = (grade: string): number => SCALE.find(([, name]) => name === grade)![0];
  const [blunder, mistake, inacc] = [from('blunder'), from('mistake'), from('inacc')];
  const ROWS: readonly { name: string; when: string }[] = [
    { name: 'Ottima', when: `fino a ${EXCELLENT_WITHIN} punti persi` },
    { name: 'Buona', when: `da ${EXCELLENT_WITHIN} a ${inacc}` },
    { name: 'Imprecisione', when: `da ${inacc} a ${mistake}` },
    { name: 'Errore', when: `da ${mistake} a ${blunder}` },
    { name: 'Errore grave', when: `${blunder} o più` },
  ];

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  class="sheet"
  bind:this={dialog}
  aria-labelledby="decided-title"
  oncancel={() => (open = false)}
  onclose={() => {
    if (!dialog.open) open = false;
  }}
  onclick={(e) => {
    if (e.target === dialog) open = false;
  }}
>
  <div class="box">
    <h2 id="decided-title">Come si decide</h2>
    <div class="body" {@attach more}>
    <p>Ogni posizione ha una probabilità di vittoria, da 0 a 100, che viene dalla valutazione dell’analisi. Una mossa si giudica da quanti punti di quella probabilità fa perdere.</p>
    <dl>
      {#each ROWS as row (row.name)}
        <div><dt>{row.name}</dt><dd>{row.when}</dd></div>
      {/each}
    </dl>
    <p class="soft">La prima scelta del motore non riceve mai un giudizio negativo. «Da manuale» sono le mosse dell’inizio, finché la posizione è tra le aperture con un nome. Geniale e Grande mossa li dà Stockfish.</p>
    <p class="soft">Lo stesso conto sul sito di Lichess può dare etichette diverse, perché usa soglie più severe.</p>
    </div>
    <button type="button" class="b primary" onclick={() => (open = false)}>Chiudi</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(34rem, 92vw);
  }
  /* In a low window the words scroll between the title and «Chiudi», which stay; their edge says so. */
  .box {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: var(--s4);
    max-height: 84vh;
    padding: 2rem 2.2rem 1.8rem;
  }
  .body {
    display: grid;
    gap: var(--s4);
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--fill-2) transparent;
  }
  h2 {
    font-size: 2.3rem;
    font-weight: 680;
    font-stretch: 112%;
    line-height: 1.1;
  }
  p {
    line-height: 1.45;
    text-wrap: pretty;
  }
  /* The label on the left, the points on the right, on thin lines. */
  dl div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s5);
    min-height: 2.8rem;
    border-top: 1px solid var(--line);
  }
  dl div:last-child {
    border-bottom: 1px solid var(--line);
  }
  dt {
    font-weight: 640;
  }
  .b {
    justify-self: end;
    min-width: 8rem;
    margin-top: var(--s2);
  }
  @media (max-width: 520px) {
    .box {
      padding: 1.4rem 1.2rem;
    }
  }
</style>
