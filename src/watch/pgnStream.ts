/**
 * Reads a stream of PGNs: one game after the other, for as long as the
 * connection lasts. Each game is handed over as soon as it is complete.
 */
import { PgnParser, type Game, type PgnNodeData } from 'chessops/pgn';

export async function readPgnStream(body: ReadableStream<Uint8Array>, onGame: (game: Game<PgnNodeData>) => void, onChunk?: () => void): Promise<void> {
  const parser = new PgnParser((game) => onGame(game));
  const reader = body.getReader();
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.parse(decoder.decode(value, { stream: true }), { stream: true });
      // After the piece has been read: whoever listens can hand over what it completed.
      onChunk?.();
    }
    parser.parse(decoder.decode());
    onChunk?.();
  } finally {
    reader.releaseLock();
  }
}
