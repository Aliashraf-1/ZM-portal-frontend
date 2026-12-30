import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const pdfVersion = createRequire(import.meta.url)('pdfjs-dist/package.json').version;
const pdfWorkerPath = `/pdfjs/pdf.worker-${pdfVersion}.min.js`;

const admin = { id: 1, name: 'Test administrator', email: 'admin@example.test', role: 'admin', roles: [] };
const learner = { ...admin, id: 2, name: 'Test learner', role: 'user' };
const section = { id: 21, slug: 'introduction', title: 'Introduction' };
const pdfResource = { id: 10, title: 'Reading PDF', type: 'pdf', url: '/storage/test-reading.pdf', isUnlocked: true, requiredMinutes: 1, progressSeconds: 0 };
const course = {
  id: 1, slug: 'pdf-check', title: 'PDF training', icon: 'book', heroHeading: 'Read the document',
  estimatedMinutes: 2, progressSeconds: 0, isUnlocked: true, isCompleted: false,
  sections: [], resources: [pdfResource], test: null, finalTest: null, testRequired: false,
};

// A real two-page PDF with text and differently coloured rectangles. Testing pixels
// detects the original blank-canvas bug; simply finding a <canvas> would not.
function createPdf() {
  const streams = [
    '0.1 0.3 0.8 rg 20 20 360 60 re f\n0 0 0 rg BT /F1 24 Tf 30 420 Td (First page training) Tj ET',
    '0.8 0.2 0.1 rg 20 20 360 60 re f\n0 0 0 rg BT /F1 24 Tf 30 420 Td (Second page training) Tj ET',
  ];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R 6 0 R] /Count 2 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (let index = 0; index < streams.length; index++) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 500] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(streams[index])} >>\nstream\n${streams[index]}\nendstream`);
  }
  let result = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(result));
    result += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(result);
  result += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { result += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  result += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(result);
}

async function mockPortal(page, { user = admin, resolveApi } = {}) {
  await page.addInitScript((currentUser) => {
    localStorage.setItem('zd_auth', JSON.stringify({ token: 'local-test-token', user: currentUser }));
  }, user);
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (resolveApi && await resolveApi({ route, path, method, request })) return;
    if (path === '/api/auth/me') return route.fulfill({ json: { user } });
    if (path === '/api/training/courses/pdf-check') return route.fulfill({ json: { course } });
    if (path === '/api/training/courses') return route.fulfill({ json: { courses: [course] } });
    if (path === '/api/training/progress/heartbeat') {
      return route.fulfill({ json: { courseSlug: course.slug, courseSeconds: 1, resourceId: 10, resourceSeconds: 1, timeCompleted: false, testPassed: false, courseCompleted: false } });
    }
    if (path === '/api/admin/roles') return route.fulfill({ json: { roles: [] } });
    if (path === '/api/admin/training-modules') return route.fulfill({ json: { modules: [{ id: 1, title: 'Training', sections: [section] }] } });
    return route.fulfill({ status: 404, json: { message: `Unmocked test endpoint: ${path}` } });
  });
}

async function expectRenderedPage(page, number, colour = 'blue') {
  const openReader = page.getByRole('button', { name: 'Open Reading PDF', exact: true });
  if (!(await page.getByRole('dialog', { name: 'Reading Reading PDF' }).isVisible())) {
    await expect(openReader).toBeVisible();
    await openReader.click();
  }
  const canvas = page.getByRole('img', { name: `Reading PDF, page ${number}`, exact: true });
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.evaluate((element, expectedColour) => {
    const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data;
    let coloured = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] > 0 && (expectedColour === 'blue'
        ? pixels[index + 2] > pixels[index] + 80
        : pixels[index] > pixels[index + 2] + 80)) coloured++;
    }
    return coloured;
  }, colour)).toBeGreaterThan(500);
  return canvas;
}

test('PDF first page renders immediately, zoom works and navigation resets translation', async ({ page }) => {
  const errors = [];
  const workers = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => { if (new URL(request.url()).pathname === pdfWorkerPath) workers.push(request.url()); });
  await mockPortal(page);
  await page.route('**/storage/test-reading.pdf', (route) => route.fulfill({ contentType: 'application/pdf', body: createPdf() }));
  await page.route('https://api.mymemory.translated.net/**', (route) => route.fulfill({ json: { responseStatus: 200, responseData: { translatedText: 'پہلا صفحہ' } } }));
  await page.goto('/training/pdf-check');
  const firstPage = await expectRenderedPage(page, 1);
  const initialWidth = await firstPage.evaluate((canvas) => canvas.width);
  expect(workers.some((url) => new URL(url).pathname === pdfWorkerPath)).toBeTruthy();
  await page.getByRole('button', { name: 'Zoom PDF in', exact: true }).click();
  await expect.poll(() => firstPage.evaluate((canvas) => canvas.width)).toBeGreaterThan(initialWidth);
  await expectRenderedPage(page, 1);
  await page.getByRole('button', { name: 'Translate PDF page to Urdu', exact: true }).click();
  await expect(page.getByText('پہلا صفحہ', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next PDF page', exact: true }).click();
  await expectRenderedPage(page, 2, 'red');
  await expect(page.getByText('پہلا صفحہ', { exact: true })).toHaveCount(0);
  await page.getByRole('spinbutton', { name: 'PDF page number' }).fill('');
  await page.getByRole('spinbutton', { name: 'PDF page number' }).press('Tab');
  await expect(page.getByRole('spinbutton', { name: 'PDF page number' })).toHaveValue('2');
  expect(errors).toEqual([]);
});

test('the browser rejects a plain-text module worker while the versioned JavaScript worker renders PDF pages', async ({ page }) => {
  // Reproduce Hostinger's observed HTTP 200 + text/plain response for .mjs.
  // A successful download does not make this a usable browser module worker.
  await page.route('**/pdfjs/pdf.worker.min.mjs*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, contentType: 'text/plain', body: await response.body() });
  });
  await mockPortal(page);
  await page.route('**/storage/test-reading.pdf', (route) => route.fulfill({ contentType: 'application/pdf', body: createPdf() }));
  await page.goto('/');
  const legacyResponse = page.waitForResponse((response) => new URL(response.url()).pathname === '/pdfjs/pdf.worker.min.mjs');
  const rejected = await page.evaluate(() => new Promise((resolve) => {
    const worker = new Worker('/pdfjs/pdf.worker.min.mjs', { type: 'module' });
    const timeout = setTimeout(() => { worker.terminate(); resolve(false); }, 10000);
    worker.onerror = (event) => {
      event.preventDefault();
      clearTimeout(timeout);
      worker.terminate();
      resolve(true);
    };
    worker.onmessage = () => {
      clearTimeout(timeout);
      worker.terminate();
      resolve(false);
    };
  }));
  const wrongMime = await legacyResponse;
  expect(wrongMime.status()).toBe(200);
  expect(wrongMime.headers()['content-type']).toMatch(/^text\/plain\b/);
  expect(rejected).toBe(true);

  // The application must select the compatible worker URL and render actual pixels.
  // Keeping the bad .mjs response active means reverting to the old path breaks this.
  const currentWorkerResponse = page.waitForResponse((response) => new URL(response.url()).pathname === pdfWorkerPath);
  await page.goto('/training/pdf-check');
  await expectRenderedPage(page, 1);
  const correctMime = await currentWorkerResponse;
  expect(correctMime.status()).toBe(200);
  expect(correctMime.headers()['content-type']).toMatch(/^(?:text|application)\/(?:javascript|ecmascript)\b/);
  await page.getByRole('button', { name: 'Next PDF page', exact: true }).click();
  await expectRenderedPage(page, 2, 'red');
});

test('an authorized learner renders and downloads a private PDF through its protected endpoint', async ({ page }) => {
  const privatePath = '/api/training/resources/10/content';
  const requests = [];
  await mockPortal(page, {
    user: learner,
    resolveApi: async ({ route, path, request }) => {
      if (path === '/api/training/courses/pdf-check') {
        await route.fulfill({ json: { course: { ...course, resources: [{ ...pdfResource, url: privatePath }] } } });
        return true;
      }
      if (path !== privatePath) return false;
      requests.push(request.headers());
      if (request.headers().authorization !== 'Bearer local-test-token') {
        await route.fulfill({ status: 401, json: { message: 'Unauthenticated' } });
      } else {
        await route.fulfill({ contentType: 'application/pdf', headers: { 'Cache-Control': 'private, no-store' }, body: createPdf() });
      }
      return true;
    },
  });
  await page.goto('/training/pdf-check');
  await expectRenderedPage(page, 1);
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('Reading PDF.pdf');
  expect(await readFile(await download.path())).toEqual(createPdf());
  expect(requests.length).toBeGreaterThanOrEqual(2);
  expect(requests.every((headers) => headers.authorization === 'Bearer local-test-token')).toBe(true);
});

test('a forbidden private PDF stays hidden and an explicit retry renders after access is restored', async ({ page }) => {
  const privatePath = '/api/training/resources/10/content';
  let allowed = false;
  let requests = 0;
  await mockPortal(page, {
    user: learner,
    resolveApi: async ({ route, path }) => {
      if (path === '/api/training/courses/pdf-check') {
        await route.fulfill({ json: { course: { ...course, resources: [{ ...pdfResource, url: privatePath }] } } });
        return true;
      }
      if (path !== privatePath) return false;
      requests++;
      await route.fulfill(allowed
        ? { contentType: 'application/pdf', body: createPdf() }
        : { status: 403, json: { message: 'This resource is locked.' } });
      return true;
    },
  });
  await page.goto('/training/pdf-check');
  await page.getByRole('button', { name: 'Open Reading PDF' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('do not have permission');
  await expect(page.getByRole('img', { name: 'Reading PDF, page 1', exact: true })).not.toBeVisible();
  expect(requests).toBe(1);
  allowed = true;
  await page.getByRole('button', { name: 'Retry PDF', exact: true }).click();
  await expectRenderedPage(page, 1);
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
});

test('an external PDF never receives the portal bearer token and fits a mobile viewport', async ({ page }) => {
  const externalUrl = 'https://documents.example.test/reading.pdf';
  const requestHeaders = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPortal(page, {
    user: learner,
    resolveApi: async ({ route, path }) => {
      if (path !== '/api/training/courses/pdf-check') return false;
      await route.fulfill({ json: { course: { ...course, resources: [{ ...pdfResource, url: externalUrl }] } } });
      return true;
    },
  });
  await page.route(externalUrl, (route) => {
    requestHeaders.push(route.request().headers());
    return route.fulfill({ contentType: 'application/pdf', headers: { 'Access-Control-Allow-Origin': '*' }, body: createPdf() });
  });
  await page.goto('/training/pdf-check');
  const canvas = await expectRenderedPage(page, 1);
  expect(requestHeaders.length).toBeGreaterThan(0);
  expect(requestHeaders.every((headers) => headers.authorization === undefined)).toBe(true);
  const width = await canvas.evaluate((element) => element.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(100);
  expect(width).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Next PDF page', exact: true }).click();
  await expectRenderedPage(page, 2, 'red');
});

test('an unreadable PDF shows an actionable error and retry renders a recovered file', async ({ page }) => {
  let invalid = true;
  await mockPortal(page);
  await page.route('**/storage/test-reading.pdf', (route) => route.fulfill({ contentType: 'application/pdf', body: invalid ? Buffer.from('not a PDF') : createPdf() }));
  await page.goto('/training/pdf-check');
  await page.getByRole('button', { name: 'Open Reading PDF' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('not a readable PDF');
  invalid = false;
  await page.getByRole('button', { name: 'Retry PDF', exact: true }).click();
  await expectRenderedPage(page, 1);
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
});

test('locked PDFs are not fetched and render when the same resource unlocks', async ({ page }) => {
  let unlocked = false;
  let pdfRequests = 0;
  await mockPortal(page, {
    user: learner,
    resolveApi: async ({ route, path }) => {
      if (path !== '/api/training/courses/pdf-check') return false;
      await route.fulfill({ json: { course: { ...course, resources: [{ ...pdfResource, isUnlocked: unlocked }] } } });
      return true;
    },
  });
  await page.route('**/storage/test-reading.pdf', (route) => {
    pdfRequests++;
    return route.fulfill({ contentType: 'application/pdf', body: createPdf() });
  });
  await page.goto('/training/pdf-check');
  await expect(page.getByText('Complete the required time on the earlier resources in this section to open this item.', { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(pdfRequests).toBe(0);
  unlocked = true;
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('zd:content-change')));
  await expectRenderedPage(page, 1);
  expect(pdfRequests).toBeGreaterThan(0);
});

test('a translation finishing after page navigation cannot overwrite the new page', async ({ page }) => {
  let finishTranslation;
  let started;
  const translationStarted = new Promise((resolve) => { started = resolve; });
  await mockPortal(page);
  await page.route('**/storage/test-reading.pdf', (route) => route.fulfill({ contentType: 'application/pdf', body: createPdf() }));
  await page.route('https://api.mymemory.translated.net/**', async (route) => {
    started();
    await new Promise((resolve) => { finishTranslation = resolve; });
    await route.fulfill({ json: { responseStatus: 200, responseData: { translatedText: 'OLD PAGE TRANSLATION' } } });
  });
  await page.goto('/training/pdf-check');
  await expectRenderedPage(page, 1);
  await page.getByRole('button', { name: 'Translate PDF page to Urdu', exact: true }).click();
  await translationStarted;
  await page.getByRole('button', { name: 'Next PDF page', exact: true }).click();
  await expectRenderedPage(page, 2, 'red');
  const response = page.waitForResponse('https://api.mymemory.translated.net/**');
  finishTranslation();
  await (await response).finished();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.getByText('OLD PAGE TRANSLATION', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Translate PDF page to Urdu', exact: true })).toBeEnabled();
});

test('admins can type, create and edit roles without SyntheticEvent crashes', async ({ page }) => {
  const errors = [];
  const roles = [];
  const saved = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockPortal(page, { resolveApi: async ({ route, path, method, request }) => {
    if (path === '/api/admin/roles') {
      if (method === 'POST') {
        const data = request.postDataJSON();
        saved.push(data);
        const role = { id: 7, ...data, sections: [] };
        roles.push(role);
        await route.fulfill({ status: 201, json: { role } });
      } else await route.fulfill({ json: { roles } });
      return true;
    }
    if (path === '/api/admin/roles/7' && method === 'PUT') {
      const data = request.postDataJSON();
      saved.push(data);
      Object.assign(roles[0], data);
      await route.fulfill({ json: { role: roles[0] } });
      return true;
    }
    return false;
  } });
  await page.goto('/admin/roles');
  await page.getByLabel('New role name', { exact: true }).pressSequentially('Sales Officer');
  await page.getByLabel('Description (optional)', { exact: true }).pressSequentially('Plot sales and follow-up');
  await page.getByRole('button', { name: 'Create role', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sales Officer', exact: true })).toBeVisible();
  const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Sales Officer', exact: true }) });
  await card.getByLabel('Role name', { exact: true }).fill('Senior Sales Officer');
  await card.getByLabel('Description', { exact: true }).fill('Updated responsibilities');
  await card.getByRole('button', { name: 'Save role', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Senior Sales Officer', exact: true })).toBeVisible();
  expect(saved).toEqual([
    { name: 'Sales Officer', description: 'Plot sales and follow-up' },
    { name: 'Senior Sales Officer', description: 'Updated responsibilities' },
  ]);
  expect(errors).toEqual([]);
});

test('roles tolerate missing section arrays and submit an explicit empty assignment list', async ({ page }) => {
  const errors = [];
  const roles = [null, { id: 7, name: 'Legacy role', description: null, sections: null }, { id: '8', name: 'Sales Officer', sections: [{ ...section, id: '21' }] }];
  let submitted;
  page.on('pageerror', (error) => errors.push(error.message));
  await mockPortal(page, { resolveApi: async ({ route, path, method, request }) => {
    if (path === '/api/admin/roles') {
      await route.fulfill({ json: { roles } });
      return true;
    }
    if (path === '/api/admin/roles/8/sections' && method === 'POST') {
      submitted = request.postDataJSON();
      roles[2].sections = [];
      await route.fulfill({ json: { role: roles[2] } });
      return true;
    }
    return false;
  } });
  await page.goto('/admin/roles');
  await expect(page.getByRole('heading', { name: 'Legacy role', exact: true })).toBeVisible();
  const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Sales Officer', exact: true }) });
  await expect(card.getByRole('checkbox')).toBeChecked();
  await card.getByRole('checkbox').uncheck();
  await card.getByRole('button', { name: 'Save section access', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Section access updated' })).toBeVisible();
  expect(submitted).toEqual({ section_ids: [] });
  expect(errors).toEqual([]);
});

test('role creation remains visible when the independent module lookup fails', async ({ page }) => {
  const roles = [];
  let creations = 0;
  await mockPortal(page, { resolveApi: async ({ route, path, method, request }) => {
    if (path === '/api/admin/training-modules') {
      await route.fulfill({ status: 503, json: { message: 'Training sections are temporarily unavailable.' } });
      return true;
    }
    if (path === '/api/admin/roles') {
      if (method === 'POST') {
        creations++;
        const role = { id: 7, ...request.postDataJSON(), sections: [] };
        roles.push(role);
        await route.fulfill({ status: 201, json: { role } });
      } else await route.fulfill({ json: { roles } });
      return true;
    }
    return false;
  } });
  await page.goto('/admin/roles');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Training sections are temporarily unavailable');
  await page.getByLabel('New role name', { exact: true }).fill('Calling Agent');
  await page.getByRole('button', { name: 'Create role', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Calling Agent', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Training sections are temporarily unavailable');
  expect(creations).toBe(1);
});

test('section library lists server-assigned PDFs, supports search and opens reader only on demand', async ({ page }) => {
  let pdfRequests = 0;
  const sectionCourse = { ...course, sections: [{ ...section, resources: [pdfResource] }], resources: [] };
  await mockPortal(page, {
    user: learner,
    resolveApi: async ({ route, path }) => {
      if (path !== '/api/training/courses/pdf-check') return false;
      await route.fulfill({ json: { course: sectionCourse } });
      return true;
    },
  });
  await page.route('**/storage/test-reading.pdf', (route) => {
    pdfRequests++;
    return route.fulfill({ contentType: 'application/pdf', body: createPdf() });
  });
  await page.goto('/training/pdf-check/sections/introduction');
  await expect(page.getByRole('heading', { name: 'Introduction' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Reading PDF' })).toBeVisible();
  expect(pdfRequests).toBe(0);
  await page.getByRole('textbox', { name: 'Search documents' }).fill('no match');
  await expect(page.getByRole('button', { name: 'Open Reading PDF' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Search documents' }).fill('reading');
  await expectRenderedPage(page, 1);
  expect(pdfRequests).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Close PDF reader' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('missing or restricted section does not reveal PDFs', async ({ page }) => {
  await mockPortal(page, {
    user: learner,
    resolveApi: async ({ route, path }) => {
      if (path === '/api/training/courses/pdf-check') {
        await route.fulfill({ json: { course: { ...course, sections: [] } } });
        return true;
      }
      return false;
    },
  });
  await page.goto('/training/pdf-check/sections/hidden');
  await expect(page.getByText('This section is unavailable for your selected role or has been unpublished.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Reading PDF' })).toHaveCount(0);
});
