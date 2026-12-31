import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { act, dom, loadComponent, mount, click, settle, deferred } from './helpers/react-dom-harness.mjs';

const views = [];
afterEach(async () => { for (const view of views.splice(0)) await view.unmount(); });
after(() => dom.window.close());

const roles = [{ id: 1, name: 'Sales Officer' }, { id: 2, name: 'Calling Agent' }];
const users = [
  { id: 2, name: 'Learner A', email: 'a@example.test', role: 'user', roles: [roles[0]], totalTrainingSeconds: 0 },
  { id: 3, name: 'Learner B', email: 'b@example.test', role: 'user', roles: [roles[1]], totalTrainingSeconds: 0 },
];

function button(container, name) {
  const found = [...container.querySelectorAll('button')].find((element) => element.textContent.trim() === name);
  assert.ok(found, `Missing button: ${name}`);
  return found;
}
function userButton(container, name) {
  const found = [...container.querySelectorAll('button')].find((element) => element.textContent.includes(name));
  assert.ok(found, `Missing user: ${name}`);
  return found;
}
function roleCheckbox(container, name) {
  const label = [...container.querySelectorAll('label')].find((element) => element.textContent.includes(name));
  assert.ok(label, `Missing role: ${name}`);
  return label.querySelector('input');
}
async function render(syncUserRoles) {
  const Page = await loadComponent('src/app/admin/users/page.jsx', {
    '@/lib/auth': {
      getAllUsers: async () => users,
      getUserDetail: async (id) => ({
        user: users.find((user) => user.id === id),
        summary: { totalTrainingSeconds: 0, modulesCompleted: 0, modulesTotal: 0 },
        modules: [], visits: [], testAttempts: [],
      }),
      deleteUser: async () => { throw new Error('Deletion is not part of this test'); },
    },
    '@/lib/content': { getRoles: async () => roles, syncUserRoles },
    '@/components/ProgressCharts': { ActivityTrendChart: () => null, CompletionDonut: () => null, TimePerModuleChart: () => null },
    '@/components/UserActivityPanel': { default: () => null },
  });
  const view = await mount(Page);
  views.push(view);
  return view;
}

test('a late assignment response for one learner cannot overwrite a different learner', async () => {
  const firstSave = deferred();
  const calls = [];
  const view = await render(async (id, ids) => {
    calls.push([id, ids]);
    if (id === 2) return firstSave.promise;
    return { ...users[1], roles: roles.filter((role) => ids.includes(role.id)), selectedRoleId: null };
  });
  await click(userButton(view.container, 'Learner A'));
  await click(button(view.container, 'Save roles'));
  await click(button(view.container, 'Back to users'));
  await click(userButton(view.container, 'Learner B'));
  assert.equal(roleCheckbox(view.container, 'Sales Officer').checked, false);
  assert.equal(roleCheckbox(view.container, 'Calling Agent').checked, true);
  await act(async () => { firstSave.resolve({ ...users[0], roles: [roles[0]], selectedRoleId: null }); });
  await settle();
  assert.equal(roleCheckbox(view.container, 'Sales Officer').checked, false);
  assert.equal(roleCheckbox(view.container, 'Calling Agent').checked, true);
  await click(button(view.container, 'Save roles'));
  assert.deepEqual(calls, [[2, [1]], [3, [2]]]);
});

test('assignment errors are displayed as errors regardless of their wording', async () => {
  const view = await render(async () => { throw new Error('This assignment is invalid.'); });
  await click(userButton(view.container, 'Learner A'));
  await click(button(view.container, 'Save roles'));
  assert.equal(view.container.querySelector('[role="alert"]').textContent, 'This assignment is invalid.');
  assert.equal(roleCheckbox(view.container, 'Sales Officer').checked, true);
});
