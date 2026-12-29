<script lang="ts">
  /*
   * The ideas of an opening: what White wants, what Black wants, the typical
   * mistake. Fixed texts written from pages that are named (`FONTI.md`), and
   * the last line says whose view it is.
   */
  import { sourceName, type Idea } from '../../openings/ideas';

  interface Props {
    idea: Pick<Idea, 'gist' | 'white' | 'black' | 'trap' | 'sources'>;
    /** Also what who plays it does, in one sentence. */
    gist?: boolean;
    /** Also the typical mistake: not where a step of its own is about it. */
    trap?: boolean;
  }
  let { idea, gist = false, trap = true }: Props = $props();
  /**
   * Whose idea it is, in bold: most sentences begin with the colour («Il Bianco vuole…»), and
   * then those words are the label; the others get it in front («Il Bianco. Con 2. Cf3…»).
   */
  const led = (who: string, text: string): { head: string; rest: string } =>
    text.startsWith(`${who} `) || text.startsWith(`${who},`) ? { head: who, rest: text.slice(who.length) } : { head: `${who}.`, rest: ` ${text}` };
  const white = $derived(led('Il Bianco', idea.white));
  const black = $derived(led('Il Nero', idea.black));
  /** Two pages of the same site are told apart by a number. */
  const names = $derived(
    idea.sources.map((source) => {
      const same = idea.sources.filter((other) => sourceName(other) === sourceName(source));
      return { source, name: same.length > 1 ? `${sourceName(source)} (${same.indexOf(source) + 1})` : sourceName(source) };
    }),
  );
</script>

<section class="ideas" aria-label="Le idee">
  {#if gist}<p class="gist">{idea.gist}</p>{/if}
  <p><b>{white.head}</b>{white.rest}</p>
  <p><b>{black.head}</b>{black.rest}</p>
  {#if trap && idea.trap}<p><b>L’errore tipico.</b> {idea.trap.say}</p>{/if}
  <p class="soft small">
    Così la descrivono
    {#each names as { source, name }, i (source)}{i > 0 ? (i === names.length - 1 ? ' e ' : ', ') : ' '}<a href={source} target="_blank" rel="noopener noreferrer">{name}</a>{/each}.
  </p>
</section>

<style>
  .ideas {
    display: flex;
    flex-direction: column;
    gap: var(--s2);
    max-width: 54ch;
    font-size: 1.02rem;
    line-height: 1.45;
    text-wrap: pretty;
  }
  .gist {
    font-size: 1.12rem;
    font-weight: 600;
  }
  .small {
    font-size: max(13px, 0.9rem);
    line-height: 1.4;
  }
  a {
    color: inherit;
    text-underline-offset: 0.2em;
  }
  a:hover {
    color: var(--ink);
  }
</style>
