import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { WorkerEnv } from './types';
import {
  AUTH_SESSION_COOKIE_NAME,
  buildAuthSessionSetCookieHeader,
  buildDualIdentityActorKeys,
  constantTimeEqual,
  handleAuthApiRequest,
  handleInternalUserSummary,
  parseCookieHeader,
  resolveSessionSecret,
  sealAuthSessionCookie,
  unsealAuthSessionCookie,
  verifyVzBearerIdentity,
} from './vzAuth';

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function createEs256Signer() {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as Record<
    string,
    unknown
  >;
  const kid = 'vzaccounts-es256-test';

  const signJwt = async (payload: Record<string, unknown>) => {
    const header = { alg: 'ES256', typ: 'JWT', kid };
    const enc = new TextEncoder();
    const signingInput = `${toBase64Url(enc.encode(JSON.stringify(header)))}.${toBase64Url(
      enc.encode(JSON.stringify(payload))
    )}`;
    const sig = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      keyPair.privateKey,
      enc.encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
  };

  return {
    jwks: {
      keys: [{ ...publicJwk, use: 'sig', alg: 'ES256', kid }],
    },
    signJwt,
  };
}

function makeBaseEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    ASSETS: { fetch: async () => new Response('Not Found', { status: 404 }) },
    APP_DOMAIN: 'green.vz.gay',
    VZ_ACCOUNTS_ISSUER: 'https://accounts.vz.gay',
    VITE_VZ_OIDC_CLIENT_ID: 'vzgreen',
    ALLOWED_ORIGINS: 'https://green.vz.gay,https://vz.gay,https://myaccount.vz.gay',
    ...overrides,
  };
}

test('wrangler.toml and vzOidc.ts enforce VZACCOUNTS Service Binding, global_fetch_strictly_public, exact /auth/callback URI, and zero VZ_ECOSYSTEM_SHARED_SECRET', () => {
  const wranglerToml = fs.readFileSync(path.resolve(process.cwd(), 'wrangler.toml'), 'utf-8');
  assert.match(wranglerToml, /compatibility_flags\s*=\s*\[.*"global_fetch_strictly_public".*\]/);
  assert.match(wranglerToml, /compatibility_flags\s*=\s*\[.*"nodejs_compat".*\]/);
  assert.match(wranglerToml, /\[\[services\]\][\s\S]*binding\s*=\s*"VZACCOUNTS"[\s\S]*service\s*=\s*"vzaccounts"/);
  assert.match(wranglerToml, /run_worker_first\s*=\s*\[.*"\/api\/\*".*"\/internal\/\*".*\]/);
  assert.doesNotMatch(wranglerToml, /^\s*VZ_ECOSYSTEM_SHARED_SECRET\s*=/m);

  const vzOidcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/vzOidc.ts'), 'utf-8');
  assert.match(vzOidcSrc, /\/auth\/callback/);
  assert.match(vzOidcSrc, /'openid profile email'/);
  assert.match(vzOidcSrc, /\/api\/auth\/exchange/);
  assert.match(vzOidcSrc, /\/api\/auth\/session/);
  assert.match(vzOidcSrc, /\/api\/auth\/logout/);
});

test('resolveSessionSecret prioritizes SESSION_SECRET, falls back to INTERNAL_RPC_SECRET, and fails closed when unset', () => {
  assert.equal(
    resolveSessionSecret(
      makeBaseEnv({
        SESSION_SECRET: 'unique-session-secret-32-chars-minimum',
        INTERNAL_RPC_SECRET: 'shared-internal-rpc-secret-32-chars',
      })
    ),
    'unique-session-secret-32-chars-minimum'
  );
  assert.equal(
    resolveSessionSecret(
      makeBaseEnv({
        INTERNAL_RPC_SECRET: 'shared-internal-rpc-secret-32-chars',
      })
    ),
    'shared-internal-rpc-secret-32-chars'
  );
  assert.equal(resolveSessionSecret(makeBaseEnv()), '');
});

test('AES-256-GCM sealed HttpOnly session cookie round-trips, rejects tampering/expiry, and emits hardened attributes', async () => {
  const secret = 'test-session-secret-0123456789abcdef';
  const payload = {
    accessToken: 'eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.signature_part_012345',
    idToken: null,
    expiresAt: Date.now() + 3600_000,
    user: {
      sub: 'vz_user_42',
      email: 'relawan@example.com',
      vzMail: 'relawan@vz.gay',
      emailVerified: true,
      name: 'Relawan Rimba',
    },
  };

  const sealed = await sealAuthSessionCookie(payload, secret);
  assert.ok(sealed && sealed.startsWith('v1.'));

  const unsealed = await unsealAuthSessionCookie(sealed, secret);
  assert.deepEqual(unsealed?.user, payload.user);
  assert.equal(unsealed?.accessToken, payload.accessToken);

  // Tampered ciphertext must fail authentication
  const tampered = `${sealed.slice(0, -4)}AAAA`;
  assert.equal(await unsealAuthSessionCookie(tampered, secret), null);

  // Wrong secret must fail
  assert.equal(await unsealAuthSessionCookie(sealed, 'wrong-secret-0123456789abcdef'), null);

  // Expired session must fail
  assert.equal(
    await unsealAuthSessionCookie(sealed, secret, payload.expiresAt + 1000),
    null
  );

  // Cookie header attributes on HTTPS vs localhost HTTP
  const httpsCookie = buildAuthSessionSetCookieHeader(
    sealed,
    new Request('https://green.vz.gay/api/auth/exchange'),
    3600
  );
  assert.match(httpsCookie, /HttpOnly/);
  assert.match(httpsCookie, /Secure/);
  assert.match(httpsCookie, /SameSite=None/);
  assert.match(httpsCookie, /Partitioned/);

  const httpCookie = buildAuthSessionSetCookieHeader(
    sealed,
    new Request('http://127.0.0.1:3000/api/auth/exchange'),
    3600
  );
  assert.match(httpCookie, /HttpOnly/);
  assert.match(httpCookie, /SameSite=Lax/);
  assert.doesNotMatch(httpCookie, /Secure/);
});

