import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import vm from 'node:vm';
import * as jose from 'jose';
import ts from 'typescript';

function loadSource(path, imports) {
  const source = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const instance = { exports: {} };
  vm.runInNewContext(source, {
    module: instance,
    exports: instance.exports,
    require(name) {
      if (!(name in imports)) throw new Error(`Unexpected import: ${name}`);
      return imports[name];
    },
    process: { env: { NODE_ENV: 'test', SESSION_SECRET: 'security-test-fixture-not-a-production-key' } },
    TextEncoder,
  });
  return instance.exports;
}

const user = {
  id: 'test-user', name: 'Parent', role: 'ADMIN', familyId: 'test-family',
  sessionVersion: 1, mustChangePassword: false, deletedAt: null,
  family: { approvalStatus: 'APPROVED' },
};
const session = {
  userId: user.id, name: user.name, role: user.role, familyId: user.familyId,
  sessionVersion: user.sessionVersion, mustChangePassword: false,
};
const cookieName = 'family-loan-session-v3';

function sessionHarness() {
  const rows = new Map();
  const jar = new Map();
  const requestHeaders = new Headers();
  const api = loadSource('lib/session.ts', {
    jose,
    'node:crypto': { randomUUID },
    'next/headers': {
      headers: async () => requestHeaders,
      cookies: async () => ({
        get: (name) => jar.has(name) ? { value: jar.get(name) } : undefined,
        set: (name, token) => jar.set(name, token),
      }),
    },
    '@/lib/billing': { isUserAllowedOnCurrentPlan: async () => true },
    '@/lib/prisma': {
      prisma: {
        user: { findUnique: async () => user },
        mobileSession: {
          deleteMany: async () => ({ count: 0 }),
          create: async ({ data }) => rows.set(data.id, { ...data, revokedAt: null }),
          findFirst: async ({ where }) => {
            const row = rows.get(where.id);
            return row?.userId === where.userId && !row.revokedAt && row.expiresAt > where.expiresAt.gt ? row : null;
          },
          updateMany: async ({ where, data }) => {
            const row = rows.get(where.id);
            if (!row || row.userId !== where.userId || row.revokedAt) return { count: 0 };
            Object.assign(row, data);
            return { count: 1 };
          },
        },
      },
    },
  });
  return { api, jar, requestHeaders, rows };
}

test('browser sign-out revokes only the current session on the server', async () => {
  const { api, jar } = sessionHarness();
  await api.createSession(session);
  const first = jar.get(cookieName);
  assert.equal((await api.getSession()).userId, user.id);

  jar.clear();
  await api.createSession(session);
  const second = jar.get(cookieName);
  await api.revokeRequestSessions({ headers: new Headers() });

  assert.equal(await api.getSession(), null);
  assert.notEqual(first, second);
  jar.set(cookieName, first);
  assert.equal((await api.getSession()).userId, user.id);
});

test('browser session renewal revokes the prior session', async () => {
  const { api, jar, rows } = sessionHarness();
  await api.createSession(session);
  const first = jose.decodeJwt(jar.get(cookieName));
  await api.createSession(session);
  assert.ok(rows.get(first.jti).revokedAt);
  assert.equal((await api.getSession()).userId, user.id);
});

test('native sessions still authenticate and revoke independently', async () => {
  const { api, requestHeaders } = sessionHarness();
  const token = await api.createMobileSessionToken(session);
  requestHeaders.set('authorization', `Bearer ${token}`);
  assert.equal((await api.getSession()).userId, user.id);
  await api.revokeRequestSessions({ headers: requestHeaders });
  assert.equal(await api.getSession(), null);
});

test('contact submissions honor the shared rate limit without sending email', async () => {
  let lookup;
  const { POST } = loadSource('app/api/contact/route.ts', {
    'next/server': { NextResponse: Response },
    resend: { Resend: class { constructor() { assert.fail('No mail should be sent.'); } } },
    '@/lib/rate-limit': {
      getClientIp: () => '192.0.2.1',
      checkRateLimit: async (input) => {
        lookup = input;
        return { allowed: false, retryAfterSeconds: 30 };
      },
      rateLimitResponse: (seconds) => new Response(null, { status: 429, headers: { 'Retry-After': String(seconds) } }),
    },
  });
  const response = await POST(new Request('https://example.test/contact', { method: 'POST' }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '30');
  assert.equal(lookup.scope, 'contact-ip');
  assert.equal(lookup.identity, '192.0.2.1');
  assert.equal(lookup.limit, 5);
  assert.equal(lookup.windowMs, 600_000);
});
