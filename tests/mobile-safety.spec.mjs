import { expect, test } from '@playwright/test';

const widths = [320, 360, 375, 390, 414, 430, 480, 820, 1280];
const longTitle = 'LongDocumentNameWithoutSpacesThatMustRemainReadableAndNeverOverflowTheScreen.pdf';
const role = { id: 12, name: 'A long assigned training role for mobile role-picker verification', slug: 'sales' };
const learner = { id: 2, name: 'Learner with a very long display name for navigation', role: 'user', roles: [role], selectedRoleId: null };
const admin = { id: 1, name: 'Test administrator', role: 'admin', roles: [] };
const resource = { id: 31, title: longTitle, type: 'pdf', url: '/storage/mobile-fixture.pdf', isUnlocked: true, requiredMinutes: 1, progressSeconds: 0 };
const section = { id: 8, slug: 'intro', title: 'Introduction to a detailed training section', sectionType: 'paragraph', resources: [resource] };
const course = { id: 42, slug: 'mobile-check', title: 'Mobile training', heroHeading: 'Mobile training', estimatedMinutes: 10, progressSeconds: 0, isUnlocked: true, sections: [section], resources: [], test: null };

function pdfBytes() {
  const stream = '0.1 0.3 0.8 rg 20 20 360 80 re f';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 500] /Resources << >> /Contents 4 0 R >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let result = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(result));
    result += (i + 1) + ' 0 obj\n' + objects[i] + '\nendobj\n';
  }
  const xref = Buffer.byteLength(result);
  result += 'xref\n0 5\n0000000000 65535 f \n';
  for (const offset of offsets.slice(1)) result += String(offset).padStart(10, '0') + ' 00000 n \n';
  result += 'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(result);
}

async function mock(page, user = learner, custom = null) {
  await page.addInitScript((account) => {
    localStorage.setItem('zd_auth', JSON.stringify({ token: 'mobile-fixture-token', user: account }));
    localStorage.setItem('zd_theme', 'light');
  }, user);
  await page.route(url => url.pathname.startsWith('/api/') || url.pathname === '/portal-upload', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname === '/portal-upload' ? '/api/' + url.searchParams.get('path').split('?')[0] : url.pathname;
    if (custom && await custom(route, path)) return;
    if (path === '/api/auth/me') return route.fulfill({ json: { user } });
    if (path === '/api/training/courses') return route.fulfill({ json: { courses: [course] } });
    if (path === '/api/training/courses/mobile-check') return route.fulfill({ json: { course } });
    if (path === '/api/training/progress') return route.fulfill({ json: { courses: { 'mobile-check': { seconds: 0, estimatedSeconds: 600, completed: false, sections: {} } } } });
    if (path === '/api/training/history') return route.fulfill({ json: {
      documents: [{ id: 31, title: longTitle, courseTitle: course.title, sectionTitle: section.title, seconds: 30, requiredSeconds: 60, status: 'in_progress', lastActivityAt: '2026-12-30T08:00:00Z' }],
      activity: [{ id: 1, resourceTitle: longTitle, courseTitle: course.title, seconds: 15, at: '2026-12-30T08:00:00Z' }],
      trend: [{ date: '2026-12-30', seconds: 15 }], page: 1, hasMore: false, trendTimezone: 'UTC',
    } });
    if (path === '/api/training/progress/heartbeat') return route.fulfill({ json: { courseSlug: course.slug, courseSeconds: 1, resourceId: resource.id, resourceSeconds: 1, sectionSlug: section.slug, sectionSeconds: 1 } });
    if (path === '/api/admin/dashboard') return route.fulfill({ json: { totalUsers: 0, totalTrainings: 0, totalTrainingSeconds: 0, totalApplications: 0 } });
    if (path === '/api/admin/training-modules') return route.fulfill({ json: { modules: [] } });
    if (path === '/api/admin/roles') return route.fulfill({ json: { roles: [] } });
    if (path === '/api/admin/training-modules/42') return route.fulfill({ json: { module: { id: 42, slug: 'mobile-check', title: course.title, sections: [], resources: [], is_active: true, estimated_minutes: 10 } } });
    if (path === '/api/admin/training-modules/42/resources') return route.fulfill({ json: { resources: [{ id: 31, module_id: 42, title: longTitle, type: 'pdf', source: 'upload', section_id: null, required_minutes: 1 }] } });
    if (path === '/api/admin/training-modules/42/test') return route.fulfill({ json: { tests: [], test: null } });
    return route.fulfill({ status: 404, json: { message: 'Unmocked test endpoint' } });
  });
  await page.route('**/storage/mobile-fixture.pdf', (route) => route.fulfill({ contentType: 'application/pdf', body: pdfBytes() }));
}

