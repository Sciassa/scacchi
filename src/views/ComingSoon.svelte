<script lang="ts">
  import { hrefFor } from '../ui/route';
  import type { Section } from '../ui/sections';

  let { section }: { section: Section } = $props();
</script>

<section class="soon" aria-labelledby="soon-title">
  <p class="soft">Arriva con la fase {section.phase}</p>
  <h1 class="title" id="soon-title">{section.label}</h1>
  <p class="promise">{section.promise}</p>
  <p class="soft">Per ora c’è la scacchiera, con tutti i suoi effetti: si prova in Aspetto.</p>
  <div class="actions">
    <a class="button primary" href={hrefFor('aspetto')}>Prova la scacchiera</a>
  </div>
</section>

<style>
  .soon {
    display: grid;
    align-content: center;
    gap: 14px;
    min-height: calc(100dvh - 72px);
    padding: 24px 18px;
  }
  .promise {
    max-width: 44ch;
    font-size: 1.18em;
    text-wrap: pretty;
  }
  .actions {
    margin-top: 10px;
  }
  @media (min-width: 760px) {
    .soon {
      min-height: 100dvh;
      padding: 4vh 4vw;
    }
  }
</style>
