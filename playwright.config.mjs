import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT || 3100);
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  timeout: 45000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    ...(process.env.PLAYWRIGHT_MOBILE_WEBKIT === '1' ? [{ name: 'mobile-webkit', testMatch: ['**/mobile-safety.spec.mjs', '**/video-lifecycle.spec.mjs', '**/ai-engine.spec.mjs'], use: { ...devices['iPhone 13'], browserName: 'webkit', launchOptions: {} } }] : []),
  ],
  webServer: {
    // Exercise the same optimized build that hosting serves. Building inside this
    // isolated environment also prevents stale production API rewrites from leaking
    // a missed test mock to the real backend.
    command: `npm run build && npm run start -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 180000,
    // Tests intercept API calls; a missed mock cannot reach the production API.
    env: { LARAVEL_API_ORIGIN: 'http://127.0.0.1:9', NEXT_TELEMETRY_DISABLED: '1' },
  },
});
