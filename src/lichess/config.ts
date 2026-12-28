/** Where Lichess lives and who we say we are. Nothing here is a secret. */
export const LICHESS = 'https://lichess.org';
/** Opening statistics: it wants the token too. */
export const EXPLORER = 'https://explorer.lichess.org';
/** Endgame tablebases: open to everybody, and the token never goes there. */
export const TABLEBASE = 'https://tablebase.lichess.org';

/** OAuth needs no registration: any unique string identifies the app. */
export const CLIENT_ID = 'sciassa-scacchi';

/** What playing needs. A token from before the other sections has only these. */
export const SCOPES = ['board:play', 'challenge:read', 'challenge:write'] as const;
/** Asked later, the first time a section needs them. */
export const PUZZLE_SCOPES = ['puzzle:read', 'puzzle:write'] as const;
export type Scope = (typeof SCOPES)[number] | (typeof PUZZLE_SCOPES)[number];
/**
 * A new login asks for everything at once; an older token is completed when a section needs it.
 * The Studies are not asked for any more: nothing here reads or writes them.
 */
export const ALL_SCOPES: readonly Scope[] = [...SCOPES, ...PUZZLE_SCOPES];
