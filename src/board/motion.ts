/**
 * Motion settings shared by every board. Written by the preferences store,
 * read by the effects at the moment they start.
 */
export const motion = {
  /** No effects at all: moves land instantly. Set by "Spente" or by the system. */
  calm: false,
  /** 1 for full effects, 0.45 for the sober variant. Scales amplitudes and opacities, never timing. */
  force: 1,
};

/** An amplitude or an overlay opacity at the current intensity. */
export const amp = (value: number): number => value * motion.force;

/** A scale factor at the current intensity: sober effects stay closer to 1. */
export const scaleBy = (factor: number): number => 1 + (factor - 1) * motion.force;

export type MotionLevel = 'piena' | 'sobria' | 'spente';

export const FORCE: Readonly<Record<MotionLevel, number>> = { piena: 1, sobria: 0.45, spente: 0 };

export function systemPrefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function applyMotionLevel(level: MotionLevel, systemReduced = systemPrefersReducedMotion()): void {
  motion.calm = systemReduced || level === 'spente';
  motion.force = level === 'sobria' ? FORCE.sobria : FORCE.piena;
}
