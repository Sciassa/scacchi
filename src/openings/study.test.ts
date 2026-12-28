import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./ask.svelte', () => ({ ask: vi.fn(async () => null) }));
vi.mock('./library.svelte', () => ({ library: { catalogue: null } }));
vi.mock('./shelf.svelte', () => ({
  change: vi.fn(),
  familyOfLine: vi.fn(() => null),
  linesDue: vi.fn(() => []),
  recordLine: vi.fn(() => ({ step: 1, due: 1, learned: false })),
  shelves: { now: { status: {} } },
}));

import { recordLine } from './shelf.svelte';
import { again, beginStudy, leaveStudy, lookAt, onBoard, reach, reply, rewatch, showMove, study, tryMove, turn, watched } from './study.svelte';

/** 1. e4 c5 2. Cf3 d6: with Black the second and the fourth move are mine. */
const LINE = ['e2e4', 'c7c5', 'g1f3', 'd7d6'];

async function begin(seen = false): Promise<void> {
  leaveStudy();
  beginStudy('black', LINE, seen);
  // The line is asked to be made longer: here nobody answers, and it stays as it is.
  await vi.waitFor(() => expect(study.run?.phase).not.toBe('asking'));
}

beforeEach(() => vi.mocked(recordLine).mockClear());

describe('a line that is studied at my pace', () => {
  it('stands still on its first move, and I go through it myself', async () => {
    await begin();
    expect(study.run?.phase).toBe('watch');
    expect(onBoard()).toBe(1);
    expect(reach()).toBe(4);
    lookAt(3);
    expect(onBoard()).toBe(3);
    lookAt(99);
    expect(onBoard()).toBe(4);
    lookAt(-2);
    expect(onBoard()).toBe(0);
    // Nothing is played while it is only looked at.
    expect(turn()).toBeNull();
  });

  it('«Tocca a me» is there from the start, and the play begins at the first move', async () => {
    await begin();
    watched();
    expect(study.run?.phase).toBe('play');
    expect(onBoard()).toBe(0);
    expect(turn()).toBe('theirs');
    reply();
    expect(turn()).toBe('mine');
    expect(onBoard()).toBe(1);
  });

  it('in the play only the moves already made can be looked at, and nothing is played from the past', async () => {
    await begin();
    watched();
    reply();
    expect(tryMove('c7c5')).toBe(true);
    reply();
    expect(reach()).toBe(3);
    lookAt(4);
    // The move still to find is never shown.
    expect(onBoard()).toBe(3);
    lookAt(1);
    expect(onBoard()).toBe(1);
    expect(study.run?.back).toBe(1);
    // While I look back it is nobody's move: no move of mine, no answer.
    expect(turn()).toBeNull();
    expect(tryMove('d7d6')).toBe(false);
    reply();
    expect(study.run?.ply).toBe(3);
    expect(study.run?.slips).toBe(0);
    lookAt(3);
    expect(study.run?.back).toBeNull();
    expect(turn()).toBe('mine');
    expect(tryMove('d7d6')).toBe(true);
    expect(study.run?.phase).toBe('done');
    expect(study.run?.outcome).toBe('right');
  });

  it('another move is counted, and «Riguarda la linea» starts again without counting anything', async () => {
    await begin();
    watched();
    reply();
    expect(tryMove('e7e5')).toBe(false);
    expect(study.run?.slips).toBe(1);
    expect(study.run?.other).toBe(true);
    rewatch();
    expect(study.run?.phase).toBe('watch');
    expect(onBoard()).toBe(1);
    expect(study.run?.other).toBe(false);
    expect(recordLine).not.toHaveBeenCalled();
    watched();
    expect(study.run?.slips).toBe(0);
    expect(study.run?.ply).toBe(0);
    reply();
    tryMove('c7c5');
    reply();
    tryMove('d7d6');
    expect(study.run?.outcome).toBe('right');
    expect(recordLine).toHaveBeenCalledTimes(1);
    expect(recordLine).toHaveBeenCalledWith('black', LINE, 'right');
  });

  it('when the line is over all of it can be gone through', async () => {
    await begin();
    watched();
    reply();
    showMove();
    reply();
    tryMove('d7d6');
    expect(study.run?.outcome).toBe('helped');
    expect(reach()).toBe(4);
    expect(onBoard()).toBe(4);
    lookAt(0);
    expect(onBoard()).toBe(0);
    lookAt(2);
    expect(onBoard()).toBe(2);
    expect(turn()).toBeNull();
    again();
    expect(study.run?.phase).toBe('play');
    expect(onBoard()).toBe(0);
    expect(study.run?.back).toBeNull();
  });

  it('a line that comes back is played at once', async () => {
    await begin(true);
    expect(study.run?.phase).toBe('play');
    expect(onBoard()).toBe(0);
    expect(turn()).toBe('theirs');
  });
});
