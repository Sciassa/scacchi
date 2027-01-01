import { describe, expect, it } from 'vitest';

import { LABELLED_KINDS } from '../board/kinds';
import { BOARD_THEMES } from '../store/prefs';
import { blend, contrast } from './color';
import { allowedScene, AMBER, AMBER_TEXT, FLOOR, glowFor, GRAIN, grained, INK, isLow, KIND_LIGHT, lampFor, LEAD_LIGHT, lowGlow, maxGlow, SOFT } from './light';
import grain from './grain.png?inline';
import tokens from './tokens.css?raw';

const token = (name: string): string => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens)![1]!;

describe('fair play', () => {
  it('never shows a judgement while a live game is on', () => {
    for (const kind of LABELLED_KINDS) {
      for (const level of ['rest', 'flash'] as const) {
        expect(allowedScene({ type: 'judgement', kind, level }, true)).toEqual({ type: 'dark' });
      }
    }
    expect(allowedScene({ type: 'ambient' }, true)).toEqual({ type: 'dark' });
    // Who is ahead is an evaluation: never during a game.
    for (const mine of [true, false]) expect(allowedScene({ type: 'lead', mine }, true)).toEqual({ type: 'dark' });
  });

  it('shows it when no live game is on', () => {
    const wanted = { type: 'judgement', kind: 'brilliant', level: 'flash' } as const;
    expect(allowedScene(wanted, false)).toEqual(wanted);
  });

  it('has no light for moves without a judgement', () => {
    expect(allowedScene({ type: 'judgement', kind: 'good', level: 'rest' }, false)).toEqual({ type: 'ambient' });
  });
});

