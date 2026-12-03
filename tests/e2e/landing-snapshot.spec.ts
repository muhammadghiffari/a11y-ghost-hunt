import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { format } from 'prettier';
import { diffGhosts } from '../../src/core/diff';
import { mapResults } from '../../src/core/ghosts';
import { buildReport } from '../../src/core/report';
import type { Rect } from '../../src/core/types';
import { parseSnapshot, type LandingSnapshot } from '../../src/landing/snapshot';
import { hauntHtml, openHarness, readResult } from './harness-helpers';
import type { RecordedExorcism } from './landing-snapshot-entry';

// Spec 06 task 2.2: records src/landing/snapshot/cursed-bakery.json and cursed-bakery.jpg from a
// real audit of the Cursed Bakery at 1280 px, the real auto Exorcism and a real re-audit. It runs
// only on request, like the screenshot specs, because its output is a committed build input:
//   RECORD_LANDING_SNAPSHOT=1 npx playwright test tests/e2e/landing-snapshot.spec.ts
// Review the diff, then commit both files. The freshness unit test (tests/landing/snapshot.test.ts)
// fails when the snapshot's ghost ids drift from baseline/demos.json.
//
// The audit uses the e2e harness (the app's own sanitizer, srcdoc, sandboxed frame and runner),
// because the CLI audit host drops the rects. Spec 06 names a script in scripts/; this brief kept
// scripts/ and package.json scripts out of scope, so the recorder lives here (docs/SPEC_CHANGES.md).

const ROOT = new URL('../../', import.meta.url).pathname;
const OUT = join(ROOT, 'src/landing/snapshot');
const DEMO = 'src/demo/cursed-bakery.html';
const WIDTH = 1280;
const COMMAND = 'RECORD_LANDING_SNAPSHOT=1 npx playwright test tests/e2e/landing-snapshot.spec.ts';

test.skip(
  process.env['RECORD_LANDING_SNAPSHOT'] !== '1',
  'set RECORD_LANDING_SNAPSHOT=1 to record',
);

test('records the Cursed Bakery snapshot for the landing page', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openHarness(page);
  await expect(page.locator('#width')).toHaveValue(String(WIDTH));

  // 1. The audit, with rects.
  await hauntHtml(page, readFileSync(join(ROOT, DEMO), 'utf8'));
  const payload = await readResult(page);
  const sanitized = (await page.locator('#sanitized').textContent()) ?? '';
  expect(sanitized).not.toBe('');
  const before = mapResults(payload);
  const rects: Record<string, Rect> = {};
  for (const ghost of before.ghosts) if (ghost.rect !== null) rects[ghost.id] = ghost.rect;

  // 2. Every auto fix, applied in the page with the real Exorcism code.
  const bundle = await build({
    entryPoints: [join(ROOT, 'tests/e2e/landing-snapshot-entry.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
  });
  await page.addScriptTag({ content: bundle.outputFiles[0]?.text ?? '' });
  const exorcism = await page.evaluate(
    ([html, ghosts]): RecordedExorcism | null =>
      window.__landingSnapshot?.exorciseAuto(html, ghosts) ?? null,
    [sanitized, before.ghosts] as const,
  );
  if (exorcism === null) throw new Error('The recorder bundle did not load.');
  expect(exorcism.autoItems).toBeGreaterThan(0);
  expect(exorcism.changes.length).toBeGreaterThan(0);

  // 3. The re-audit of the exorcised page, in the same harness.
  const firstRun = await page.locator('#result').getAttribute('data-run');
  await hauntHtml(page, exorcism.html);
  await expect(page.locator('#result')).not.toHaveAttribute('data-run', firstRun ?? '');
  const afterPayload = await readResult(page);
  const after = mapResults(afterPayload);
  const summary = diffGhosts(before.ghosts, after.ghosts);

  // 4. A full-page screenshot of the audited page (the Sanitized HTML, no scripts, no network),
  //    at the audited width, so the rects land on the pixels they describe.
  const shot = await browser.newPage({
    viewport: { width: WIDTH, height: 800 },
    javaScriptEnabled: false,
  });
  await shot.route(/^(https?|wss?):/, (route) => route.abort());
  await shot.setContent(sanitized, { waitUntil: 'load' });
  const height = await shot.evaluate(() => document.documentElement.scrollHeight);
  expect(Math.abs(height - payload.documentHeight)).toBeLessThanOrEqual(1);
  await shot.screenshot({
    path: join(OUT, 'cursed-bakery.jpg'),
    type: 'jpeg',
    quality: 80,
    fullPage: true,
  });
  await shot.close();

  const snapshot: LandingSnapshot = {
    schemaVersion: 1,
    recorded: {
      demo: 'cursed-bakery.html',
      width: WIDTH,
      axeVersion: payload.axeVersion,
      command: COMMAND,
    },
    before: buildReport({
      name: DEMO,
      width: WIDTH,
      axeVersion: payload.axeVersion,
      ghosts: before.ghosts,
      shadows: before.shadows,
    }),
    rects,
    screenshot: { file: 'cursed-bakery.jpg', width: WIDTH, height },
    exorcism: {
      changes: exorcism.changes,
      diff: exorcism.diff,
      summary: {
        fixed: summary.fixed.length,
        remaining: summary.remaining.length,
        new: summary.new.length,
      },
    },
    after: buildReport({
      name: DEMO,
      width: WIDTH,
      axeVersion: afterPayload.axeVersion,
      ghosts: after.ghosts,
      shadows: after.shadows,
    }),
  };
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshot)));
  expect(parsed.ok ? 'valid' : parsed.error).toBe('valid');

  const json = await format(JSON.stringify(snapshot), { parser: 'json', printWidth: 100 });
  writeFileSync(join(OUT, 'cursed-bakery.json'), json);
  console.log(
    `recorded ${String(before.ghosts.length)} ghosts (level ${String(snapshot.before.level)}), ` +
      `${String(exorcism.changes.length)} changes, ${String(after.ghosts.length)} after ` +
      `(level ${String(snapshot.after.level)}), screenshot ${String(WIDTH)}x${String(height)}`,
  );
});
