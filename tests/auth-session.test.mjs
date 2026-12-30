import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, afterEach, beforeEach, test } from 'node:test';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('', { url: 'https://portal.example.test/' });
globalThis.window = dom.window;
globalThis.CustomEvent = dom.window.CustomEvent;
const apiSource = `${await readFile(new URL('../src/lib/api.js', import.meta.url), 'utf8')}\n//# sourceURL=api-under-test.js`;
const apiUrl = `data:text/javascript;base64,${Buffer.from(apiSource).toString('base64')}`;
const api = await import(apiUrl);
const authSource = (await readFile(new URL('../src/lib/auth.js', import.meta.url), 'utf8'))
  .replace('"@/lib/api"', JSON.stringify(apiUrl)) + '\n//# sourceURL=auth-under-test.js';
const auth = await import(`data:text/javascript;base64,${Buffer.from(authSource).toString('base64')}`);
const originalFetch = globalThis.fetch;
const alice = { id: 2, name: 'Learner A', role: 'user', roles: [{ id: 1 }, { id: 2 }], selectedRoleId: 1 };
const bob = { id: 3, name: 'Learner B', role: 'user', roles: [], selectedRoleId: null };

function deferred() {
  let resolve;
  const promise = new Promise((yes) => { resolve = yes; });
  return { promise, resolve };
}

beforeEach(() => {
  window.localStorage.clear();
  globalThis.fetch = async () => { throw new Error('Unexpected test request'); };
});
afterEach(() => {
  window.localStorage.clear();
  globalThis.fetch = originalFetch;
});
after(() => dom.window.close());

test('a late account refresh cannot restore a session after logout', async () => {
  api.saveAuthSession({ token: 'token-a', user: alice });
  const accountResponse = deferred();
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.headers.Authorization]);
    if (url === '/api/auth/me') return accountResponse.promise;
    if (url === '/api/auth/logout') return new Response(null, { status: 204 });
    throw new Error(`Unexpected request: ${url}`);
  };
  const refresh = auth.refreshCurrentUser();
  auth.logout();
  assert.equal(api.getStoredSession(), null);
  accountResponse.resolve(Response.json({ user: alice }));
  assert.equal(await refresh, null);
  assert.equal(api.getStoredSession(), null);
  assert.deepEqual(calls, [['/api/auth/me', 'Bearer token-a'], ['/api/auth/logout', 'Bearer token-a']]);
});

test('an expired response from an old token cannot clear a newer login', async () => {
  api.saveAuthSession({ token: 'token-a', user: alice });
  const accountResponse = deferred();
  globalThis.fetch = async (url) => {
    if (url === '/api/auth/me') return accountResponse.promise;
    if (url === '/api/auth/login') return Response.json({ token: 'token-b', user: bob });
    throw new Error(`Unexpected request: ${url}`);
  };
  const refresh = auth.refreshCurrentUser();
  assert.equal((await auth.login('b@example.test', 'test-only-password')).success, true);
  accountResponse.resolve(Response.json({ message: 'Unauthenticated' }, { status: 401 }));
  assert.deepEqual(await refresh, bob);
  assert.deepEqual(api.getStoredSession(), { token: 'token-b', user: bob });
});

test('role selection cannot replace the user in a different session', async () => {
  api.saveAuthSession({ token: 'token-a', user: alice });
  const roleResponse = deferred();
  globalThis.fetch = async (url, options) => {
    if (url === '/api/auth/select-role') {
      assert.equal(options.headers.Authorization, 'Bearer token-a');
      return roleResponse.promise;
    }
    if (url === '/api/auth/login') return Response.json({ token: 'token-b', user: bob });
    throw new Error(`Unexpected request: ${url}`);
  };
  const selection = auth.selectRole(2);
  await auth.login('b@example.test', 'test-only-password');
  roleResponse.resolve(Response.json({ user: { ...alice, selectedRoleId: 2 } }));
  assert.equal((await selection).success, false);
  assert.deepEqual(api.getStoredSession(), { token: 'token-b', user: bob });
});

test('a background refresh started before a role change cannot undo that selection', async () => {
  api.saveAuthSession({ token: 'token-a', user: alice });
  const accountResponse = deferred();
  const selectedUser = { ...alice, selectedRoleId: 2 };
  globalThis.fetch = async (url) => {
    if (url === '/api/auth/me') return accountResponse.promise;
    if (url === '/api/auth/select-role') return Response.json({ user: selectedUser });
    throw new Error(`Unexpected request: ${url}`);
  };
  const refresh = auth.refreshCurrentUser();
  assert.equal((await auth.selectRole(2)).success, true);
  accountResponse.resolve(Response.json({ user: alice }));
  assert.deepEqual(await refresh, selectedUser);
  assert.deepEqual(auth.getCurrentUser(), selectedUser);
});

test('logout while login is pending prevents a late login from restoring the session', async () => {
  const loginResponse = deferred();
  globalThis.fetch = async () => loginResponse.promise;
  const pendingLogin = auth.login('a@example.test', 'test-only-password');
  auth.logout();
  loginResponse.resolve(Response.json({ token: 'token-a', user: alice }));
  assert.equal((await pendingLogin).success, false);
  assert.equal(api.getStoredSession(), null);
});

test('a same-token role update saved by another tab is not overwritten by a stale refresh', async () => {
  api.saveAuthSession({ token: 'token-a', user: alice });
  const accountResponse = deferred();
  globalThis.fetch = async () => accountResponse.promise;
  const refresh = auth.refreshCurrentUser();
  const updatedUser = { ...alice, selectedRoleId: 2 };
  // Another tab writes storage directly; it cannot increment this tab's in-memory operation counter.
  window.localStorage.setItem('zd_auth', JSON.stringify({ token: 'token-a', user: updatedUser }));
  accountResponse.resolve(Response.json({ user: alice }));
  assert.deepEqual(await refresh, updatedUser);
  assert.deepEqual(api.getStoredSession(), { token: 'token-a', user: updatedUser });
});

test('current-session authentication errors clear that session while transient errors preserve it', async () => {
  api.saveAuthSession({ token: 'token-a', user: alice });
  globalThis.fetch = async () => Response.json({ message: 'Unavailable' }, { status: 503 });
  await assert.rejects(auth.refreshCurrentUser(), (error) => error.status === 503);
  assert.equal(api.getStoredSession().token, 'token-a');
  globalThis.fetch = async () => Response.json({ message: 'Unauthenticated' }, { status: 401 });
  await assert.rejects(auth.refreshCurrentUser(), (error) => error.status === 401);
  assert.equal(api.getStoredSession(), null);
});
