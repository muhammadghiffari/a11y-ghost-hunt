// Spec 07 task 1.6: builds the extension once before the `extension` project runs (a setup
// project in playwright.config.ts): the e2e build that every extension test loads, and a release
// build under node_modules/.cache/ that the spike compares with it (S3). Both go through
// scripts/build-ext.mjs, as `npm run build:ext:e2e` and `npm run build:ext` do.
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';
import { test as setup } from '@playwright/test';
import { E2E_BUILD_DIR, RELEASE_BUILD_DIR } from './browser';

function build(args: string[]): void {
  execFileSync(process.execPath, ['scripts/build-ext.mjs', ...args], { stdio: 'pipe' });
}

setup('build the e2e and release extensions', () => {
  build(['--e2e', '--out', relative(process.cwd(), E2E_BUILD_DIR)]);
  build(['--out', relative(process.cwd(), RELEASE_BUILD_DIR)]);
});
