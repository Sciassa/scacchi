import { describe, expect, it } from 'vitest';

import { createNdjsonParser, readNdjson } from './ndjson';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

function collect(chunks: Uint8Array[]): unknown[] {
  const out: unknown[] = [];
  const parser = createNdjsonParser((v) => out.push(v));
  for (const chunk of chunks) parser.push(chunk);
  parser.end();
  return out;
}

describe('ndjson', () => {
  it('reads one object per line', () => {
    expect(collect([bytes('{"type":"gameStart"}\n{"type":"gameFinish"}\n')])).toEqual([
      { type: 'gameStart' },
      { type: 'gameFinish' },
    ]);
  });

  it('puts together a line cut between two chunks', () => {
    expect(collect([bytes('{"type":"game'), bytes('State","moves":"e2e4'), bytes(' e7e5"}\n')])).toEqual([
      { type: 'gameState', moves: 'e2e4 e7e5' },
    ]);
  });

  it('puts together an accented letter cut between two chunks', () => {
    const whole = bytes('{"text":"perché no? più tardi ♞"}\n');
    for (let cut = 1; cut < whole.length; cut++) {
      expect(collect([whole.slice(0, cut), whole.slice(cut)])).toEqual([{ text: 'perché no? più tardi ♞' }]);
    }
  });

  it('ignores the empty lines that keep the connection alive', () => {
    expect(collect([bytes('\n'), bytes('\n\n{"a":1}\n'), bytes('\n'), bytes('\r\n{"a":2}\r\n')])).toEqual([{ a: 1 }, { a: 2 }]);
  });

  it('takes a last line without its newline, and drops half a line', () => {
    expect(collect([bytes('{"a":1}\n{"a":2}')])).toEqual([{ a: 1 }, { a: 2 }]);
    expect(collect([bytes('{"a":1}\n{"a":')])).toEqual([{ a: 1 }]);
  });

  it('reports every arrival, empty lines included', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes('\n'));
        controller.enqueue(bytes('{"a":1}\n'));
        controller.enqueue(bytes('\n'));
        controller.close();
      },
    });
    const values: unknown[] = [];
    let beats = 0;
    await readNdjson(body, (v) => values.push(v), () => beats++);
    expect(values).toEqual([{ a: 1 }]);
    expect(beats).toBe(3);
  });
});
