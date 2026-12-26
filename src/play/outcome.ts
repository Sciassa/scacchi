/** How a game ended, in the words the player reads. One sentence for every way Lichess ends a game. */
import type { Color } from 'chessops/types';

export type EndReason =
  | 'mate'
  | 'resign'
  | 'time'
  | 'stalemate'
  /** Agreed, or by repetition or the fifty-move rule: Lichess does not say which. */
  | 'draw'
  | 'agreed'
  | 'insufficient'
  /** Time ran out, but the side with time left cannot give mate. */
  | 'time-draw'
  | 'aborted'
  /** Somebody did not make the first move in time. */
  | 'no-start'
  /** Somebody left the game and the other claimed the win. */
  | 'left'
  /** Lichess closed the game itself. */
  | 'closed';

export interface Ending {
  /** Null: nobody won. */
  readonly winner: Color | null;
  readonly reason: EndReason;
}

/** The ending for a status of the Lichess API, or null while the game goes on. */
export function endingOf(status: string, winner: unknown, hints: { insufficient?: boolean; agreed?: boolean } = {}): Ending | null {
  const won: Color | null = winner === 'white' || winner === 'black' ? winner : null;
  switch (status) {
    case 'created':
    case 'started':
      return null;
    case 'mate':
      return { winner: won, reason: 'mate' };
    case 'resign':
      return { winner: won, reason: 'resign' };
    case 'stalemate':
      return { winner: null, reason: 'stalemate' };
    case 'outoftime':
      return won ? { winner: won, reason: 'time' } : { winner: null, reason: 'time-draw' };
    case 'insufficientMaterialClaim':
      return { winner: null, reason: 'time-draw' };
    case 'draw':
      return { winner: null, reason: hints.insufficient ? 'insufficient' : hints.agreed ? 'agreed' : 'draw' };
    case 'aborted':
      return { winner: null, reason: 'aborted' };
    case 'noStart':
      return { winner: won, reason: 'no-start' };
    case 'timeout':
      return { winner: won, reason: 'left' };
    default:
      // cheat, unknownFinish, variantEnd and whatever comes next.
      return { winner: won, reason: 'closed' };
  }
}

export interface Verdict {
  readonly headline: string;
  readonly detail: string;
}

export function verdict(ending: Ending, me: Color): Verdict {
  const result = ending.winner === null ? 'drawn' : ending.winner === me ? 'won' : 'lost';
  const mine = result === 'lost';
  const headline =
    ending.reason === 'aborted' || (ending.reason === 'no-start' && result === 'drawn')
      ? 'Annullata'
      : ending.reason === 'closed' && result === 'drawn'
        ? 'Chiusa'
        : { won: 'Hai vinto', lost: 'Hai perso', drawn: 'Patta' }[result];
  const detail: Readonly<Record<Ending['reason'], string>> = {
    mate: 'Scacco matto',
    resign: mine ? 'Hai abbandonato' : 'L’avversario ha abbandonato',
    time: mine ? 'Hai finito il tempo' : 'L’avversario ha finito il tempo',
    stalemate: 'Stallo',
    draw: 'La partita finisce in parità',
    agreed: 'Patta d’accordo',
    insufficient: 'Materiale insufficiente per dare matto',
    'time-draw': 'Tempo finito, ma senza materiale per dare matto',
    aborted: 'Partita annullata prima di cominciare: nessun punto in gioco',
    'no-start': result === 'drawn' ? 'Non è stata fatta la prima mossa' : mine ? 'Non hai fatto la prima mossa in tempo' : 'L’avversario non ha iniziato la partita',
    left: mine ? 'Hai lasciato la partita' : 'L’avversario ha lasciato la partita',
    closed: 'Partita chiusa da Lichess',
  };
  return { headline, detail: detail[ending.reason] };
}
