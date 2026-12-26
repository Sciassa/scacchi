/** Where Lichess lives and who we say we are. Nothing here is a secret. */
export const LICHESS = 'https://lichess.org';
/** Opening statistics: it wants the token too. */
export const EXPLORER = 'https://explorer.lichess.org';
/** Endgame tablebases: open to everybody, and the token never goes there. */
export const TABLEBASE = 'https://tablebase.lichess.org';

/** OAuth needs no registration: any unique string identifies the app. */
export const CLIENT_ID = 'sciassa-scacchi';

/** What playing needs: asked at the first login. */
export const SCOPES = ['board:play', 'challenge:read', 'challenge:write'] as const;
/** Asked later, the first time a section needs them. */
export const PUZZLE_SCOPES = ['puzzle:read', 'puzzle:write'] as const;
export const STUDY_SCOPES = ['study:read', 'study:write'] as const;
export type Scope = (typeof SCOPES)[number] | (typeof PUZZLE_SCOPES)[number] | (typeof STUDY_SCOPES)[number];
