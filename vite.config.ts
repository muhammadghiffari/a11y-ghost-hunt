import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;

export default defineConfig({
  base: process.env['VITE_BASE'] ?? '/',
  build: {
    rollupOptions: {
      input: {
        landing: resolve(root, 'index.html'),
        app: resolve(root, 'app/index.html'),
        // The audit harness (tests/e2e/harness) is built for the e2e run only, never for deploys.
        ...(process.env['VITE_E2E_HARNESS'] === '1'
          ? { harness: resolve(root, 'tests/e2e/harness/index.html') }
          : {}),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
  },
});
