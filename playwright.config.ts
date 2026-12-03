import { defineConfig, devices } from '@playwright/test';

// The production base path. GitHub Pages serves a project site under /<repo>/ (spec 06 design).
const BASE = '/a11y-ghost-hunt/';
const PORT = 4173;
// Built outside dist/ so `npm run build` (base "/") and the e2e build (production base) never clash.
const OUT_DIR = 'node_modules/.cache/e2e-dist';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /[\\/]e2e[\\/]extension[\\/]/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Spec 07: the browser extension. Its tests launch their own persistent context with the e2e
    // build (tests/e2e/extension/browser.ts), which extension-setup builds first.
    {
      name: 'extension-setup',
      testDir: 'tests/e2e/extension',
      testMatch: /build\.setup\.ts$/,
    },
    {
      name: 'extension',
      testDir: 'tests/e2e/extension',
      dependencies: ['extension-setup'],
    },
  ],
  webServer: {
    command: `npx vite build --outDir ${OUT_DIR} --emptyOutDir && npx vite preview --outDir ${OUT_DIR} --port ${String(PORT)} --strictPort`,
    env: { VITE_BASE: BASE, VITE_E2E_HARNESS: '1' },
    url: `http://localhost:${String(PORT)}${BASE}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
