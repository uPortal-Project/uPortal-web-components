import { defineConfig } from 'vite-plus';
import { playwright } from 'vite-plus/test/browser-playwright';

/**
 * The files to build, by the name a site loads: one for each package the site knows. A build makes
 * one file, so scripts/build.mjs runs one for each, with its name in COMPONENT.
 */
const entries: Readonly<Record<string, string>> = {
  'waffle-menu': 'src/components/waffle-menu/waffle-menu.ts',
  'content-carousel': 'src/components/content-carousel/content-carousel.ts',
  esco: 'src/components/esco/index.ts',
  dashboard: 'src/components/dashboard/index.ts',
  content: 'src/components/content-renderer/index.ts',
  'user-profile-menu': 'src/components/user-menu/user-profile-menu.ts',
  'eyebrow-user-info': 'src/components/user-menu/eyebrow-user-info.ts',
  'sidebar-nav': 'src/components/sidebar-nav/sidebar-nav.ts',
};
const component = process.env.COMPONENT ?? 'waffle-menu';

// The browser tests' Chromium, when it is not the one the pinned Playwright expects
const executablePath = process.env.PLAYWRIGHT_CHROMIUM;

export default defineConfig({
  build: {
    outDir: 'build/dist',
    emptyOutDir: false,
    target: 'es2023',
    sourcemap: true,
    rolldownOptions: {
      input: { [component]: entries[component] ?? '' },
      output: {
        // One file without imports or exports. It is a valid module, and the script tags
        // of a page written for the Vue 2 bundles can load it as well.
        format: 'iife',
        entryFileNames: '[name].js',
      },
    },
  },
  test: {
    // Restore globals stubbed with vi.stubGlobal (fetch) after every test
    unstubGlobals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.unit.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        // Found during a run, one of these would make Vite reload the page of the tests
        optimizeDeps: {
          include: [
            'lit',
            'lit/directives/keyed.js',
            'lit/directives/ref.js',
            'lit/directives/repeat.js',
            'lit/directives/style-map.js',
            'xstate',
            '@xstate/graph',
            'match-sorter',
            'axe-core',
          ],
        },
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            // `npm test` takes Chromium, which measures the coverage; `npm run test:engines` the others
            instances: [
              {
                browser: 'chromium',
                provider: playwright(executablePath ? { launchOptions: { executablePath } } : {}),
              },
              { browser: 'firefox' },
              { browser: 'webkit' },
            ],
            screenshotFailures: false,
          },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/test-support/**'],
      reportsDirectory: 'build/coverage',
      reporter: ['text', 'html', 'json-summary'],
      // Every file, not just the total
      thresholds: { perFile: true, lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
  lint: {
    ignorePatterns: ['build/**', 'node_modules/**'],
    // uportal/logical-css: no physical CSS (margin-left, text-align: right, …), so the
    // components mirror in right-to-left locales (src/lint/logical-css.ts)
    jsPlugins: ['./src/lint/logical-css.ts'],
    rules: { 'uportal/logical-css': 'error' },
    categories: { correctness: 'error', suspicious: 'error', perf: 'error' },
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: 'error',
    },
    overrides: [
      {
        // Tests narrow DOM queries and mocks on purpose; a wrong guess fails the test. Their
        // helpers are next to the tests that use them.
        files: ['src/**/*.test.ts', 'src/test-support/**', 'e2e/**'],
        rules: {
          'typescript/no-unsafe-type-assertion': 'off',
          'unicorn/consistent-function-scoping': 'off',
        },
      },
      {
        // A person does one thing after the other
        files: ['e2e/**'],
        rules: { 'eslint/no-await-in-loop': 'off' },
      },
    ],
  },
  fmt: {
    ignorePatterns: ['build/**', 'node_modules/**', 'package-lock.json'],
    singleQuote: true,
    printWidth: 100,
  },
});