test('End-to-end ES256 JWKS, VZACCOUNTS Service Binding exchange, HttpOnly reload restore, and /oauth/revoke logout', async () => {
  const { jwks, signJwt } = await createEs256Signer();
  const nowSec = Math.floor(Date.now() / 1000);
  const nonce = 'nonce_pkce_test_1234567890';
  let revokedToken = '';

  const accessToken = await signJwt({
    iss: 'https://accounts.vz.gay',
    sub: 'vz_u_998877',
    aud: 'vzgreen',
    scope: 'openid profile email',
    iat: nowSec,
    exp: nowSec + 3600,
  });

  const wrongAudienceToken = await signJwt({
    iss: 'https://accounts.vz.gay',
    sub: 'vz_u_998877',
    aud: 'vzmail',
    scope: 'openid profile email',
    iat: nowSec,
    exp: nowSec + 3600,
  });

  const idToken = await signJwt({
    iss: 'https://accounts.vz.gay',
    sub: 'vz_u_998877',
    aud: 'vzgreen',
    nonce,
    iat: nowSec,
    exp: nowSec + 3600,
    preferred_username: 'rimba.kalimantan',
    name: 'Rimba Kalimantan',
    email: 'rimba@example.com',
    email_verified: true,
    vz_mail: 'rimba@vz.gay',
  });

  const env = makeBaseEnv({
    INTERNAL_RPC_SECRET: 'internal-rpc-secret-32-chars-ok!!',
    VZACCOUNTS: {
      fetch: async (req: Request) => {
        const u = new URL(req.url);
        if (u.pathname === '/.well-known/jwks.json') {
          return new Response(JSON.stringify(jwks), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (u.pathname === '/oauth/token' && req.method === 'POST') {
          const body = new URLSearchParams(await req.text());
          assert.equal(body.get('client_id'), 'vzgreen');
          assert.equal(body.get('redirect_uri'), 'https://green.vz.gay/auth/callback');
          return new Response(
            JSON.stringify({
              token_type: 'Bearer',
              expires_in: 3600,
              access_token: accessToken,
              id_token: idToken,
              scope: 'openid profile email',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.pathname === '/oauth/userinfo') {
          return new Response(
            JSON.stringify({
              sub: 'vz_u_998877',
              preferred_username: 'rimba.kalimantan',
              name: 'Rimba Kalimantan',
              email: 'rimba@example.com',
              email_verified: true,
              vz_mail: 'rimba@vz.gay',
              legacy_sub: 'auth0|legacy_rimba_1',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.pathname === '/oauth/revoke' && req.method === 'POST') {
          const form = new URLSearchParams(await req.text());
          revokedToken = form.get('token') || '';
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      },
    },
  });

  // 1. Cross-origin POST /api/auth/exchange without X-Requested-With is blocked (CSRF)
  const csrfRes = await handleAuthApiRequest(
    new Request('https://green.vz.gay/api/auth/exchange', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
    env,
    {}
  );
  assert.equal(csrfRes?.status, 403);

  // 2. Valid PKCE exchange via VZACCOUNTS Service Binding seals HttpOnly cookie
  const exchangeRes = await handleAuthApiRequest(
    new Request('https://green.vz.gay/api/auth/exchange', {
      method: 'POST',
      headers: {
        Origin: 'https://green.vz.gay',
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: 'valid_auth_code_123456',
        codeVerifier: 'v'.repeat(48),
        redirectUri: 'https://green.vz.gay/auth/callback',
        nonce,
      }),
    }),
    env,
    {}
  );
  assert.equal(exchangeRes?.status, 200);
  const setCookie = exchangeRes?.headers.get('Set-Cookie') || '';
  assert.ok(setCookie.includes(`${AUTH_SESSION_COOKIE_NAME}=`));
  assert.equal(exchangeRes?.headers.get('Cache-Control'), 'no-store');
  const exchangeBody = (await exchangeRes?.json()) as {
    ok: boolean;
    sessionPersisted: boolean;
    user: { sub: string; vzMail: string; legacyAuth0Sub: string };
  };
  assert.equal(exchangeBody.ok, true);
  assert.equal(exchangeBody.sessionPersisted, true);
  assert.equal(exchangeBody.user.sub, 'vz_u_998877');
  assert.equal(exchangeBody.user.vzMail, 'rimba@vz.gay');
  assert.equal(exchangeBody.user.legacyAuth0Sub, 'auth0|legacy_rimba_1');

  const cookiePair = setCookie.split(';')[0];
  assert.ok(parseCookieHeader(cookiePair, AUTH_SESSION_COOKIE_NAME));

  // 3. Page reload: GET /api/auth/session restores session cleanly from HttpOnly cookie
  const sessionRes = await handleAuthApiRequest(
    new Request('https://green.vz.gay/api/auth/session', {
      method: 'GET',
      headers: { Cookie: cookiePair },
    }),
    env,
    {}
  );
  assert.equal(sessionRes?.status, 200);
  const sessionBody = (await sessionRes?.json()) as {
    authenticated: boolean;
    accessToken: string;
    user: { sub: string };
  };
  assert.equal(sessionBody.authenticated, true);
  assert.equal(sessionBody.accessToken, accessToken);
  assert.equal(sessionBody.user.sub, 'vz_u_998877');

  // 4. Bearer ES256 verification enriches via /oauth/userinfo and rejects wrong audience
  const verified = await verifyVzBearerIdentity(
    new Request('https://green.vz.gay/api/carbon', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
    env
  );
  assert.equal(verified?.vzSub, 'vz_u_998877');
  assert.equal(verified?.primaryEmail, 'rimba@example.com');
  assert.equal(verified?.vzMail, 'rimba@vz.gay');
  assert.ok(verified?.candidateActorKeys.includes('sso_auth0_legacy_rimba_1'));

  const rejectedAud = await verifyVzBearerIdentity(
    new Request('https://green.vz.gay/api/carbon', {
      headers: { Authorization: `Bearer ${wrongAudienceToken}` },
    }),
    env
  );
  assert.equal(rejectedAud, null);

  // 5. Logout revokes upstream token at VZACCOUNTS /oauth/revoke and clears HttpOnly cookie
  const logoutRes = await handleAuthApiRequest(
    new Request('https://green.vz.gay/api/auth/logout', {
      method: 'POST',
      headers: {
        Origin: 'https://green.vz.gay',
        'X-Requested-With': 'XMLHttpRequest',
        Cookie: cookiePair,
      },
    }),
    env,
    {}
  );
  assert.equal(logoutRes?.status, 200);
  assert.equal(revokedToken, accessToken);
  assert.match(logoutRes?.headers.get('Set-Cookie') || '', /Max-Age=0/);
});

test('GET /internal/v1/user-summary fails closed without secret, verifies constant-time secret, and returns standardized read-only JSON', async () => {
  assert.equal(constantTimeEqual('abc', 'abc'), true);
  assert.equal(constantTimeEqual('abc', 'abd'), false);
  assert.equal(constantTimeEqual('', ''), false);

  const keys = buildDualIdentityActorKeys({
    vzSub: 'vz_123',
    legacyAuth0Sub: 'auth0|old_123',
    primaryEmail: 'User@Example.com',
    vzMail: 'user@vz.gay',
  });
  assert.ok(keys.includes('sso_vz_123'));
  assert.ok(keys.includes('sso_auth0_old_123'));
  assert.ok(keys.includes('user@example.com'));
  assert.ok(keys.includes('user@vz.gay'));

  // Missing INTERNAL_RPC_SECRET -> 503 fail-closed
  const noSecretRes = await handleInternalUserSummary(
    new Request('https://green.vz.gay/internal/v1/user-summary'),
    makeBaseEnv()
  );
  assert.equal(noSecretRes.status, 503);
  assert.equal(noSecretRes.headers.get('Cache-Control'), 'no-store');
  assert.equal(noSecretRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');

  // Wrong secret -> 401
  const badSecretRes = await handleInternalUserSummary(
    new Request('https://green.vz.gay/internal/v1/user-summary', {
      headers: { 'X-VZ-Internal-Secret': 'wrong' },
    }),
    makeBaseEnv({ INTERNAL_RPC_SECRET: 'real-secret-value-123456' })
  );
  assert.equal(badSecretRes.status, 401);

  // Valid secret + identity headers -> 200 standardized summary JSON
  const okRes = await handleInternalUserSummary(
    new Request('https://green.vz.gay/internal/v1/user-summary', {
      headers: {
        'X-VZ-Internal-Secret': 'real-secret-value-123456',
        'X-VZ-User-Sub': 'vz_123',
      },
    }),
    makeBaseEnv({ INTERNAL_RPC_SECRET: 'real-secret-value-123456' })
  );
  assert.equal(okRes.status, 200);
  const summary = (await okRes.json()) as {
    serviceId: string;
    status: string;
    itemCount: number;
    highlights: Array<{ label: string; value: string }>;
  };
  assert.equal(summary.serviceId, 'vzgreen');
  assert.equal(summary.status, 'active');
  assert.equal(summary.itemCount, 0);
  assert.equal(summary.highlights.length, 3);
});
