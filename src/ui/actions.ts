/** Things the interface can do from more than one place. */
import { notify } from './notice.svelte';

export async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify('Lo schermo intero non è disponibile in questa finestra. Prova con F11.');
  }
}

export { isTyping } from './keys';
