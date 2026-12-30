import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { React, act, dom, loadComponent, mount, setInputValue, click, settle, deferred } from './helpers/react-dom-harness.mjs';
import * as pdfAccess from '../src/lib/pdf-access.mjs';

const views = [];
afterEach(async () => {
  for (const view of views.splice(0)) await view.unmount();
});
after(() => dom.window.close());

async function render(Component, props) {
  const view = await mount(Component, props);
  views.push(view);
  return view;
}

function button(container, name) {
  return [...container.querySelectorAll('button')].find((element) => (element.getAttribute('aria-label') || element.textContent.trim()) === name);
}
function input(container, name) {
  const label = [...container.querySelectorAll('label')].find((element) => element.querySelector('span')?.textContent.trim() === name);
  assert.ok(label, `Missing input label: ${name}`);
  return label.querySelector('input');
}
function card(container, name) {
  const heading = [...container.querySelectorAll('h3')].find((element) => element.textContent === name);
  assert.ok(heading, `Missing role card: ${name}`);
  return heading.closest('article');
}

function fakeDocument(id = 'document') {
  const renders = [];
  const pages = new Map();
  const pendingPages = new Map();
  const doc = {
    numPages: 3,
    getPage(number) { return pendingPages.get(number)?.promise || Promise.resolve(page(number)); },
  };
  function page(number) {
    if (!pages.has(number)) pages.set(number, {
      getViewport({ scale }) { return { width: 400 * scale, height: 500 * scale }; },
      async getTextContent() { return { items: [{ str: `Page ${number} training`, hasEOL: true }] }; },
      render({ canvasContext }) {
        assert.ok(canvasContext.canvas.isConnected, 'PDF.js must receive a mounted canvas');
        const call = { number, canvas: canvasContext.canvas, cancelled: false };
        renders.push(call);
        return {
          promise: Promise.resolve().then(() => {
            if (!call.cancelled) {
              canvasContext.canvas.dataset.document = id;
              canvasContext.canvas.dataset.page = String(number);
            }
          }),
          cancel() { call.cancelled = true; },
        };
      },
    });
    return pages.get(number);
  }
  return { doc, page, renders, pendingPages };
}

function fakePdfEngine(load = () => Promise.resolve(fakeDocument().doc)) {
  const loads = [];
  const engine = {
    version: 'test-version',
    GlobalWorkerOptions: { workerSrc: './pdf.worker.mjs' },
    getDocument(options) {
      const request = { options, destroyed: false };
      loads.push(request);
      return {
        promise: load(options, loads.length),
        async destroy() { request.destroyed = true; },
      };
    },
  };
  return { engine, loads };
}

const resource = { id: 10, title: 'Reading PDF', type: 'pdf', url: '/storage/test.pdf', isUnlocked: true, requiredMinutes: 1 };
async function pdfComponent(engine, translate = async () => 'Translation', token = 'pdf-test-token') {
  return loadComponent('src/components/PdfViewer.jsx', {
    'pdfjs-dist': engine,
    '@/lib/translator': { translateToUrdu: translate },
    '@/lib/api': { getApiToken: () => token },
    '@/lib/pdf-access.mjs': pdfAccess,
  });
}

test('PDF first render uses a mounted canvas and overrides the non-empty default worker URL', async () => {
  const pdf = fakeDocument();
  const { engine, loads } = fakePdfEngine(async () => pdf.doc);
  const readiness = [];
  const PdfViewer = await pdfComponent(engine);
  const view = await render(PdfViewer, { resource, onReadyChange: (id, ready) => readiness.push([id, ready]) });
  assert.equal(pdf.renders.length, 1, 'First page must render without a zoom or navigation click');
  assert.equal(view.container.querySelector('canvas').dataset.page, '1');
  assert.equal(engine.GlobalWorkerOptions.workerSrc, '/pdfjs/pdf.worker-test-version.min.js');
  assert.equal(loads[0].options.cMapUrl, '/pdfjs/cmaps/');
  assert.deepEqual(readiness.at(-1), [10, true]);
  const width = view.container.querySelector('canvas').width;
  await click(button(view.container, 'Zoom PDF in'));
  assert.ok(view.container.querySelector('canvas').width > width);
});

test('PDF locked state never loads a document and the same URL loads when unlocked', async () => {
  const pdf = fakeDocument();
  const { engine, loads } = fakePdfEngine(async () => pdf.doc);
  const PdfViewer = await pdfComponent(engine);
  const view = await render(PdfViewer, { resource: { ...resource, isUnlocked: false } });
  assert.equal(loads.length, 0);
  assert.equal(view.container.querySelector('canvas'), null);
  await view.rerender({ resource });
  assert.equal(loads.length, 1);
  assert.equal(view.container.querySelector('canvas').dataset.page, '1');
});

