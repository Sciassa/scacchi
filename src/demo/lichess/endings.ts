/** The tablebase: recorded answers for a few famous endings and their surroundings. */
import recorded from '../sample/tablebase.json';
import { keyOfFen } from './openings';
import { json, type SampleAnswer } from './types';

interface Flags {
  checkmate?: boolean;
  stalemate?: boolean;
  insufficient_material?: boolean;
}
interface RawMove extends Flags {
  uci: string;
  san: string;
  category: string;
  dtz: number | null;
  dtm: number | null;
  zeroing?: boolean;
}
interface RawTable extends Flags {
  category: string;
  dtz: number | null;
  dtm: number | null;
  moves: RawMove[];
}

const TABLE = recorded as unknown as Record<string, RawTable>;

/** True if the sample knows this position: the demo says so when it does not. */
export const knowsEnding = (fen: string): boolean => keyOfFen(fen) in TABLE;

const flags = (raw: Flags): Record<string, boolean> => ({
  checkmate: raw.checkmate === true,
  stalemate: raw.stalemate === true,
  variant_win: false,
  variant_loss: false,
  insufficient_material: raw.insufficient_material === true,
});

/** `GET tablebase/standard?fen=` */
export function tablebase(query: URLSearchParams): SampleAnswer {
  const fen = query.get('fen');
  if (!fen) return { status: 400, text: 'fen required', type: 'text/plain' };
  const found = TABLE[keyOfFen(fen)];
  // The real tablebase knows every position up to seven pieces; the sample only what was recorded.
  if (!found) return { status: 404, json: { error: 'Position not in the sample' } };
  const numbers = (raw: { dtz: number | null; dtm: number | null }): Record<string, number | null> => ({ dtz: raw.dtz, precise_dtz: raw.dtz, dtm: raw.dtm, dtw: null, dtc: null });
  return json({
    ...flags(found),
    ...numbers(found),
    category: found.category,
    moves: found.moves.map((move) => ({ uci: move.uci, san: move.san, zeroing: move.zeroing === true, conversion: false, ...flags(move), ...numbers(move), category: move.category })),
  });
}
