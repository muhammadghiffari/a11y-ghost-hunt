// Spec 05 tasks 6.2 and 6.3: the app and the CLI give the same ghosts for the same page.
// The CLI shares the core and the runner with the app and differs only in the host, so any
// difference here is a bug in the host. Also the golden check on the demos (R6.2).
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { auditFiles, readTarget } from '../../cli/audit';
import { parseBaseline, serializeBaseline } from '../../cli/baseline';
import { WIDTHS } from '../../src/core/constants';
import type { Report } from '../../src/core/types';
import { APP_PATH, DEMOS, downloadReport, waitForLedger } from './app-helpers';
import { buildCli, ROOT, runCli, scratch } from './cli-helpers';
import { HARNESS_PATH } from './harness-helpers';

const ODD = 'tests/fixtures/parity-odd.html';
const DEMO_GLOB = 'src/demo/*.html';
interface ParityTarget {
  name: string;
  /** The demo's button label, or null for a page pasted into the app. */
  label: string | null;
}
const TARGETS: ParityTarget[] = [
  ...DEMOS.map((d) => ({ name: `src/demo/${d.id}.html`, label: d.label })),
  { name: ODD, label: null },
];

let bundle = '';
test.beforeAll(async () => {
  bundle = await buildCli('e2e-parity');
});

const source = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

/** Audits one page in the real app at `width` and returns the report it would download. */
async function auditInApp(page: Page, target: ParityTarget, width: number) {
  await page.goto(APP_PATH);
  await page.locator(`input[name="viewport-width"][value="${String(width)}"]`).check();
  if (target.label !== null) {
    await page.getByRole('button', { name: `Haunt the ${target.label}`, exact: true }).click();
  } else {
    await page.locator('#paste-input').fill(source(target.name));
    await page.getByRole('button', { name: 'Haunt', exact: true }).click();
  }
  await waitForLedger(page);
  return (await downloadReport(page)).report;
}

const ids = (report: Report): string[] => report.ghosts.map((g) => g.id);
const shadowIds = (report: Report): string[] => report.shadows.map((s) => s.id);

test.describe('parity: app and CLI', () => {
  for (const width of WIDTHS) {
    test(`same ghost ids for the three demos and the odd fixture at ${String(width)} px`, async ({
      page,
    }) => {
      const run = await runCli(
        bundle,
        [
          'audit',
          DEMO_GLOB,
          ODD,
          '--format',
          'json',
          '--fail-on',
          'none',
          '--width',
          String(width),
        ],
        { cwd: ROOT },
      );
      expect(run.code).toBe(0);
      const cli = new Map(
        (JSON.parse(run.stdout) as { results: Report[] }).results.map((r) => [r.target.name, r]),
      );
      expect([...cli.keys()].sort()).toEqual(TARGETS.map((t) => t.name).sort());

      for (const target of TARGETS) {
        const fromCli = cli.get(target.name);
        if (fromCli === undefined) throw new Error(`The CLI did not report ${target.name}`);
        const fromApp = await auditInApp(page, target, width);
        const where = `${target.name} at ${String(width)} px`;
        // The non-trivial case: there are ghosts to compare.
        expect(ids(fromApp).length, where).toBeGreaterThan(0);
        expect(ids(fromCli), where).toEqual(ids(fromApp));
        expect(shadowIds(fromCli), where).toEqual(shadowIds(fromApp));
        expect(fromCli.counts, where).toEqual(fromApp.counts);
        expect([fromCli.level, fromCli.label], where).toEqual([fromApp.level, fromApp.label]);
        expect(fromCli.target.width, where).toBe(width);
        expect(fromCli.tool, where).toEqual(fromApp.tool);
      }
    });
  }

  test('same sanitized HTML for the three demos and the odd fixture', async ({ page }) => {
    const files = await Promise.all(TARGETS.map((t) => readTarget(t.name, ROOT)));
    const { audited, failures } = await auditFiles(files, 1280);
    expect(failures).toEqual([]);

    await page.goto(`${HARNESS_PATH}`);
    for (const target of TARGETS) {
      await page.locator('#source').fill(source(target.name));
      await page.locator('#haunt').click();
      await expect(page.locator('#result')).toHaveAttribute('data-status', 'done', {
        timeout: 15_000,
      });
      const fromApp = (await page.locator('#sanitized').textContent()) ?? '';
      const fromCli = audited.find((a) => a.name === target.name)?.sanitizedHtml;
      expect(fromApp.length, target.name).toBeGreaterThan(0);
      expect(fromCli, target.name).toBe(fromApp);
    }
  });

  test('the odd fixture really has the markup it is meant to have', () => {
    const html = source(ODD);
    expect(html).toContain('<template');
    expect(html).toContain('<svg');
    expect(html).toContain('xlink:href');
    // Unclosed <p>, <li> and <td>: no closing tag for these in the file.
    expect(html).not.toMatch(/<\/(p|li|td)>/);
  });
});