for (const [status, message] of [
  [401, 'Your session has expired'],
  [403, 'You do not have permission'],
  [404, 'could not be found'],
  [503, 'document service is temporarily unavailable'],
]) {
  test(`PDF HTTP ${status} explains the failure without silently replaying the request`, async () => {
    const failure = Object.assign(new Error('Unexpected server response'), { name: 'UnexpectedResponseException', status });
    const { engine, loads } = fakePdfEngine(async () => { throw failure; });
    const PdfViewer = await pdfComponent(engine);
    const readiness = [];
    const view = await render(PdfViewer, { resource, onReadyChange: (_id, ready) => readiness.push(ready) });
    assert.ok(view.container.querySelector('[role="alert"]').textContent.includes(message));
    assert.equal(loads.length, 1);
    assert.equal(readiness.includes(true), false);
    assert.equal(view.container.querySelector('canvas').style.display, 'none');
  });
}

test('a failed module worker explains that the reader failed to start', async () => {
  const { engine } = fakePdfEngine(async () => { throw new Error('Setting up fake worker failed: Failed to fetch dynamically imported module'); });
  const PdfViewer = await pdfComponent(engine);
  const view = await render(PdfViewer, { resource });
  const message = view.container.querySelector('[role="alert"]').textContent;
  assert.match(message, /PDF reader could not start/);
  assert.match(message, /Refresh this page/);
});

test('only the exact same-origin protected PDF endpoint receives the current bearer token', async () => {
  const { engine, loads } = fakePdfEngine();
  const PdfViewer = await pdfComponent(engine);
  const privateResource = { ...resource, url: '/api/training/resources/10/content' };
  const view = await render(PdfViewer, { resource: privateResource });
  assert.deepEqual(loads.at(-1).options.httpHeaders, { Accept: 'application/pdf', Authorization: 'Bearer pdf-test-token' });
  assert.ok(button(view.container, 'Download'));
  assert.equal(view.container.querySelector('a[download]'), null, 'Private downloads must not use an unauthenticated anchor');
  for (const url of [
    '/storage/public.pdf',
    'https://files.example.test/document.pdf',
    'https://files.example.test/api/training/resources/10/content',
    '/api/training/resources/11/content',
    '/api/auth/me',
    '/api/training/resources/10/content?redirect=https://files.example.test',
  ]) {
    await view.rerender({ resource: { ...resource, url } });
    assert.equal(loads.at(-1).options.httpHeaders, undefined, `Must not attach credentials to ${url}`);
  }
});

test('a protected PDF without a session is not fetched and explains sign-in is required', async () => {
  const { engine, loads } = fakePdfEngine();
  const PdfViewer = await pdfComponent(engine, undefined, '');
  const view = await render(PdfViewer, { resource: { ...resource, url: '/api/training/resources/10/content' } });
  assert.equal(loads.length, 0);
  assert.match(view.container.querySelector('[role="alert"]').textContent, /session has expired/);
});

test('private PDF downloads authenticate, reject redirects and revoke their temporary object URL', async () => {
  const { engine } = fakePdfEngine();
  const PdfViewer = await pdfComponent(engine);
  const fetchCalls = [];
  const downloads = [];
  const revoked = [];
  const originalFetch = globalThis.fetch;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const originalClick = dom.window.HTMLAnchorElement.prototype.click;
  try {
    globalThis.fetch = async (url, options) => {
      fetchCalls.push({ url, options });
      return new Response('%PDF-1.4\nfixture', { headers: { 'Content-Type': 'application/pdf' } });
    };
    URL.createObjectURL = () => 'blob:http://localhost/private-test-pdf';
    URL.revokeObjectURL = (url) => revoked.push(url);
    dom.window.HTMLAnchorElement.prototype.click = function () { downloads.push({ href: this.href, name: this.download }); };
    const view = await render(PdfViewer, { resource: { ...resource, title: 'Private/Notes', url: '/api/training/resources/10/content' } });
    await click(button(view.container, 'Download'));
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/api/training/resources/10/content');
    assert.equal(fetchCalls[0].options.headers.Authorization, 'Bearer pdf-test-token');
    assert.equal(fetchCalls[0].options.redirect, 'error');
    assert.equal(fetchCalls[0].options.credentials, 'same-origin');
    assert.deepEqual(downloads, [{ href: 'blob:http://localhost/private-test-pdf', name: 'Private_Notes.pdf' }]);
    await view.unmount();
    views.splice(views.indexOf(view), 1);
    assert.deepEqual(revoked, ['blob:http://localhost/private-test-pdf']);
  } finally {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    dom.window.HTMLAnchorElement.prototype.click = originalClick;
  }
});

