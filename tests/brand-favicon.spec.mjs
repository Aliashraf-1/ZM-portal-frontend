import { test, expect } from '@playwright/test';

test('the portal browser tab uses the existing Zameen Dost logo', async ({ page, request }) => {
  await page.goto('/');
  const icon = page.locator('head link[rel="icon"][href="/zd-logo-header.webp"]');
  await expect(icon).toHaveCount(1);
  await expect(icon).toHaveAttribute('type', 'image/webp');
  const logo = await request.get('/zd-logo-header.webp');
  expect(logo.ok()).toBeTruthy();
  expect(logo.headers()['content-type']).toContain('image/webp');
});
