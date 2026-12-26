/**
 * How the content beside the board takes turns when the section changes:
 * the old zones fade out while the new ones fade in a moment later. Opacity
 * only. With animations switched off, or in a narrow window where zones are
 * stacked in the flow, the change is immediate.
 */
import { fade, type TransitionConfig } from 'svelte/transition';

import { motion } from '../board/motion';

const still = (): boolean => motion.calm || document.documentElement.classList.contains('narrow-layout');

export const zoneIn = (node: Element): TransitionConfig =>
  fade(node, still() ? { duration: 0 } : { duration: 340, delay: 140 });

export const zoneOut = (node: Element): TransitionConfig => fade(node, { duration: still() ? 0 : 220 });