async function noOverflow(page, width) {
  await page.setViewportSize({ width, height: 800 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}

test('learner navigation, role selection and real progress history fit all supported widths', async ({ page }) => {
  await mock(page);
  await page.goto('/training');
  await expect(page.getByRole('heading', { name: 'Training that moves with you.', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /All assigned roles/ })).toBeVisible();
  await page.getByRole('button', { name: /All assigned roles/ }).click();
  await expect(page.getByRole('option', { name: role.name })).toBeVisible();
  for (const width of widths) await noOverflow(page, width);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Available roles' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.locator('#zd-mobile-navigation').getByRole('link', { name: 'My progress' }).click();
  await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Document progress' })).toBeVisible();
  for (const width of widths) await noOverflow(page, width);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.locator('#zd-mobile-navigation').getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await noOverflow(page, 320);
  await page.keyboard.press('Escape');
  await expect(page.locator('#zd-mobile-navigation')).toHaveCount(0);
});

test('a long-title PDF fits and visibly renders in the focused mobile dialog', async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/training/mobile-check/sections/intro');
  const open = page.getByRole('button', { name: 'Open ' + longTitle });
  await expect(open).toBeVisible();
  await noOverflow(page, 320);
  await open.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const canvas = dialog.getByRole('img', { name: longTitle + ', page 1', exact: true });
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.evaluate((element) => {
    const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 2] > pixels[i] + 80 && pixels[i + 3] > 0) return true;
    return false;
  })).toBe(true);
  await noOverflow(page, 320);
  await expect.poll(() => canvas.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(320);
  await dialog.getByRole('button', { name: 'Close PDF reader' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('mobile admin drawer and resource editor preserve readable controls at narrow widths', async ({ page }) => {
  await mock(page, admin);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/admin/trainings/42');
  await expect(page.getByRole('tab', { name: 'Resources', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Resources', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add resource' })).toBeVisible();
  for (const width of widths) await noOverflow(page, width);
  await page.setViewportSize({ width: 320, height: 800 });
  const trigger = page.locator('[aria-controls="admin-mobile-navigation"]');
  await expect(page.getByRole('navigation', { name: 'Admin navigation', exact: true })).toHaveCount(0);
  await trigger.click();
  const drawer = page.locator('#admin-mobile-navigation');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('link', { name: 'Roles & permissions' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
});

test('mobile file form recovers a committed PDF after an HTML acknowledgement and list refresh failure', async ({ page }) => {
  let uploads = 0;
  let receipts = 0;
  let reference = null;
  const saved = { id: 99, module_id: 42, title: 'Recovered lesson', type: 'pdf', source: 'upload', required_minutes: 9, section_id: null };
  await mock(page, admin, async (route, path) => {
    if (path === '/api/admin/training-modules/42/resources/upload') {
      uploads++;
      reference = route.request().headers()['x-request-id'];
      expect(reference).toMatch(/^[0-9a-f-]{36}$/i);
      expect(route.request().postDataBuffer().toString()).toContain('name="required_minutes"');
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<html>Proxy acknowledgement</html>' });
      return true;
    }
    if (reference && path === '/api/admin/training-modules/42/uploads/' + reference) {
      receipts++;
      await route.fulfill({ json: { resource: saved } });
      return true;
    }
    if (uploads && path === '/api/admin/training-modules/42/resources') {
      await route.fulfill({ status: 503, json: { message: 'Resource list temporarily unavailable' } });
      return true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/trainings/42');
  await page.getByRole('tab', { name: 'Resources', exact: true }).click();
  await page.getByLabel('Resource type', { exact: true }).selectOption('pdf');
  await page.getByLabel('Source', { exact: true }).selectOption('upload');
  await page.getByLabel(/Required learning time/).fill('9');
  await page.locator('input[type="file"]').setInputFiles({ name: 'mobile sample.pdf', mimeType: 'application/pdf', buffer: pdfBytes() });
  await page.getByRole('button', { name: 'Add resource' }).click();
  await expect(page.getByText(/Upload complete.*resource list could not be refreshed/)).toBeVisible();
  await expect(page.locator('input[value="Recovered lesson"]')).toBeVisible();
  expect(uploads).toBe(1);
  expect(receipts).toBe(1);
  await noOverflow(page, 390);
});

test('desktop navigation rail expands by hover and contracts without shifting content', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-webkit', 'Desktop pointer behavior is checked in Chromium.');
  await mock(page, admin);
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/admin');
  await expect(page.getByRole('heading',{name:'Portal snapshot'})).toBeVisible();
  const rail=page.locator('.zd-desktop-rail');
  await page.mouse.move(900,200);
  await expect.poll(async()=>Math.round((await rail.boundingBox()).width)).toBe(72);
  const before=await page.locator('.zd-portal-content').boundingBox();
  await rail.hover({position:{x:30,y:30}});
  await expect.poll(async()=>Math.round((await rail.boundingBox()).width)).toBe(264);
  await expect(rail.getByRole('link',{name:'Assessment management'})).toBeVisible();
  expect((await page.locator('.zd-portal-content').boundingBox()).x).toBe(before.x);
  await page.mouse.move(900,200);
  await expect.poll(async()=>Math.round((await rail.boundingBox()).width)).toBe(72);
});

test('mobile drawer swipe, theme and role-restricted links work without exposing admin navigation',async({page})=>{
  await mock(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/training');
  await expect(page.getByRole('heading',{name:'Training that moves with you.'})).toBeVisible();
  const trigger=page.getByRole('button',{name:'Open navigation menu'});
  await trigger.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true,pointerId:7,clientX:15,clientY:28});
  await trigger.dispatchEvent('pointerup',{pointerType:'touch',isPrimary:true,pointerId:7,clientX:110,clientY:31});
  const drawer=page.locator('#zd-mobile-navigation');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('link',{name:'Assessment management'})).toHaveCount(0);
  await expect(drawer.getByRole('link',{name:'My assessments'})).toBeVisible();
  await drawer.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true,pointerId:8,clientX:190,clientY:60});
  await drawer.dispatchEvent('pointerup',{pointerType:'touch',isPrimary:true,pointerId:8,clientX:65,clientY:62});
  await expect(drawer).toHaveCount(0);
  await page.goto('/admin/assessments');
  await expect(page).toHaveURL(/\/training$/);
});

test('standalone and in-training assessment workspaces read and create the same draft',async({page})=>{
  let created=null, writes=0;
  await mock(page,admin,async(route,path)=>{
    if(path==='/api/admin/training-modules'){
      await route.fulfill({json:{modules:[{id:42,title:course.title,is_active:true}]}});
      return true;
    }
    if(path==='/api/admin/training-modules/42/test'){
      if(route.request().method()==='POST'){
        writes++;
        const body=route.request().postDataJSON();
        expect(body.is_published).toBe(false);
        expect(body.duration_minutes).toBe(15);
        expect(body.max_attempts).toBe(2);
        created={id:88,module_id:42,placement_type:'module',title:body.title,description:'',is_published:false,pass_percentage:70,answer_lock_mode:'changeable',duration_minutes:15,max_attempts:2,questions:[]};
        await route.fulfill({status:201,json:{test:created}});
      }else await route.fulfill({json:{tests:created?[created]:[],test:null}});
      return true;
    }
    return false;
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/admin/assessments');
  await page.getByLabel('Associated training module').selectOption('42');
  await page.getByRole('link',{name:'Manual assessments & results'}).click();
  await expect(page.getByRole('tab',{name:'Test Section'})).toHaveAttribute('aria-selected','true');
  await page.getByLabel('Test title',{exact:true}).fill('Shared assessment draft');
  await page.getByLabel('Duration (minutes, optional)').fill('15');
  await page.getByLabel('Attempt limit (optional)').fill('2');
  await page.getByRole('button',{name:'Create test',exact:true}).click();
  await expect(page.getByText('Test created. Add questions below.',{exact:true})).toBeVisible();
  expect(writes).toBe(1);
  await expect(page.getByRole('heading',{name:/Shared assessment draft/})).toContainText('Draft');
  await page.goto('/admin/trainings/42');
  await page.getByRole('tab',{name:'Test Section'}).click();
  await expect(page.getByRole('heading',{name:/Shared assessment draft/})).toContainText('Draft');
  expect(writes).toBe(1);
});

test('the optimized Next.js build exposes the dedicated upload relay without leaking credentials or reaching production',async({request})=>{
  const ref='7490f469-a309-4a4b-99fe-e9740a9ddbf3';
  const path='/portal-upload?path='+encodeURIComponent('admin/training-modules/42/uploads/'+ref);
  const response=await request.get(path);
  expect(response.status()).toBe(401);
  expect(response.headers()['x-zd-upload-transport']).toBe('relay-v1');
  expect(response.headers()['content-type']).toContain('application/json');
  const invalid=await request.get('/portal-upload?path='+encodeURIComponent('admin/users'));
  expect(invalid.status()).toBe(400);
  const upload=await request.post('/portal-upload?path='+encodeURIComponent('admin/uploads/chunk'),{multipart:{upload_id:ref,chunk_index:'0',total_chunks:'1',file:{name:'test.part',mimeType:'application/octet-stream',buffer:Buffer.from([1,2,3])}}});
  expect(upload.status()).toBe(401);
  expect(upload.headers()['x-zd-upload-transport']).toBe('relay-v1');
});
