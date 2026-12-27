/**
 * The archive keeps itself up to date without being asked: when the app
 * opens, when somebody logs in (the first time, the games are imported while
 * a game can already be looked for), and after every game, so that the one
 * just played is there to be reviewed. Never during a game: `allowed` says
 * when, and the queue checks again.
 */
import { untrack } from 'svelte';

import { who } from '../lichess/who.svelte';
import { allowed } from '../play/assistance.svelte';
import { syncGames } from './archive.svelte';

export function startImport(): () => void {
  return $effect.root(() => {
    $effect(() => {
      // Whose games they are: another account, another archive.
      void who().id;
      if (!allowed('review')) return;
      untrack(() => void syncGames());
    });
  });
}
