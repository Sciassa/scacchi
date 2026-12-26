/**
 * OAuth2 with PKCE (RFC 7636), with nothing but WebCrypto.
 * The verifier never leaves the browser; Lichess only sees its hash.
 */
import { ALL_SCOPES, CLIENT_ID, LICHESS } from './config';

function base64url(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A random string safe in an address: 43 characters for 32 bytes. */
export function randomString(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** `BASE64URL(SHA256(verifier))`, the only method Lichess accepts. */
export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** The address of this page without query or hash: where Lichess sends the user back. */
export function redirectUri(at: { origin: string; pathname: string } = location): string {
  return at.origin + at.pathname;
}

export function authorizeUrl(redirect: string, challenge: string, state: string, scopes: readonly string[] = ALL_SCOPES): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirect,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: scopes.join(' '),
    state,
  });
  return `${LICHESS}/oauth?${params}`;
}

/** What Lichess appended to the address when it sent the user back, if anything. */
export type OAuthReturn =
  | { readonly type: 'code'; readonly code: string; readonly state: string }
  | { readonly type: 'error'; readonly error: string; readonly state: string };

export function readReturn(search: string): OAuthReturn | null {
  const params = new URLSearchParams(search);
  const state = params.get('state') ?? '';
  const error = params.get('error');
  if (error) return { type: 'error', error, state };
  const code = params.get('code');
  return code ? { type: 'code', code, state } : null;
}

/** The same query without what Lichess added: nothing of the login stays in the address. */
export function withoutReturn(search: string): string {
  const params = new URLSearchParams(search);
  for (const name of ['code', 'state', 'error', 'error_description']) params.delete(name);
  const rest = params.toString().replace(/=(?=&|$)/g, '');
  return rest ? `?${rest}` : '';
}
