/** The sections of the app, in menu order. */
import type { IconName } from './icons';

export interface Section {
  readonly id: SectionId;
  readonly label: string;
  readonly icon: IconName;
  /** False until the section is built: it stays in the bar, switched off. */
  readonly ready: boolean;
}

export const SECTION_IDS = ['gioca', 'rivedi', 'allenati', 'aperture', 'osserva', 'analisi', 'aspetto'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** Pages reachable by address but not listed in the menu. */
export const PAGE_IDS = ['crediti'] as const;
export type ViewId = SectionId | (typeof PAGE_IDS)[number];

export const DEFAULT_VIEW: ViewId = 'gioca';

export const SECTIONS: readonly Section[] = [
  { id: 'gioca', label: 'Gioca', icon: 'sword', ready: true },
  { id: 'rivedi', label: 'Rivedi', icon: 'binoculars', ready: true },
  { id: 'allenati', label: 'Allenati', icon: 'barbell', ready: true },
  { id: 'aperture', label: 'Aperture', icon: 'tree-structure', ready: true },
  { id: 'osserva', label: 'Osserva', icon: 'broadcast', ready: true },
  { id: 'analisi', label: 'Analisi', icon: 'strategy', ready: true },
  { id: 'aspetto', label: 'Aspetto', icon: 'palette', ready: true },
];

export const sectionById = (id: ViewId): Section | undefined => SECTIONS.find((s) => s.id === id);

/** True for views that can be opened: pages, and the sections already built. */
export const isOpen = (id: ViewId): boolean => sectionById(id)?.ready ?? true;
