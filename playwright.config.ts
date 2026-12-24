import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.pw\.spec\.ts$/,
  testIgnore: [
    '**/node_modules/**',
    '**/dist/**',
    '**/out/**',
    '**/graphify-out/**',
    '**/*.test.*',
  ],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
});