describe('glow', () => {
  it('uses the colours of the tokens', () => {
    expect(FLOOR).toBe(token('floor'));
    expect(INK).toBe(token('ink'));
    expect(SOFT).toBe(token('soft'));
    expect(AMBER).toBe(token('amber'));
    expect(AMBER_TEXT).toBe(token('amber-text'));
  });

  it('keeps text readable on the light of every board, at AA', () => {
    const colours = [...BOARD_THEMES.map((t) => t.dark), AMBER, '#ffffff', '#00ff66', '#ff00ff', '#f0e04a'];
    for (const colour of colours) {
      const glow = glowFor(colour);
      expect(contrast(blend(FLOOR, colour, glow.rest), SOFT), `rest ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(blend(FLOOR, colour, glow.idle), SOFT), `idle ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(blend(FLOOR, colour, glow.active), INK), `active ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(glow.active).toBeGreaterThan(glow.idle);
    }
  });

  it('is as strong as the reference on the default board, where that reads', () => {
    const glow = glowFor('#739552');
    expect(glow.rest).toBe(0.34);
    expect(glow.idle).toBe(0.2);
    expect(glow.active).toBeGreaterThanOrEqual(0.7);
  });

  it('stops at the cap', () => {
    expect(maxGlow('#101010', INK, 0.5)).toBe(0.5);
    expect(maxGlow('#ffffff', INK, 1)).toBeLessThan(0.5);
  });
});

describe('lamps', () => {
  it('know the colours of the judgements', () => {
    for (const kind of LABELLED_KINDS) expect(KIND_LIGHT[kind], kind).toBe(token(`k-${kind}`));
  });

  it('take the colour of the squares when nothing else is to be said', () => {
    expect(lampFor({ type: 'ambient' }, 0.3)).toEqual({ color: 'var(--board-dark)', opacity: 0.3 });
    expect(lampFor({ type: 'dark' }, 0.3).opacity).toBe(0);
  });

  it('keep text readable under every judgement, at rest and at the flash', () => {
    for (const kind of LABELLED_KINDS) {
      const rest = lampFor({ type: 'judgement', kind, level: 'rest' }, 0.3);
      const flash = lampFor({ type: 'judgement', kind, level: 'flash' }, 0.3);
      expect(contrast(blend(FLOOR, rest.color, rest.opacity), SOFT), kind).toBeGreaterThanOrEqual(4.5);
      expect(contrast(blend(FLOOR, flash.color, flash.opacity), INK), kind).toBeGreaterThanOrEqual(4.5);
      expect(flash.opacity).toBeGreaterThan(rest.opacity);
    }
  });

  it('flash less when effects are sober', () => {
    const full = lampFor({ type: 'judgement', kind: 'brilliant', level: 'flash' }, 0.3, 1);
    const sober = lampFor({ type: 'judgement', kind: 'brilliant', level: 'flash' }, 0.3, 0.45);
    const rest = lampFor({ type: 'judgement', kind: 'brilliant', level: 'rest' }, 0.3, 0.45);
    expect(sober.opacity).toBeLessThan(full.opacity);
    expect(sober.opacity).toBeGreaterThan(rest.opacity);
  });
});

describe('low time', () => {
  it('starts below a tenth of the starting time', () => {
    expect(isLow(89_000, 900_000)).toBe(true);
    expect(isLow(90_000, 900_000)).toBe(false);
    expect(isLow(0, 0)).toBe(false);
  });
});

describe('short of time', () => {
  const low = lowGlow();

  it('keeps amber digits at AA on the amber column, running or waiting', () => {
    for (const alpha of [low.active, low.idle]) {
      expect(contrast(blend(FLOOR, AMBER, alpha), AMBER_TEXT)).toBeGreaterThanOrEqual(4.5);
    }
    // In one column there is no light behind the clock.
    expect(contrast(FLOOR, AMBER_TEXT)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the other texts of the zone at AA as well', () => {
    expect(contrast(blend(FLOOR, AMBER, low.active), INK)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(blend(FLOOR, AMBER, low.idle), SOFT)).toBeGreaterThanOrEqual(4.5);
  });

  it('still lights the column clearly', () => {
    expect(low.active).toBeGreaterThanOrEqual(0.4);
    expect(low.active).toBeGreaterThan(low.idle);
  });
});

describe('the grain over the light', () => {
  /** The alpha of every dot of `grain.png`: grey with alpha, eight bits, no filter on any row. */
  const dots = async (): Promise<number[]> => {
    const png = Uint8Array.from(atob(grain.slice(grain.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    const word = (at: number): number => new DataView(png.buffer).getUint32(at);
    const width = word(16);
    const height = word(20);
    expect([png[24], png[25]]).toEqual([8, 4]);
    const data: Uint8Array[] = [];
    for (let at = 8; at < png.length; at += 12 + word(at)) {
      if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === 'IDAT') data.push(png.subarray(at + 8, at + 8 + word(at)));
    }
    const raw = new Uint8Array(await new Response(new Blob(data as BlobPart[]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const out: number[] = [];
    for (let y = 0; y < height; y++) {
      expect(raw[y * (1 + width * 2)]).toBe(0);
      for (let x = 0; x < width; x++) {
        expect(raw[y * (1 + width * 2) + 1 + x * 2]).toBe(255);
        out.push(raw[y * (1 + width * 2) + 2 + x * 2]!);
      }
    }
    return out;
  };

  it('is white, and no dot is stronger than the one the contrast counts', async () => {
    const all = await dots();
    expect(all.length).toBe(128 * 128);
    expect(Math.max(...all) / 255).toBeLessThanOrEqual(GRAIN);
    // Not a flat veil: every strength is there, in about equal parts.
    for (const level of [0, 1, 2]) expect(all.filter((a) => a === level).length).toBeGreaterThan(all.length / 4);
  });

  it('leaves the text at AA on its brightest dot, on the light of every board', () => {
    const colours = [...BOARD_THEMES.map((t) => t.dark), AMBER, '#ffffff', '#00ff66', '#ff00ff', '#f0e04a'];
    for (const colour of colours) {
      const glow = glowFor(colour);
      expect(contrast(grained(blend(FLOOR, colour, glow.rest)), SOFT), `rest ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(grained(blend(FLOOR, colour, glow.idle)), SOFT), `idle ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(grained(blend(FLOOR, colour, glow.active)), INK), `active ${colour}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const kind of LABELLED_KINDS) {
      const rest = lampFor({ type: 'judgement', kind, level: 'rest' }, 0.3);
      const flash = lampFor({ type: 'judgement', kind, level: 'flash' }, 0.3);
      expect(contrast(grained(blend(FLOOR, rest.color, rest.opacity)), SOFT), kind).toBeGreaterThanOrEqual(4.5);
      expect(contrast(grained(blend(FLOOR, flash.color, flash.opacity)), INK), kind).toBeGreaterThanOrEqual(4.5);
    }
    // Who was ahead, while a game is rewound: the tokens of the app, and secondary text still reads on them.
    expect(LEAD_LIGHT.mine).toBe(token('tb-win'));
    expect(LEAD_LIGHT.theirs).toBe(token('tb-loss'));
    for (const mine of [true, false]) {
      const lamp = lampFor({ type: 'lead', mine }, 0.3);
      expect(lamp.opacity).toBeGreaterThan(0.05);
      expect(contrast(grained(blend(FLOOR, lamp.color, lamp.opacity)), SOFT), String(mine)).toBeGreaterThanOrEqual(4.5);
    }
    const low = lowGlow();
    expect(contrast(grained(blend(FLOOR, AMBER, low.active)), INK)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(grained(FLOOR), SOFT)).toBeGreaterThanOrEqual(4.5);
  });
});
