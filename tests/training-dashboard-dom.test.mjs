import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { React, act, dom, loadComponent, mount, click, settle, deferred } from './helpers/react-dom-harness.mjs';

let view;
afterEach(async () => { if (view) await view.unmount(); view = null; });
after(() => dom.window.close());
const firstRole = { id: 2, name: 'Learner', role: 'user', selectedRoleId: 1 };
const secondRole = { ...firstRole, selectedRoleId: 2 };
const courseA = { id: 1, title: 'Role A course', slug: 'role-a', isUnlocked: true, estimatedMinutes: 1 };
const courseB = { id: 2, title: 'Role B course', slug: 'role-b', isUnlocked: true, estimatedMinutes: 1 };

async function dashboard(getTrainingCourses) {
  let currentUser = firstRole;
  const Component = await loadComponent('src/app/training/page.jsx', {
    'next/link': ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children),
    '@/components/AuthGuard': ({ children }) => children,
    '@/components/RolePicker': ({ onSelected }) => React.createElement('button', {
      type: 'button',
      onClick: () => { currentUser = secondRole; onSelected(secondRole); },
    }, 'Choose role B'),
    '@/lib/auth': { getCurrentUser: () => currentUser, refreshCurrentUser: async () => currentUser },
    '@/lib/content': { getTrainingCourses },
    '@/lib/icons': { CourseIcon: () => null },
    '@/lib/trainingData': { trainingFields: [{ ...courseA, title: 'Invented offline course' }] },
  });
  view = await mount(Component);
  return view;
}

test('an empty authorized catalogue stays empty instead of inventing unlocked courses', async () => {
  await dashboard(async () => []);
  assert.match(view.container.textContent, /No training modules are available/);
  assert.equal(view.container.querySelectorAll('a[href^="/training/"]').length, 0);
  assert.doesNotMatch(view.container.textContent, /Invented offline course|built-in course/);
});

test('catalogue errors show a retry and do not create fictional training links', async () => {
  let failed = true;
  await dashboard(async () => {
    if (failed) throw new Error('The service is unavailable.');
    return [courseB];
  });
  assert.match(view.container.textContent, /The service is unavailable/);
  assert.equal(view.container.querySelectorAll('a[href^="/training/"]').length, 0);
  failed = false;
  const retry = [...view.container.querySelectorAll('button')].find((item) => item.textContent === 'Retry');
  await click(retry);
  assert.equal(view.container.querySelectorAll('a[href="/training/role-b"]').length, 1);
  assert.doesNotMatch(view.container.textContent, /The service is unavailable|Invented offline course/);
});

test('a delayed catalogue from the previous role cannot replace the current role catalogue', async () => {
  const stale = deferred();
  let calls = 0;
  await dashboard(async () => {
    calls += 1;
    if (calls === 1) return [courseA];
    if (calls === 2) return stale.promise;
    return [courseB];
  });
  await act(async () => { window.dispatchEvent(new dom.window.Event('focus')); });
  await settle();
  await click([...view.container.querySelectorAll('button')].find((item) => item.textContent === 'Choose role B'));
  assert.equal(view.container.querySelectorAll('a[href="/training/role-b"]').length, 1);
  await act(async () => { stale.resolve([courseA]); });
  await settle();
  assert.equal(view.container.querySelectorAll('a[href="/training/role-b"]').length, 1);
  assert.equal(view.container.querySelectorAll('a[href="/training/role-a"]').length, 0);
});