test('a private download returning HTML is rejected without replacing the visible PDF', async () => {
  const { engine } = fakePdfEngine();
  const PdfViewer = await pdfComponent(engine);
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('<html>Sign in</html>', { headers: { 'Content-Type': 'text/html' } });
    const view = await render(PdfViewer, { resource: { ...resource, url: '/api/training/resources/10/content' } });
    await click(button(view.container, 'Download'));
    assert.match(view.container.querySelector('[role="alert"]').textContent, /not a readable PDF/);
    assert.equal(view.container.querySelector('canvas').dataset.page, '1');
    assert.equal(view.container.querySelector('canvas').style.display, 'block');
    assert.equal(button(view.container, 'Download').disabled, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('replaced PDF loading tasks are destroyed and late responses cannot replace the current document', async () => {
  const oldLoad = deferred();
  const newLoad = deferred();
  const oldPdf = fakeDocument('old');
  const newPdf = fakeDocument('new');
  const { engine, loads } = fakePdfEngine(({ url }) => url.includes('old') ? oldLoad.promise : newLoad.promise);
  const readiness = [];
  const PdfViewer = await pdfComponent(engine);
  const ready = (id, value) => readiness.push([id, value]);
  const view = await render(PdfViewer, { resource: { ...resource, url: '/old.pdf' }, onReadyChange: ready });
  await view.rerender({ resource: { ...resource, url: '/new.pdf' }, onReadyChange: ready });
  assert.equal(loads[0].destroyed, true);
  await act(async () => { newLoad.resolve(newPdf.doc); });
  await settle();
  assert.equal(view.container.querySelector('canvas').dataset.document, 'new');
  await act(async () => { oldLoad.resolve(oldPdf.doc); });
  await settle();
  assert.equal(view.container.querySelector('canvas').dataset.document, 'new');
  assert.equal(oldPdf.renders.length, 0);
  await view.unmount();
  views.splice(views.indexOf(view), 1);
  assert.equal(loads[1].destroyed, true);
  assert.deepEqual(readiness.at(-1), [10, false]);
});

test('rapid PDF navigation ignores an older getPage response', async () => {
  const pdf = fakeDocument();
  const delayedPage = deferred();
  pdf.pendingPages.set(2, delayedPage);
  const { engine } = fakePdfEngine(async () => pdf.doc);
  const PdfViewer = await pdfComponent(engine);
  const view = await render(PdfViewer, { resource });
  await click(button(view.container, 'Next PDF page'));
  await click(button(view.container, 'Next PDF page'));
  assert.equal(view.container.querySelector('canvas').dataset.page, '3');
  await act(async () => { delayedPage.resolve(pdf.page(2)); });
  await settle();
  assert.equal(view.container.querySelector('canvas').dataset.page, '3');
  assert.deepEqual(pdf.renders.map(({ number }) => number), [1, 3]);
});

test('late PDF translation is discarded after navigation and the next translation uses the new page text', async () => {
  const pdf = fakeDocument();
  const { engine } = fakePdfEngine(async () => pdf.doc);
  const translation = deferred();
  const texts = [];
  const PdfViewer = await pdfComponent(engine, (text) => {
    texts.push(text);
    return texts.length === 1 ? translation.promise : Promise.resolve('Current page translation');
  });
  const view = await render(PdfViewer, { resource });
  await click(button(view.container, 'Translate PDF page to Urdu'));
  await click(button(view.container, 'Next PDF page'));
  await act(async () => { translation.resolve('Stale translation'); });
  await settle();
  assert.ok(!view.container.textContent.includes('Stale translation'));
  await click(button(view.container, 'Translate PDF page to Urdu'));
  assert.ok(view.container.textContent.includes('Current page translation'));
  assert.deepEqual(texts, ['Page 1 training', 'Page 2 training']);
});

test('failed PDF loads expose retry and a successful retry clears the error', async () => {
  const pdf = fakeDocument();
  const invalid = Object.assign(new Error('Invalid PDF'), { name: 'InvalidPDFException' });
  const { engine, loads } = fakePdfEngine((_options, attempt) => attempt === 1 ? Promise.reject(invalid) : Promise.resolve(pdf.doc));
  const PdfViewer = await pdfComponent(engine);
  const view = await render(PdfViewer, { resource });
  assert.ok(view.container.querySelector('[role="alert"]').textContent.includes('not a readable PDF'));
  await click(button(view.container, 'Retry PDF'));
  assert.equal(loads[0].destroyed, true);
  assert.equal(view.container.querySelector('[role="alert"]'), null);
  assert.equal(view.container.querySelector('canvas').dataset.page, '1');
});

function roleApi(initialRoles = []) {
  const roles = [...initialRoles];
  const calls = [];
  return {
    roles,
    calls,
    async getRoles() { return roles; },
    async getAdminModules() { return [{ id: 1, title: 'Training', sections: [{ id: 21, title: 'Introduction' }] }]; },
    async createRole(data) {
      calls.push(['create', data]);
      const role = { id: 7, ...data, sections: [] };
      roles.push(role);
      return role;
    },
    async updateRole(id, data) {
      calls.push(['update', id, data]);
      Object.assign(roles.find((role) => Number(role?.id) === id), data);
      return roles.find((role) => Number(role?.id) === id);
    },
    async syncRoleSections(id, sectionIds) {
      calls.push(['sections', id, sectionIds]);
      const role = roles.find((role) => Number(role?.id) === id);
      role.sections = [];
      return role;
    },
    async deleteRole(id) { calls.push(['delete', id]); },
  };
}

async function rolesComponent(api) {
  return loadComponent('src/app/admin/roles/page.jsx', {
    'next/link': ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children),
    '@/components/AuthGuard': ({ children }) => children,
    '@/lib/content': api,
  });
}

test('real React input events create and edit a role without using cleared event.currentTarget', async () => {
  const api = roleApi();
  const Roles = await rolesComponent(api);
  const view = await render(Roles);
  const name = input(view.container, 'New role name');
  for (const value of ['S', 'Sa', 'Sales', 'Sales Officer']) await setInputValue(name, value);
  await setInputValue(input(view.container, 'Description (optional)'), 'Plot sales');
  await click(button(view.container, 'Create role'));
  const created = card(view.container, 'Sales Officer');
  await setInputValue(input(created, 'Role name'), 'Senior Sales Officer');
  await setInputValue(input(created, 'Description'), 'Team sales');
  await click(button(created, 'Save role'));
  card(view.container, 'Senior Sales Officer');
  assert.deepEqual(api.calls, [
    ['create', { name: 'Sales Officer', description: 'Plot sales' }],
    ['update', 7, { name: 'Senior Sales Officer', description: 'Team sales' }],
  ]);
});

test('malformed role entries and missing section lists stay stable and all section assignments can be cleared', async () => {
  const api = roleApi([null, { id: 6, name: 'Legacy role', sections: null }, { id: '8', name: 'Sales Officer', sections: [{ id: '21', title: 'Introduction' }] }]);
  const Roles = await rolesComponent(api);
  const view = await render(Roles);
  card(view.container, 'Legacy role');
  const existing = card(view.container, 'Sales Officer');
  const checkbox = existing.querySelector('input[type="checkbox"]');
  assert.equal(checkbox.checked, true);
  await click(checkbox);
  await click(button(existing, 'Save section access'));
  assert.deepEqual(api.calls, [['sections', 8, []]]);
  assert.ok(!view.container.textContent.includes('could not be displayed'));
});

test('a failed module lookup does not hide saved roles or report success for the loading error', async () => {
  const api = roleApi();
  api.getAdminModules = async () => { throw new Error('Training sections temporarily unavailable'); };
  const Roles = await rolesComponent(api);
  const view = await render(Roles);
  assert.ok(view.container.querySelector('[role="alert"]').textContent.includes('Training sections temporarily unavailable'));
  await setInputValue(input(view.container, 'New role name'), 'Calling Agent');
  await click(button(view.container, 'Create role'));
  card(view.container, 'Calling Agent');
  assert.equal(api.calls.length, 1);
  assert.ok(view.container.querySelector('[role="alert"]').textContent.includes('Training sections temporarily unavailable'));
});

test('the role picker explains an empty assignment without claiming a database failure', async () => {
  const user = { id: 2, role: 'user', roles: [], selectedRoleId: null };
  const RolePicker = await loadComponent('src/components/RolePicker.jsx', { '@/lib/auth': { getCurrentUser: () => user, selectRole: async () => ({ success: true, user }) } });
  const view = await render(RolePicker, { user });
  assert.ok(view.container.textContent.includes('No training roles assigned'));
  assert.ok(!view.container.textContent.includes('migration'));
});
