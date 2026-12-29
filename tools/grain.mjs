/**
 * The grain laid over the light beside the board: a small tile of white dots, each almost
 * transparent (0 to 2 parts in 255: `GRAIN` in `src/ui/light.ts`, which counts it in the contrast), drawn once and repeated. A wide, dark gradient has only a
 * few levels to cross the screen with, and at 2560 pixels its steps show as vertical bands;
 * a grain as strong as one step hides them. Nothing moves: it is an image.
 *
 *   node tools/grain.mjs        writes src/ui/grain.png (always the same: the dice are seeded)
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 128;
/** Mulberry32: the same tile at every run. */
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const roll = dice(1858);
// Grey with alpha, eight bits each: a filter byte, then two bytes a pixel.
const raw = Buffer.alloc(SIZE * (1 + SIZE * 2));
for (let y = 0; y < SIZE; y++) {
  const row = y * (1 + SIZE * 2);
  raw[row] = 0;
  for (let x = 0; x < SIZE; x++) {
    raw[row + 1 + x * 2] = 255;
    raw[row + 2 + x * 2] = Math.floor(roll() * 3);
  }
}
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body) >>> 0, 8 + data.length);
  return out;
};
const head = Buffer.alloc(13);
head.writeUInt32BE(SIZE, 0);
head.writeUInt32BE(SIZE, 4);
head.set([8, 4, 0, 0, 0], 8);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
const file = fileURLToPath(new URL('../src/ui/grain.png', import.meta.url));
writeFileSync(file, png);
console.log(`${file}: ${png.length} bytes`);
