/**
 * Streams of Lichess: one JSON object per line, and an empty line every few
 * seconds to say that the connection is alive. Lines arrive cut anywhere,
 * even in the middle of an accented letter: the decoder keeps the pieces.
 */
export interface NdjsonParser {
  push(chunk: Uint8Array): void;
  /** The stream is over: whatever is left is the last line. */
  end(): void;
}

export function createNdjsonParser(onValue: (value: unknown) => void): NdjsonParser {
  const decoder = new TextDecoder('utf-8');
  let rest = '';
  const line = (text: string): void => {
    const trimmed = text.trim();
    if (!trimmed) return;
    let value: unknown;
    try {
      value = JSON.parse(trimmed);
    } catch {
      // Half a line after a cut: the next connection sends everything again.
      return;
    }
    onValue(value);
  };
  const feed = (text: string): void => {
    rest += text;
    let at = rest.indexOf('\n');
    while (at !== -1) {
      line(rest.slice(0, at));
      rest = rest.slice(at + 1);
      at = rest.indexOf('\n');
    }
  };
  return {
    push: (chunk) => feed(decoder.decode(chunk, { stream: true })),
    end: () => {
      feed(decoder.decode());
      line(rest);
      rest = '';
    },
  };
}

/**
 * Reads a body to its end. `onBeat` is called for everything that arrives,
 * empty lines included: silence is how a dead connection is recognised.
 */
export async function readNdjson(
  body: ReadableStream<Uint8Array>,
  onValue: (value: unknown) => void,
  onBeat: () => void = () => {},
): Promise<void> {
  const reader = body.getReader();
  const parser = createNdjsonParser(onValue);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      onBeat();
      parser.push(value);
    }
    parser.end();
  } finally {
    reader.releaseLock();
  }
}
