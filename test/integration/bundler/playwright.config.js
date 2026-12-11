import { createRequire } from 'node:module';

import { defineConfig } from '@playwright/test';

// Run via node rather than npx: on Windows, npx -> .cmd shim can mis-resolve %~dp0
const serveBin = createRequire(import.meta.url).resolve('serve/build/main.js');

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
  webServer: {
    command: `"${process.execPath}" "${serveBin}" vite-bundle-test/dist -l 4333`,
    port: 4333,
    reuseExistingServer: !process.env.CI,
    cwd: import.meta.dirname,
  },
});
