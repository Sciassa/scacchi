/** Where Lichess lives and who we say we are. Nothing here is a secret. */
export const LICHESS = 'https://lichess.org';

/** OAuth needs no registration: any unique string identifies the app. */
export const CLIENT_ID = 'sciassa-scacchi';

/** Only what playing needs. Ask for more only when a feature needs it. */
export const SCOPES = ['board:play', 'challenge:read', 'challenge:write'] as const;
