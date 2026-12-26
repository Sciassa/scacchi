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

/**
 * Opens the saved playlist in a separate window, to dock beside the app.
 * Nothing is embedded: the music stays outside.
 */
export function openMusic(url: string): void {
  if (url) window.open(url, '_blank', 'noopener,noreferrer,popup,width=480,height=900');
}

/** True when the keystroke belongs to a field the user is typing in. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true;
  }
  return target instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'color', 'button'].includes(target.type);
}
