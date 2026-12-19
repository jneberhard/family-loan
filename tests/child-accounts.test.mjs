import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function route(file, current = null, count = 0) {
  const calls = { users: [], accounts: [], userUpdates: [] };
  const tx = {
    $queryRaw: async () => [],
    family: { findUnique: async () => ({ plan: 'FREE' }) },
    user: {
      create: async ({ data }) => { calls.users.push(data); return { id: 'login' }; },
      update: async (data) => { calls.userUpdates.push(data); },
    },
    loanAccount: {
      count: async () => count,
      findFirst: async () => current,
      create: async ({ data }) => { calls.accounts.push(data); return { id: 'ledger', ...data }; },
      update: async ({ data }) => { calls.accounts.push(data); return { id: 'ledger', ...data }; },
    },
  };
  class PrismaError extends Error {}
  const mocks = {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    'bcryptjs': { hash: async () => 'hash' },
    '@prisma/client': { Prisma: { PrismaClientKnownRequestError: PrismaError } },
    '@/lib/audit': { writeAudit: async () => {} },
    '@/lib/billing': { getFamilyLimits: () => ({ maxChildAccounts: 1 }), isAccountVisibleOnCurrentPlan: async () => true },
    '@/lib/prisma': { prisma: { ...tx, $transaction: async (callback) => callback(tx) } },
    '@/lib/session': { requireAdmin: async () => ({ userId: 'parent', familyId: 'family' }) },
    '@/lib/rate-limit': { checkRateLimit: async () => ({ allowed: true }), getClientIp: () => 'ip' },
  };
  const routeModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { exports: routeModule.exports, module: routeModule, require: (name) => {
    if (!(name in mocks)) throw new Error(`Unexpected import ${name}`);
    return mocks[name];
  } });
  return { ...routeModule.exports, calls };
}
const request = (body) => ({ json: async () => body });
const createFile = 'app/api/children/route.ts';
const editFile = 'app/api/children/[id]/route.ts';
const params = { params: Promise.resolve({ id: 'ledger' }) };

test('a child without email gets a ledger without a login or password', async () => {
  for (const email of [undefined, '', '   ']) {
    const api = route(createFile);
    const result = await api.POST(request({ name: ' Alex ', email, annualRate: 3 }));
    assert.equal(result.status, 201);
    assert.equal(api.calls.users.length, 0);
    assert.equal(result.body.email, '');
    assert.equal(result.body.name, 'Alex');
    assert.equal(result.body.childUserId, undefined);
  }
});
test('email login requires a valid email and a long temporary password', async () => {
  for (const body of [{ email: 'invalid', temporaryPassword: 'long-password' }, { email: 'alex@example.com' }]) {
    const api = route(createFile);
    assert.equal((await api.POST(request({ name: 'Alex', annualRate: 3, ...body }))).status, 400);
    assert.equal(api.calls.users.length, 0);
  }
  const api = route(createFile);
  const result = await api.POST(request({ name: 'Alex', annualRate: 3, email: ' ALEX@example.com ', temporaryPassword: 'long-password' }));
  assert.equal(result.status, 201);
  assert.equal(api.calls.users[0].email, 'alex@example.com');
  assert.equal(result.body.childUserId, 'login');
});
test('email-free ledgers still obey plan limits', async () => {
  const api = route(createFile, null, 1);
  assert.equal((await api.POST(request({ name: 'Alex', annualRate: 3 }))).status, 402);
  assert.equal(api.calls.accounts.length, 0);
});
test('an existing parent-managed ledger can gain a child login', async () => {
  const api = route(editFile, { id: 'ledger', childUser: null });
  assert.equal((await api.PATCH(request({ name: 'Alex', email: 'alex@example.com' }), params)).status, 400);
  assert.equal((await api.PATCH(request({ name: 'Alex', email: 'alex@example.com', temporaryPassword: 'long-password' }), params)).status, 200);
  assert.equal(api.calls.users.length, 1);
  assert.equal(api.calls.accounts.at(-1).childUserId, 'login');
});
test('removing email preserves the ledger and revokes child sign-in and reminders', async () => {
  const api = route(editFile, { id: 'ledger', childUser: { id: 'login', email: 'alex@example.com' } });
  assert.equal((await api.PATCH(request({ name: 'Alex', email: '' }), params)).status, 200);
  assert.equal(api.calls.accounts[0].childUserId, null);
  assert.equal(api.calls.accounts[0].balanceReminderDay, null);
  assert.equal(api.calls.userUpdates[0].data.sessionVersion.increment, 1);
  assert.ok(api.calls.userUpdates[0].data.deletedAt);
});
