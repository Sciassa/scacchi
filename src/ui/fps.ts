/**
 * Frame statistics for the diagnostic view (`?fps`): how often the browser
 * really draws on this monitor, and how many frames it skips.
 */
export interface FrameStats {
  /** Refresh rate the browser is drawing at, in hertz. */
  readonly hz: number;
  /** Mean time between two frames, in milliseconds. */
  readonly mean: number;
  /** Longest time between two frames, in milliseconds. */
  readonly worst: number;
}

export function fpsRequested(search: string): boolean {
  return new URLSearchParams(search).has('fps');
}

/** The usual time between two frames: the median, which ignores hiccups. */
export function framePeriod(deltas: readonly number[]): number {
  if (deltas.length === 0) return 0;
  const sorted = [...deltas].sort((a, b) => a - b);
  return sorted[sorted.length >> 1]!;
}

export function frameStats(deltas: readonly number[]): FrameStats {
  const period = framePeriod(deltas);
  if (period === 0) return { hz: 0, mean: 0, worst: 0 };
  return {
    hz: Math.round(1000 / period),
    mean: deltas.reduce((sum, d) => sum + d, 0) / deltas.length,
    worst: Math.max(...deltas),
  };
}

/** Frames the browser skipped during one interval, given the usual period. */
export function skippedFrames(delta: number, period: number): number {
  return period > 0 ? Math.max(0, Math.round(delta / period) - 1) : 0;
}
