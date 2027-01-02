import { describe, expect, it } from 'vitest';

import type { Role } from 'chessops';

import { boxOf, CHARACTERS, cutAt, flight, flightTime, flung, impactTime, jolt, mate, SETTLE, type Cut, type Flight, type Frame, type Pose, type View } from './flight';

/** Where the big board is in a window, at the sizes the app is measured at: the widest, a laptop, a phone. */
const FRAMES: Record<string, Frame> = {
  '3440x1440, board on the left': { left: 150, top: 38, size: 1365, width: 3440, height: 1440 },
  '2560x1080, board on the left': { left: 112, top: 28, size: 1024, width: 2560, height: 1080 },
  '2560x1080, board in the middle': { left: 768, top: 28, size: 1024, width: 2560, height: 1080 },
  '1920x1080': { left: 96, top: 28, size: 1024, width: 1920, height: 1080 },
  '1536x730': { left: 84, top: 20, size: 690, width: 1536, height: 730 },
  '1366x650': { left: 80, top: 18, size: 614, width: 1366, height: 650 },
  '390x844, a phone': { left: 8, top: 120, size: 374, width: 390, height: 844 },
};
const WIDE = FRAMES['2560x1080, board on the left']!;
const ROLES: Role[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const CELLS = Array.from({ length: 64 }, (_, i) => ({ col: i % 8, row: Math.floor(i / 8) }));

/** By how many pixels a piece is outside the window at its worst, over a whole flight. */
function outside(frame: Frame, view: readonly View[], bodies: readonly (readonly Pose[])[]): number {
  let worst = 0;
  for (const poses of bodies) {
    poses.forEach((pose, i) => {
      if (pose.alpha <= 0 || (pose.z <= 0.05 && pose.thick <= 0)) return;
      const box = boxOf(frame, view[i]!, pose);
      worst = Math.max(worst, -box.left, -box.top, box.right - frame.width, box.bottom - frame.height);
    });
  }
  return worst;
}

/** How big the piece looks against a square of the board as the view shows it. */
const sizeAt = (frame: Frame, f: Flight, i: number): number => {
  const box = boxOf(frame, f.view[i]!, f.pose[i]!);
  const flat = boxOf(frame, f.view[i]!, { ...f.pose[i]!, z: 0 });
  return (box.right - box.left) / (flat.right - flat.left);
};

describe('the character of each piece', () => {
  it('is in the air for as long as it was asked', () => {
    expect(ROLES.map((role) => flightTime(role, 'full'))).toEqual([1250, 1700, 1500, 1600, 2000, 1900]);
    const f = flight({ role: 'knight', from: { col: 2, row: 5 }, to: { col: 1, row: 3 }, cut: 'full', frame: WIDE });
    expect(f.impact).toBe(1700);
    expect(f.times.includes(1700)).toBe(true);
  });

  it('has the board flat again within 0.9 s of the blow', () => {
    for (const role of ROLES) {
      const f = flight({ role, from: { col: 2, row: 5 }, to: { col: 5, row: 2 }, cut: 'full', frame: WIDE });
      expect(f.ms - f.impact).toBeLessThanOrEqual(SETTLE + 1);
      const last = f.view.at(-1)!;
      expect([last.x, last.y, last.push, last.pitch, last.turn].every((n) => Math.abs(n) < 1e-6) && Math.abs(last.zoom - 1) < 1e-6).toBe(true);
    }
  });

  it('only the queen turns twice, and the rook hits hardest', () => {
    expect(ROLES.filter((role) => CHARACTERS[role].turns === 2)).toEqual(['queen']);
    expect(Math.max(...ROLES.map((role) => CHARACTERS[role].weight))).toBe(CHARACTERS.rook.weight);
    const queen = flight({ role: 'queen', from: { col: 3, row: 7 }, to: { col: 3, row: 2 }, cut: 'full', frame: WIDE });
    expect(Math.max(...queen.pose.map((p) => Math.abs(p.yaw)))).toBeCloseTo(720, 0);
  });

  it('looks two to two and a half times its size at the top, the queen the biggest and the pawn the smallest', () => {
    const top = (role: Role): number => {
      const f = flight({ role, from: { col: 3, row: 5 }, to: { col: 4, row: 3 }, cut: 'full', frame: FRAMES['2560x1080, board in the middle']! });
      return Math.max(...f.pose.map((_, i) => sizeAt(FRAMES['2560x1080, board in the middle']!, f, i)));
    };
    const sizes = Object.fromEntries(ROLES.map((role) => [role, top(role)]));
    for (const role of ['knight', 'bishop', 'queen'] as const) {
      expect(sizes[role], role).toBeGreaterThan(2);
      expect(sizes[role], role).toBeLessThan(2.75);
    }
    expect(Math.max(...Object.values(sizes))).toBe(sizes.queen);
    expect(Math.min(...Object.values(sizes))).toBe(sizes.pawn);
    expect(sizes.pawn).toBeGreaterThan(1.3);
  });

  it('crouches first, is up by the middle and only falls at the end', () => {
    const f = flight({ role: 'knight', from: { col: 2, row: 5 }, to: { col: 1, row: 3 }, cut: 'full', frame: WIDE });
    const at = (part: number): Pose => f.pose[f.times.findIndex((t) => t >= f.impact * part)]!;
    expect(at(0.06).scale).toBeLessThan(1);
    // Its back stays on the board while it takes its thickness: it has not left yet.
    expect(at(0.06).z).toBeLessThan(0.1);
    const top = Math.max(...f.pose.map((p) => p.z));
    expect(at(0.48).z).toBeGreaterThan(top * 0.9);
    expect(at(0.76).z).toBeGreaterThan(top * 0.8);
    expect(at(1).z).toBeLessThan(0.03);
  });

  it('is flat on its square at both ends: nothing jumps when the piece itself is put back', () => {
    for (const role of ROLES) {
      const f = flight({ role, from: { col: 6, row: 0 }, to: { col: 5, row: 2 }, cut: 'full', frame: WIDE });
      const first = f.pose[0]!;
      const landed = f.pose[f.times.indexOf(f.impact)]!;
      expect([first.x, first.y, first.z, first.yaw % 360, first.thick]).toEqual([6, 0, 0, 0, 0]);
      expect([landed.x, landed.y]).toEqual([5, 2]);
      expect(landed.z).toBeLessThan(0.03);
      expect(Math.abs(landed.yaw) % 360).toBeCloseTo(0, 3);
      expect(f.pose.at(-1)!.thick).toBe(0);
      expect(f.blur.at(-1)).toBe(0);
      expect(f.blur[f.times.indexOf(f.impact)]).toBeCloseTo(0, 2);
    }
  });
});

describe('the shorter flights', () => {
  it('a great move is one turn in about 1.1 s with the view half way; a sober one does not turn and the view hardly moves', () => {
    const spec = { role: 'queen' as Role, from: { col: 3, row: 7 }, to: { col: 6, row: 4 }, frame: WIDE };
    const full = flight({ ...spec, cut: 'full' });
    const short = flight({ ...spec, cut: 'short' });
    const low = flight({ ...spec, cut: 'low' });
    expect(short.impact).toBeLessThanOrEqual(1100);
    expect(Math.max(...short.pose.map((p) => Math.abs(p.yaw)))).toBeCloseTo(360, 0);
    const pitch = (f: Flight): number => Math.max(...f.view.map((v) => v.pitch));
    expect(pitch(short)).toBeGreaterThan(pitch(full) * 0.35);
    expect(pitch(short)).toBeLessThan(pitch(full) * 0.7);
    // No turn: it only sways, enough to show that it has a thickness.
    expect(Math.max(...low.pose.map((p) => Math.abs(p.yaw)))).toBeLessThan(30);
    expect(pitch(low)).toBeLessThan(pitch(full) * 0.25);
    const top = (f: Flight): number => Math.max(...f.pose.map((_, i) => sizeAt(WIDE, f, i)));
    expect(top(low)).toBeLessThan(1.8);
    expect(top(short)).toBeLessThan(top(full));
    expect(top(short)).toBeGreaterThan(top(low));
  });

  it('«Sobrie» makes every flight a low one', () => {
    for (const cut of ['full', 'short', 'low'] as Cut[]) {
      expect(cutAt(cut, 0.45)).toBe('low');
      expect(cutAt(cut, 1)).toBe(cut);
    }
  });
});

describe('a piece in the air never leaves the window', () => {
  it('from every square to every square, for the knight, at 2560x1080', () => {
    let worst = 0;
    for (const from of CELLS) {
      for (const to of CELLS) {
        if (from === to) continue;
        const f = flight({ role: 'knight', from, to, cut: 'full', frame: WIDE });
        worst = Math.max(worst, outside(WIDE, f.view, [f.pose]));
      }
    }
    expect(worst).toBeLessThanOrEqual(0.5);
  });

  for (const [name, frame] of Object.entries(FRAMES)) {
    it(`every piece, from and to the edges and the middle, at ${name}`, () => {
      const some = CELLS.filter((c) => (c.col % 7 === 0 || c.col === 3) && (c.row % 7 === 0 || c.row === 4));
      let worst = 0;
      for (const role of ROLES) {
        for (const cut of ['full', 'short', 'low'] as Cut[]) {
          for (const from of some) {
            for (const to of some) {
              if (from === to) continue;
              const f = flight({ role, from, to, cut, frame });
              worst = Math.max(worst, outside(frame, f.view, [f.pose]));
            }
          }
        }
      }
      expect(worst).toBeLessThanOrEqual(0.5);
    });

    it(`the mate, with the king in every corner and beside the piece, at ${name}`, () => {
      let worst = 0;
      for (const king of CELLS.filter((c) => c.col % 7 === 0 && c.row % 7 === 0).concat([{ col: 4, row: 0 }, { col: 3, row: 7 }])) {
        for (const to of CELLS.filter((c) => (c.col + c.row * 3) % 5 === 0 && (c.col !== king.col || c.row !== king.row))) {
          const from = { col: 7 - to.col, row: (to.row + 4) % 8 };
          if (from.col === to.col && from.row === to.row) continue;
          const m = mate({ role: 'queen', from, to, king, cut: 'full', frame });
          worst = Math.max(worst, outside(frame, m.view, [m.pose, m.king]));
        }
      }
      expect(worst).toBeLessThanOrEqual(0.5);
    });
  }

  it('the view follows the piece without a jerk: never more than a fifth of a square between two frames', () => {
    const f = flight({ role: 'knight', from: { col: 4, row: 0 }, to: { col: 0, row: 7 }, cut: 'full', frame: WIDE });
    for (let i = 1; i < f.view.length; i++) {
      const dt = (f.times[i]! - f.times[i - 1]!) / (1000 / 60);
      const blow = Math.abs(f.times[i]! - f.impact) < 400;
      if (blow || dt <= 0) continue;
      expect(Math.hypot(f.view[i]!.x - f.view[i - 1]!.x, f.view[i]!.y - f.view[i - 1]!.y) / dt).toBeLessThan(0.2);
    }
  });
});

describe('the blow', () => {
  it('reaches the pieces around later and less the further they are', () => {
    const near = jolt(1, 1);
    const far = jolt(4, 1);
    expect(far.delay).toBeGreaterThan(near.delay);
    expect(far.height).toBeLessThan(near.height);
    expect(jolt(1, 1.9).height).toBeGreaterThan(near.height);
  });

  it('throws the piece that was taken off its square, rolling, and it is gone before it comes down', () => {
    const f = flight({ role: 'knight', from: { col: 2, row: 5 }, to: { col: 1, row: 3 }, cut: 'full', frame: WIDE });
    const thrown = flung(f.times, f.impact, f.view, { col: 1, row: 3 }, -1, -2);
    const before = thrown[f.times.findIndex((t) => t >= f.impact) - 1]!;
    expect(before.alpha).toBe(0);
    const after = thrown[f.times.findIndex((t) => t >= f.impact + 400)]!;
    expect(after.alpha).toBe(1);
    expect(after.z).toBeGreaterThan(0.5);
    expect(Math.hypot(after.x - 1, after.y - 3)).toBeGreaterThan(0.5);
    expect(Math.abs(after.roll)).toBeGreaterThan(30);
    expect(thrown.at(-1)!.alpha).toBe(0);
  });

  it('keeps a piece that was taken facing whoever watches: it rolls and turns on its own axis, and leans no other way', () => {
    for (const cut of ['full', 'short', 'low'] as const) {
      const f = flight({ role: 'rook', from: { col: 6, row: 4 }, to: { col: 7, row: 4 }, cut, frame: WIDE });
      const thrown = flung(f.times, f.impact, f.view, { col: 7, row: 4 }, 1, 0);
      const seen = thrown.map((pose, i) => ({ pose, view: f.view[i]!, t: f.times[i]! })).filter(({ pose, t }) => pose.alpha > 0 && t >= f.impact + 100);
      expect(seen.length).toBeGreaterThan(5);
      for (const { pose, view } of seen) {
        expect(pose.pitch).toBeCloseTo(-view.pitch, 6);
        expect(pose.face).toBeCloseTo(-view.turn, 6);
      }
    }
  });
});

describe('the mate', () => {
  const spec = { role: 'rook' as Role, from: { col: 3, row: 7 }, to: { col: 3, row: 0 }, king: { col: 4, row: 0 }, frame: WIDE };

  it('takes about three and a half seconds: the piece lands, then the king rises, turns once and falls flat', () => {
    const m = mate({ ...spec, cut: 'full' });
    expect(m.impact).toBe(1600);
    expect(m.rises).toBeGreaterThan(m.impact);
    expect(m.falls).toBeGreaterThan(m.rises + 800);
    expect(m.ms).toBeGreaterThan(3200);
    expect(m.ms).toBeLessThan(3800);
    expect(Math.abs(m.lies)).toBeGreaterThan(80);
    const up = m.king.filter((p) => p.alpha > 0 && p.z > 0.05);
    expect(Math.max(...up.map((p) => p.z))).toBeGreaterThan(0.5);
    expect(Math.max(...m.king.map((p) => Math.abs(p.yaw)))).toBeCloseTo(360, 0);
    expect(impactTime('rook', 'full', true)).toBe(m.impact);
    expect(impactTime('queen', 'full', true)).toBe(1600);
  });

  it('is shorter where it has to be: the king has fallen within 2.1 s', () => {
    const m = mate({ ...spec, cut: 'short' });
    expect(m.falls).toBeLessThanOrEqual(2100);
    expect(m.ms).toBeLessThanOrEqual(2750);
  });
});
