import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { React, act, dom, loadComponent, mount, settle, deferred } from './helpers/react-dom-harness.mjs';

let view;
afterEach(async () => { if (view) await view.unmount(); view = null; });
after(() => dom.window.close());

async function guard({ refresh, user = { id: 1, role: 'admin' }, adminOnly = true } = {}) {
  const paths = [];
  let currentUser = user;
  let pathname = '/admin';
  const router = { replace: (path) => paths.push(path) };
  const Component = await loadComponent('src/components/AuthGuard.jsx', {
    'next/navigation': { usePathname: () => pathname, useRouter: () => router },
    '@/lib/auth': { getCurrentUser: () => currentUser, refreshCurrentUser: refresh },
    '@/lib/api': { AUTH_SESSION_KEY: 'zd_auth' },
  });
  const props = { adminOnly, children: React.createElement('p', null, 'Authorized content') };
  view = await mount(Component, props);
  return {
    paths,
    setPath: async (next) => { pathname = next; await view.rerender(props); },
    setUser: async (next) => {
      currentUser = next;
      await act(async () => { window.dispatchEvent(new dom.window.CustomEvent('zd:auth-change')); });
      await settle();
    },
  };
}

test('logout invalidates a pending guard check before its old user can authorize content', async () => {
  const pending = deferred();
  const state = await guard({ refresh: async () => pending.promise });
  await state.setUser(null);
  await act(async () => { pending.resolve({ id: 1, role: 'admin' }); });
  await settle();
  assert.deepEqual(state.paths, ['/login?next=%2Fadmin']);
  assert.doesNotMatch(view.container.textContent, /Authorized content/);
});

test('an obsolete guard request cannot redirect after navigation has been authorized', async () => {
  const first = deferred();
  let calls = 0;
  const state = await guard({ refresh: async () => ++calls === 1 ? first.promise : { id: 1, role: 'admin' } });
  await state.setPath('/admin/roles');
  assert.match(view.container.textContent, /Authorized content/);
  await act(async () => { first.resolve(null); });
  await settle();
  assert.deepEqual(state.paths, []);
  assert.match(view.container.textContent, /Authorized content/);
});

test('a guard that has unmounted does not redirect when its pending check finishes', async () => {
  const pending = deferred();
  const state = await guard({ refresh: async () => pending.promise });
  await view.unmount();
  view = null;
  await act(async () => { pending.resolve(null); });
  await settle();
  assert.deepEqual(state.paths, []);
});

test('unrelated theme storage events do not restart account verification', async () => {
  let calls = 0;
  await guard({ refresh: async () => { calls += 1; return { id: 1, role: 'admin' }; } });
  await act(async () => { window.dispatchEvent(new dom.window.StorageEvent('storage', { key: 'zd_theme', newValue: 'dark' })); });
  await settle();
  assert.equal(calls, 1);
});

test('a learner remains excluded from admin content', async () => {
  const user = { id: 2, role: 'user' };
  const state = await guard({ refresh: async () => user, user });
  assert.deepEqual(state.paths, ['/training']);
  assert.doesNotMatch(view.container.textContent, /Authorized content/);
});