test.describe('golden demos (R6.2)', () => {
  const GOLDEN = [
    'audit',
    DEMO_GLOB,
    '--baseline',
    'baseline/demos.json',
    '--exact',
    '--fail-on',
    'none',
    '--format',
    'md',
  ];

  test('the three demos produce exactly the ghosts recorded in baseline/demos.json', async () => {
    const run = await runCli(bundle, GOLDEN, { cwd: ROOT });
    expect(run.stderr).toBe('');
    expect(run.code).toBe(0);
    expect(run.stdout).toContain('# A11y Ghost Hunt: gate passed');
  });

  test('the committed baseline is in the stable form and names the three demos', () => {
    const text = readFileSync(join(ROOT, 'baseline/demos.json'), 'utf8');
    const baseline = parseBaseline(text);
    expect(serializeBaseline(baseline)).toBe(text);
    expect(Object.keys(baseline.targets)).toEqual(DEMOS.map((d) => `src/demo/${d.id}.html`).sort());
    for (const ghostIds of Object.values(baseline.targets))
      expect(ghostIds.length).toBeGreaterThan(0);
  });

  test('a ghost missing from the baseline fails the golden check, and so does a stale one', async () => {
    const s = scratch();
    try {
      for (const d of DEMOS)
        copyFileSync(join(ROOT, `src/demo/${d.id}.html`), join(s.dir, `${d.id}.html`));
      const real = parseBaseline(readFileSync(join(ROOT, 'baseline/demos.json'), 'utf8'));
      const key = (id: string): string => `src/demo/${id}.html`;
      const local = (targets: Record<string, string[]>): string =>
        serializeBaseline({
          ...real,
          targets: Object.fromEntries(DEMOS.map((d) => [`${d.id}.html`, targets[key(d.id)] ?? []])),
        });
      const args = ['audit', '*.html', '--baseline', 'golden.json', '--exact', '--fail-on', 'none'];

      s.write('golden.json', local(real.targets));
      expect((await runCli(bundle, args, { cwd: s.dir })).code).toBe(0);

      const bakery = key('cursed-bakery');
      const missing = { ...real.targets, [bakery]: (real.targets[bakery] ?? []).slice(1) };
      s.write('golden.json', local(missing));
      const added = await runCli(bundle, args, { cwd: s.dir });
      expect(added.code).toBe(1);
      expect(added.stdout).toContain('1 ghost is not in the baseline (exact mode)');

      const stale = { ...real.targets, [bakery]: [...(real.targets[bakery] ?? []), 'gone::.x'] };
      s.write('golden.json', local(stale));
      const fixed = await runCli(bundle, args, { cwd: s.dir });
      expect(fixed.code).toBe(1);
      expect(fixed.stdout).toContain('1 baseline ghost is no longer found (exact mode)');
    } finally {
      s.dispose();
    }
  });
});
