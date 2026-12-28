import { describe, expect, it } from 'vitest';

import { authorizeUrl, challengeFor, randomString, readReturn, redirectUri, withoutReturn } from './pkce';

describe('PKCE', () => {
  it('hashes the verifier as RFC 7636 says', async () => {
    // Appendix B of the RFC.
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('makes verifiers of the allowed length and alphabet, never twice the same', () => {
    const a = randomString();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomString()).not.toBe(a);
  });

  it('asks Lichess for playing and for the puzzles, and nothing else: never for the Studies', () => {
    const url = new URL(authorizeUrl('https://sciassa.github.io/scacchi/', 'abc', 'xyz'));
    expect(url.origin + url.pathname).toBe('https://lichess.org/oauth');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'sciassa-scacchi',
      redirect_uri: 'https://sciassa.github.io/scacchi/',
      code_challenge_method: 'S256',
      code_challenge: 'abc',
      scope: 'board:play challenge:read challenge:write puzzle:read puzzle:write',
      state: 'xyz',
    });
  });

  it('sends the user back to the page, without query or hash', () => {
    expect(redirectUri({ origin: 'https://sciassa.github.io', pathname: '/scacchi/' })).toBe(
      'https://sciassa.github.io/scacchi/',
    );
    expect(redirectUri({ origin: 'http://localhost:5173', pathname: '/' })).toBe('http://localhost:5173/');
  });
});

describe('coming back from Lichess', () => {
  it('reads a code, a refusal, or nothing', () => {
    expect(readReturn('?code=liu_1&state=s')).toEqual({ type: 'code', code: 'liu_1', state: 's' });
    expect(readReturn('?error=access_denied&error_description=no&state=s')).toEqual({
      type: 'error',
      error: 'access_denied',
      state: 's',
    });
    expect(readReturn('?demo')).toBeNull();
    expect(readReturn('')).toBeNull();
  });

  it('cleans the address and keeps what was ours', () => {
    expect(withoutReturn('?code=liu_1&state=s')).toBe('');
    expect(withoutReturn('?fps&code=liu_1&state=s')).toBe('?fps');
    expect(withoutReturn('?error=access_denied&error_description=x&state=s&demo')).toBe('?demo');
  });
});
