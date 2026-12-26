<script lang="ts" generics="T extends string">
  /*
   * A choice among a few options, in one control: a thumb of the colour of the
   * light squares slides under the chosen one.
   *
   * The thumb carries its own dark copy of the labels, moved the opposite way,
   * so the text changes colour exactly where the thumb covers it. Two
   * transforms, nothing else.
   */
  import { roveRadio } from './radio';

  interface Props {
    /** What is being chosen, for screen readers. */
    label: string;
    options: readonly { readonly id: T; readonly name: string }[];
    value: T;
    onchange: (id: T) => void;
  }

  let { label, options, value, onchange }: Props = $props();
  const index = $derived(Math.max(0, options.findIndex((o) => o.id === value)));
</script>

<div class="seg" role="radiogroup" aria-label={label} style:--n={options.length} style:--i={index}>
  {#each options as option, i (option.id)}
    <button
      type="button"
      role="radio"
      aria-checked={option.id === value}
      tabindex={i === index ? 0 : -1}
      onclick={() => onchange(option.id)}
      onkeydown={(e) => roveRadio(e, i, options.length, (n) => onchange(options[n]!.id))}
    >
      {option.name}
    </button>
  {/each}
  <span class="thumb" aria-hidden="true">
    <span class="copy">
      {#each options as option (option.id)}<span>{option.name}</span>{/each}
    </span>
  </span>
</div>

<style>
  .seg {
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    width: 21rem;
    max-width: 100%;
    padding: 0.25rem;
    border-radius: 0.95rem;
    background: var(--fill);
    font-weight: 600;
  }
  button {
    min-height: max(44px, 2.6rem);
    color: var(--soft);
    font-weight: inherit;
    text-align: center;
  }
  button:hover {
    color: var(--ink);
  }
  .thumb {
    position: absolute;
    inset: 0.25rem auto 0.25rem 0.25rem;
    width: calc((100% - 0.5rem) / var(--n));
    overflow: hidden;
    border-radius: 0.72rem;
    background: var(--board-light);
    color: var(--on-light);
    pointer-events: none;
    transform: translateX(calc(var(--i) * 100%));
    transition: transform var(--settle) var(--out);
  }
  .copy {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    align-items: center;
    width: calc(var(--n) * 100%);
    height: 100%;
    text-align: center;
    transform: translateX(calc(var(--i) * -100% / var(--n)));
    transition: transform var(--settle) var(--out);
  }
</style>
