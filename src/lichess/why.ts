/*
 * Why something asked to Lichess did not happen, and what to do about it: one
 * sentence for every way a request can fail. The screens that have no
 * sentence of their own use this one, so that no button is ever mute.
 */
import { LichessError } from './http.svelte';

/** The sentence for the minute after a 429, shared by whoever says it. */
export const PAUSE = 'Lichess chiede una pausa di un minuto';

/**
 * @param doing what was being done, as an infinitive: «creare lo Studio», «accettare la sfida».
 */
export function whyNot(error: unknown, doing: string): string {
  if (!(error instanceof LichessError)) return `Non riesco a ${doing}: qualcosa è andato storto qui. Ricarica la pagina e riprova.`;
  switch (error.kind) {
    case 'network':
      return `Non riesco a ${doing}: Lichess non risponde. Controlla la rete e riprova.`;
    case 'rate':
      return `Non riesco a ${doing} adesso: troppe richieste, ${PAUSE}. Riprova tra poco.`;
    case 'auth':
      return 'L’accesso a Lichess non è più valido. Accedi di nuovo.';
    case 'forbidden':
      return 'Durante una partita questo è chiuso: torna disponibile alla fine.';
    case 'cancelled':
    case 'interrupted':
      return `Mi sono fermato prima di ${doing}. Riprova.`;
    case 'refused':
      if (error.status === 403) return `Lichess non permette di ${doing}: manca un permesso. Esci e accedi di nuovo.`;
      if (error.status === 404) return `Non riesco a ${doing}: Lichess non trova ciò che serve. Forse non c’è più.`;
      if (error.status >= 500) return `Non riesco a ${doing}: Lichess ha un problema (errore ${error.status}). Riprova tra poco.`;
      return error.reason ? `Lichess non ha accettato di ${doing}: «${error.reason}».` : `Lichess non ha accettato di ${doing}.`;
  }
}
