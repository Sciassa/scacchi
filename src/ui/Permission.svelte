<script lang="ts">
  /*
   * A token made before a section existed lacks its permissions. The section
   * says in one line what the permission is for and offers to log in again;
   * everything else keeps working with the token there is.
   */
  import type { Snippet } from 'svelte';

  import { login } from '../lichess/auth.svelte';
  import Icon from './Icon.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="permission">
  <p>{@render children()}</p>
  <button type="button" class="b" onclick={() => void login()}><Icon name="user-circle" />Accedi di nuovo</button>
</div>

<style>
  .permission {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s4);
  }
  p {
    flex: 1 1 16rem;
    max-width: 40ch;
    color: var(--soft);
    text-wrap: pretty;
  }
</style>
