/**
 * Motion settings shared by every board. Written by the preferences store,
 * read by the effects at the moment they start.
 */
export const motion = {
  /** No effects at all: moves land instantly. Set by "Spente" or by the system. */
  calm: false,
  /** 1 for full effects, 0.45 for the sober variant. Scales amplitudes, not timing. */
  force: 1,
};

export type MotionLevel = 'piena' | 'sobria' | 'spente';

export const FORCE: Readonly<Record<MotionLevel, number>> = { piena: 1, sobria: 0.45, spente: 0 };

export function systemPrefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function applyMotionLevel(level: MotionLevel, systemReduced = systemPrefersReducedMotion()): void {
  motion.calm = systemReduced || level === 'spente';
  motion.force = level === 'sobria' ? FORCE.sobria : FORCE.piena;
}
