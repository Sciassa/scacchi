/**
 * What a review has shown already in this visit to the app: the rewind of a
 * game plays the first time the game is opened, and the scene of an error the
 * first time its move is reached. A memory of the page, gone with a reload:
 * nothing of it is saved.
 */
const rewound = new Set<string>();
const acted = new Set<string>();
const seen = new Set<string>();

/** The game has gone back to its moment once already: opened again, it is found there. */
export const hasRewound = (game: string): boolean => rewound.has(game);
export const markRewound = (game: string): void => void rewound.add(game);

/** The answer to the error at `ply` has been acted on the board once already. */
export const hasActed = (game: string, ply: number): boolean => acted.has(`${game}:${ply}`);
export const markActed = (game: string, ply: number): void => void acted.add(`${game}:${ply}`);

/** The moment at `ply` has been on the board in this visit: «Prossimo momento» does not lead to it again. */
export const hasSeen = (game: string, ply: number): boolean => seen.has(`${game}:${ply}`);
export const markSeen = (game: string, ply: number): void => void seen.add(`${game}:${ply}`);

/** For the tests: a new visit. */
export function forgetVisit(): void {
  rewound.clear();
  acted.clear();
  seen.clear();
}
