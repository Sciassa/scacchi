/** The sections of the app, in menu order. */
export interface Section {
  readonly id: SectionId;
  readonly label: string;
  /** Phase of the plan that builds it. Zero: it is already there. */
  readonly phase: number;
  /** What the section will do, shown until it is built. */
  readonly promise: string;
}

export const SECTION_IDS = ['gioca', 'rivedi', 'allenati', 'aperture', 'osserva', 'aspetto'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** Pages reachable by address but not listed in the menu. */
export const PAGE_IDS = ['crediti'] as const;
export type ViewId = SectionId | (typeof PAGE_IDS)[number];

export const DEFAULT_VIEW: ViewId = 'gioca';

export const SECTIONS: readonly Section[] = [
  {
    id: 'gioca',
    label: 'Gioca',
    phase: 1,
    promise: 'Qui giocherai partite vere su Lichess, con due pareti del tempo ai lati della scacchiera.',
  },
  {
    id: 'rivedi',
    label: 'Rivedi',
    phase: 2,
    promise: 'Qui rivedrai le tue partite su due scacchiere: la mossa giocata e la linea migliore.',
  },
  {
    id: 'allenati',
    label: 'Allenati',
    phase: 3,
    promise: 'Qui gli errori delle tue partite diventeranno esercizi, che ritornano finché non li sai.',
  },
  {
    id: 'aperture',
    label: 'Aperture',
    phase: 4,
    promise: 'Qui confronterai le tue aperture con quelle dei giocatori del tuo livello e dei maestri.',
  },
  {
    id: 'osserva',
    label: 'Osserva',
    phase: 5,
    promise: 'Qui seguirai un turno di torneo trasmesso da Lichess: una partita grande, le altre attorno.',
  },
  { id: 'aspetto', label: 'Aspetto', phase: 0, promise: '' },
];

export const sectionById = (id: ViewId): Section | undefined => SECTIONS.find((s) => s.id === id);
