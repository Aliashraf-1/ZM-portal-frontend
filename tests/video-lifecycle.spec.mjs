import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const videoBytes = Buffer.from(await readFile(new URL('./fixtures/blue-video.mp4.base64', import.meta.url), 'utf8'), 'base64');
const user = { id: 42, name: 'Isolated video learner', role: 'user', roles: [] };
const video = (id, title, position = 0) => ({ id, title, type: 'video', url: '/storage/video-fixture-' + id + '.mp4', requiredMinutes: 1, durationMinutes: 1, progressSeconds: 0, videoPositionMs: position, isUnlocked: true });
const course = { id: 1, slug: 'video-fixture', title: 'Video lifecycle', isUnlocked: true, estimatedMinutes: 1, resources: [], sections: [
  { id: 1, slug: 'lessons', title: 'Video lessons', resources: [video(11, 'First lesson', 1000), video(12, 'Second lesson')] },
  { id: 2, slug: 'other', title: 'Other section', resources: [video(13, 'Unrelated lesson')] },
] };

test('section videos are mounted on demand, actually play, pause on close and preserve position', async ({ page }) => {
  const positions = [];
  let mediaRequests = 0;
  await page.addInitScript((account) => localStorage.setItem('zd_auth', JSON.stringify({ token: 'isolated-token', user: account })), user);
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { user } });
    if (path === '/api/training/courses/video-fixture') return route.fulfill({ json: { course } });
    if (path.endsWith('/position')) {
      positions.push({ path, ...route.request().postDataJSON() });
      return route.fulfill({ json: { saved: true } });
    }
    if (path === '/api/training/progress/heartbeat') {
      return route.fulfill({ json: { courseSlug: course.slug, courseSeconds: 1, resourceId: 11, resourceSeconds: 1, courseCompleted: false } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unmocked test endpoint' } });
  });
  await page.route('**/storage/video-fixture-*.mp4', async (route) => {
    mediaRequests++;
    const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
    if (!range) return route.fulfill({ contentType: 'video/mp4', body: videoBytes, headers: { 'Accept-Ranges': 'bytes' } });
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : videoBytes.length - 1, videoBytes.length - 1);
    if (start > end) return route.fulfill({ status: 416, headers: { 'Content-Range': 'bytes */' + videoBytes.length } });
    return route.fulfill({ status: 206, contentType: 'video/mp4', body: videoBytes.subarray(start, end + 1), headers: { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + start + '-' + end + '/' + videoBytes.length } });
  });
  await page.goto('/training/video-fixture');
  await expect(page.getByRole('link', { name: /Video lessons/ })).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  expect(mediaRequests).toBe(0);
  await page.getByRole('link', { name: /Video lessons/ }).click();
  await expect(page.getByRole('heading', { name: 'Video lessons', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Unrelated lesson' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open First lesson', exact: true }).click();
  const player = page.locator('video');
  await expect(player).toHaveCount(1);
  await expect.poll(() => player.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(2);
  await expect.poll(() => player.evaluate((v) => v.currentTime)).toBeGreaterThanOrEqual(0.8);
  await player.evaluate(async (v) => { v.muted = true; await v.play(); });
  await expect.poll(() => player.evaluate((v) => v.currentTime)).toBeGreaterThan(2);
  const before = await player.evaluate((v) => v.currentTime);
  await page.getByRole('button', { name: 'Close video reader' }).click();
  await expect(player).toHaveCount(0);
  await expect.poll(() => positions.some((item) => item.path.includes('/11/') && item.position_ms >= 1500)).toBe(true);
  await page.getByRole('button', { name: 'Open Second lesson', exact: true }).click();
  await expect(player).toHaveCount(1);
  await expect.poll(() => player.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(2);
  await player.evaluate(async (v) => { v.muted = true; await v.play(); });
  await expect.poll(() => player.evaluate((v) => v.currentTime)).toBeGreaterThan(0.5);
  await page.getByRole('button', { name: 'Close video reader' }).click();
  await page.getByRole('button', { name: 'Open First lesson', exact: true }).click();
  await expect.poll(() => player.evaluate((v) => v.currentTime)).toBeGreaterThan(before - 0.5);
  await page.getByRole('button', { name: 'Close video reader' }).click();
  await expect(player).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
