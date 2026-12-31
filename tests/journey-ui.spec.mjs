import { expect, test } from '@playwright/test';

const admin = { id: 1, name: 'Test administrator', email: 'admin@example.test', role: 'admin', roles: [] };
const learner = { id: 2, name: 'Test learner', email: 'learner@example.test', role: 'user', roles: [] };

async function mockApi(page, { user = admin, login } = {}) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/login') {
      expect(request.headers().authorization).toBeUndefined();
      expect(request.postDataJSON().email).toBe('learner@example.test');
      login?.();
      return route.fulfill({ json: { token: 'local-test-token', user } });
    }
    if (path === '/api/auth/logout') return route.fulfill({ status: 204, body: '' });
    if (path === '/api/auth/me') return route.fulfill({ json: { user } });
    if (path === '/api/admin/dashboard') return route.fulfill({ json: { totalUsers: 0, totalTrainings: 0, totalTrainingSeconds: 0, totalApplications: 0 } });
    if (path === '/api/admin/roles') return route.fulfill({ json: { roles: [] } });
    if (path === '/api/admin/training-modules') return route.fulfill({ json: { modules: [] } });
    if (path === '/api/training/courses') return route.fulfill({ json: { courses: [] } });
    return route.fulfill({ status: 404, json: { message: `Unmocked test endpoint: ${path}` } });
  });
}

for (const width of [390, 820, 1280]) {
  test(`admin navigation opens Roles at ${width}px without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((user) => {
      localStorage.setItem('zd_auth', JSON.stringify({ token: 'local-test-token', user }));
    }, admin);
    await mockApi(page);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Portal snapshot', exact: true })).toBeVisible();
    if (width < 1024) {
      const trigger = page.locator('[aria-controls="admin-mobile-navigation"]');
      await trigger.click();
      const drawer = page.locator('#admin-mobile-navigation');
      await expect(drawer).toBeVisible();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await drawer.getByRole('link', { name: 'Roles & permissions', exact: true }).click();
      await expect(drawer).toHaveCount(0);
    } else {
      await expect(page.locator('[aria-controls="admin-mobile-navigation"]')).toBeHidden();
      await page.getByRole('navigation', { name: 'Admin navigation', exact: true }).getByRole('link', { name: 'Roles & permissions', exact: true }).click();
    }
    await expect(page).toHaveURL(/\/admin\/roles$/);
    await expect(page.getByRole('heading', { name: 'Roles & Section Access', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  });
}

test('login, learner admin exclusion and logout keep the protected route gated', async ({ page }) => {
  let loginCount = 0;
  await mockApi(page, { user: learner, login: () => { loginCount += 1; } });
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await page.getByLabel('Email address', { exact: true }).fill('learner@example.test');
  await page.getByLabel('Password', { exact: true }).fill('test-only-password');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/training$/);
  await expect(page.getByRole('heading', { name: 'Training that moves with you.', exact: true })).toBeVisible();
  await expect(page.getByText('No training modules are available for your current role selection.', { exact: true })).toBeVisible();
  await expect(page.locator('a[href^="/training/"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Admin workspace', exact: true })).toHaveCount(0);
  expect(loginCount).toBe(1);
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  expect(await page.evaluate(() => localStorage.getItem('zd_auth'))).toBeNull();
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole('heading', { name: 'Admin workspace', exact: true })).toHaveCount(0);
});
