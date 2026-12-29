import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { React, act, dom, loadComponent, mount, setInputValue, click, settle, deferred } from './helpers/react-dom-harness.mjs';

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
async function pdfComponent(engine, translate = async () => 'Translation') {
  return loadComponent('src/components/PdfViewer.jsx', {
    'pdfjs-dist': engine,
    '@/lib/translator': { translateToUrdu: translate },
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
  assert.equal(engine.GlobalWorkerOptions.workerSrc, '/pdfjs/pdf.worker.min.mjs?v=test-version');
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
