import { defineConfig, devices } from '@playwright/test';
import type { BuildOptions } from './e2e/support/test';

/**
 * End-to-end tests in real browsers, against a mocked portal (e2e/support/portal.ts).
 *
 * `*.contract.spec.ts` says what a site relies on, and runs on the old Vue 2 bundles (`npm run
 * legacy` downloads them) and on the new build (`npm run build`). `*.spec.ts` without `contract`
 * runs on the new build only. PLAYWRIGHT_CHROMIUM uses an installed Chromium instead of the one the
 * pinned Playwright expects.
 */
const chromium = process.env.PLAYWRIGHT_CHROMIUM;
const launchOptions = chromium ? { executablePath: chromium } : {};

export default defineConfig<BuildOptions>({
  testDir: 'e2e',
  outputDir: 'build/e2e/results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'build/e2e/report' }]],
  use: { baseURL: 'http://portal.test', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'legacy',
      testMatch: '**/*.contract.spec.ts',
      use: { ...devices['Desktop Chrome'], launchOptions, componentBuild: 'legacy' },
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions, componentBuild: 'lit' },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], componentBuild: 'lit' } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], componentBuild: 'lit' } },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], launchOptions, componentBuild: 'lit' },
    },
  ],
});
