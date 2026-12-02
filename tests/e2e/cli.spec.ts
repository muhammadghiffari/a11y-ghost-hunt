// Spec 05 task 5.3: the CLI as a child process on tiny pages. Exit codes 0, 1 and 2, the JSON
// shape, record mode, the ratchet end to end, the step summary and the sanitizer note.
// It lives with the e2e tests because it starts Chromium, which the unit job does not install.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { parseBaseline } from '../../cli/baseline';
import { ReportSchema } from '../../src/core/report';
import { buildCli, EMPTY_BUTTON, IMG_NO_ALT, page, runCli, scratch } from './cli-helpers';

const AXE_VERSION = (
  JSON.parse(readFileSync('node_modules/axe-core/package.json', 'utf8')) as { version: string }
).version;

let bundle = '';
test.beforeAll(async () => {
  bundle = await buildCli('e2e-cli');
});

const clean = page('Clean', '<p>Nothing is wrong here.</p>');
const oneGhost = page('One', IMG_NO_ALT);
const twoGhosts = page('Two', `${IMG_NO_ALT}${EMPTY_BUTTON}`);

test.describe('exit codes', () => {
  test('0 when the gate passes', async () => {
    const s = scratch({ 'clean.html': clean });
    try {
      const run = await runCli(bundle, ['audit', 'clean.html'], { cwd: s.dir });
      expect(run).toMatchObject({ code: 0, stderr: '' });
      expect(run.stdout).toContain('Gate: PASS (1 target)');
    } finally {
      s.dispose();
    }
  });

  test('1 when the gate fails, with the ghosts and the reason', async () => {
    const s = scratch({ 'one.html': oneGhost });
    try {
      const run = await runCli(bundle, ['audit', 'one.html'], { cwd: s.dir });
      expect(run.code).toBe(1);
      expect(run.stdout).toContain('- 1 ghost at serious or above');
      expect(run.stdout).toMatch(/critical {2}Nameless {6}image-alt {2}img/);
      expect(run.stdout).toContain('Gate: FAIL (1 of 1 target failed)');
    } finally {
      s.dispose();
    }
  });

  test('--fail-on and --max-level change the verdict', async () => {
    const s = scratch({ 'one.html': oneGhost });
    try {
      expect(
        (await runCli(bundle, ['audit', 'one.html', '--fail-on', 'none'], { cwd: s.dir })).code,
      ).toBe(0);
      expect(
        (
          await runCli(bundle, ['audit', 'one.html', '--fail-on', 'none', '--max-level', '5'], {
            cwd: s.dir,
          })
        ).code,
      ).toBe(1);
      expect(
        (
          await runCli(bundle, ['audit', 'one.html', '--fail-on', 'none', '--max-level', '100'], {
            cwd: s.dir,
          })
        ).code,
      ).toBe(0);
    } finally {
      s.dispose();
    }
  });

  test('--help prints the usage and exits 0', async () => {
    const s = scratch();
    try {
      const run = await runCli(bundle, ['--help'], { cwd: s.dir });
      expect(run.code).toBe(0);
      expect(run.stdout).toContain('Usage: ghost-hunt audit <target...> [options]');
    } finally {
      s.dispose();
    }
  });

  const errors: Array<[string, string[], RegExp]> = [
    ['an unknown option', ['audit', 'clean.html', '--bogus'], /ghost-hunt: .*bogus/],
    [
      'a bad value',
      ['audit', 'clean.html', '--width', '500'],
      /--width must be one of 375, 768, 1280/,
    ],
    ['no target', ['audit'], /No target given/],
    ['no match', ['audit', 'nope/*.html'], /No \.html or \.htm file matches "nope\/\*\.html"/],
    [
      'a file that is not HTML',
      ['audit', 'notes.txt'],
      /"notes.txt" is not an \.html or \.htm file/,
    ],
    ['a directory', ['audit', 'sub'], /"sub" is a directory/],
    ['an empty file', ['audit', 'empty.html'], /empty\.html: Nothing to haunt/],
    [
      'a missing baseline',
      ['audit', 'clean.html', '--baseline', 'missing.json'],
      /Cannot read the baseline missing\.json \(ENOENT\)/,
    ],
    [
      'a baseline that is not JSON',
      ['audit', 'clean.html', '--baseline', 'junk.json'],
      /The baseline is not valid JSON/,
    ],
    [
      'a baseline of the wrong shape',
      ['audit', 'clean.html', '--baseline', 'shape.json'],
      /does not match schema version 1/,
    ],
    [
      'a baseline from another axe-core',
      ['audit', 'clean.html', '--baseline', 'old.json'],
      /^ghost-hunt: Baseline was recorded with axe-core 1\.2\.3; re-record it with --write-baseline --allow-growth\n$/,
    ],
    ['--exact without --baseline', ['audit', 'clean.html', '--exact'], /--exact needs --baseline/],
  ];

  for (const [name, args, message] of errors) {
    test(`2 for ${name}, one line on stderr and no stack trace`, async () => {
      const s = scratch({
        'clean.html': clean,
        'notes.txt': 'text',
        'sub/inner.html': clean,
        'empty.html': '',
        'junk.json': 'not json',
        'shape.json': '{"hello":1}',
        'old.json': '{"schemaVersion":1,"axeVersion":"1.2.3","targets":{}}',
      });
      try {
        const run = await runCli(bundle, args, { cwd: s.dir });
        expect(run.code).toBe(2);
        expect(run.stdout).toBe('');
        expect(run.stderr).toMatch(message);
        expect(run.stderr.trim().split('\n')).toHaveLength(1);
        expect(run.stderr).not.toMatch(/\n\s+at /);
      } finally {
        s.dispose();
      }
    });
  }

  test('2 when one target cannot be audited, with the others still reported', async () => {
    // <plaintext> swallows the rest of the page, so the Sanitizer finds no fixed point.
    const s = scratch({
      'a-good.html': clean,
      'b-plaintext.html': '<!doctype html><plaintext><p>x</p>',
    });
    try {
      const run = await runCli(bundle, ['audit', '*.html'], { cwd: s.dir });
      expect(run.code).toBe(2);
      expect(run.stdout).toContain('a-good.html');
      expect(run.stderr).toContain(
        'ghost-hunt: b-plaintext.html: This page cannot be audited safely.',
      );
    } finally {
      s.dispose();
    }
  });

  test('2 for a file over the size limit, before any browser starts', async () => {
    const s = scratch({ 'big.html': `<!doctype html><p>${'x'.repeat(520 * 1024)}</p>` });
    try {
      const run = await runCli(bundle, ['audit', 'big.html'], { cwd: s.dir });
      expect(run.code).toBe(2);
      expect(run.stderr).toMatch(/big\.html is \d+ KB; the limit is 512 KB\./);
    } finally {
      s.dispose();
    }
  });
});

test.describe('reports', () => {
  test('json: { schemaVersion, results: [Report], gate }, each Report valid', async () => {
    const s = scratch({ 'b.html': oneGhost, 'a.html': clean });
    try {
      const run = await runCli(bundle, ['audit', 'b.html', 'a.html', '--format', 'json'], {
        cwd: s.dir,
      });
      expect(run.code).toBe(1);
      const body = JSON.parse(run.stdout) as {
        schemaVersion: number;
        results: Array<{ target: { name: string; width: number }; ghosts: Array<{ id: string }> }>;
        gate: { passed: boolean; targets: Array<{ name: string; reasons: string[] }> };
      };
      expect(Object.keys(body)).toEqual(['schemaVersion', 'results', 'gate']);
      expect(body.schemaVersion).toBe(1);
      expect(body.results.map((r) => r.target)).toEqual([
        { name: 'a.html', width: 1280 },
        { name: 'b.html', width: 1280 },
      ]);
      for (const report of body.results) expect(ReportSchema.safeParse(report).success).toBe(true);
      expect(body.results[1]?.ghosts.map((g) => g.id)).toEqual(['image-alt::img']);
      expect(body.gate.passed).toBe(false);
      expect(body.gate.targets.map((t) => t.name)).toEqual(['a.html', 'b.html']);
      expect(body.gate.targets[1]?.reasons).toEqual(['1 ghost at serious or above']);
    } finally {
      s.dispose();
    }
  });

  test('--width sets the width in the report', async () => {
    const s = scratch({ 'a.html': clean });
    try {
      const run = await runCli(bundle, ['audit', 'a.html', '--format', 'json', '--width', '375'], {
        cwd: s.dir,
      });
      expect(
        (JSON.parse(run.stdout) as { results: Array<{ target: { width: number } }> }).results[0]
          ?.target.width,
      ).toBe(375);
    } finally {
      s.dispose();
    }
  });

  test('md goes to stdout, to --out and, when set, to GITHUB_STEP_SUMMARY (appended)', async () => {
    const s = scratch({ 'one.html': oneGhost });
    try {
      s.write('summary.md', 'earlier step\n');
      const summary = join(s.dir, 'summary.md');
      const run = await runCli(
        bundle,
        ['audit', 'one.html', '--format', 'md', '--out', 'reports/one.md'],
        {
          cwd: s.dir,
          summary,
        },
      );
      expect(run.code).toBe(1);
      expect(run.stdout).toContain(
        '| Target | Level | Label | Critical | Serious | Moderate | Minor | Verdict |',
      );
      expect(run.stdout).toContain('| one.html | 29 | Restless | 1 | 0 | 0 | 0 | Fail |');
      expect(readFileSync(join(s.dir, 'reports/one.md'), 'utf8')).toBe(run.stdout);
      expect(readFileSync(summary, 'utf8')).toBe(`earlier step\n${run.stdout}`);
    } finally {
      s.dispose();
    }
  });

  test('the step summary gets the md report even when the format is text', async () => {
    const s = scratch({ 'a.html': clean });
    try {
      s.write('summary.md', '');
      const summary = join(s.dir, 'summary.md');
      const run = await runCli(bundle, ['audit', 'a.html'], { cwd: s.dir, summary });
      expect(run.stdout).toContain('Gate: PASS');
      expect(readFileSync(summary, 'utf8')).toContain('# A11y Ghost Hunt: gate passed');
    } finally {
      s.dispose();
    }
  });

  test('the same input gives the same bytes in every format, with no timestamp or absolute path', async () => {
    const s = scratch({ 'a.html': twoGhosts, 'b.html': clean });
    try {
      for (const format of ['text', 'json', 'md']) {
        const args = ['audit', 'b.html', 'a.html', '--format', format];
        const first = await runCli(bundle, args, { cwd: s.dir });
        const second = await runCli(bundle, ['audit', 'a.html', 'b.html', '--format', format], {
          cwd: s.dir,
        });
        expect(second.stdout).toBe(first.stdout);
        expect(first.stdout).not.toContain(s.dir);
        expect(first.stdout).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
      }
    } finally {
      s.dispose();
    }
  });

  test('says on stderr what the Sanitizer removed (R1.6), and keeps stdout a clean report', async () => {
    const s = scratch({
      'a.html': page('Scripts', `<p onclick="x()">Hi</p><script>alert(1)</script>`),
    });
    try {
      const run = await runCli(bundle, ['audit', 'a.html', '--format', 'json'], { cwd: s.dir });
      expect(run.stderr).toBe(
        'ghost-hunt: note: a.html: Removed before auditing, for safety: 1 script, 1 inline event handler.\n',
      );
      expect(() => {
        JSON.parse(run.stdout);
      }).not.toThrow();
    } finally {
      s.dispose();
    }
  });
});

test.describe('baseline and ratchet, end to end', () => {
  test('record mode writes the file, exits 0 without a baseline and without evaluating the gate', async () => {
    const s = scratch({ 'two.html': twoGhosts });
    try {
      const run = await runCli(
        bundle,
        ['audit', 'two.html', '--write-baseline', 'baseline/b.json', '--allow-growth'],
        { cwd: s.dir },
      );
      expect(run).toMatchObject({ code: 0, stderr: '' });
      expect(run.stdout).toBe(
        'Baseline written to baseline/b.json: 1 target, 2 ghosts recorded (0 fixed removed, 2 added).\n',
      );
      const text = readFileSync(join(s.dir, 'baseline/b.json'), 'utf8');
      expect(parseBaseline(text)).toEqual({
        schemaVersion: 1,
        axeVersion: AXE_VERSION,
        targets: { 'two.html': ['button-name::button', 'image-alt::img'] },
      });
      expect(text.endsWith('\n')).toBe(true);
    } finally {
      s.dispose();
    }
  });

  test('removing a ghost shrinks the baseline; adding one fails the gate and does not grow it', async () => {
    const s = scratch({ 'p.html': twoGhosts });
    try {
      const gateArgs = ['audit', 'p.html', '--baseline', 'b.json', '--fail-on', 'serious'];
      const ids = (): string[] =>
        parseBaseline(readFileSync(join(s.dir, 'b.json'), 'utf8')).targets['p.html'] ?? [];

      // 1. Record the two ghosts the page has today. The gate then passes.
      expect(
        (
          await runCli(
            bundle,
            ['audit', 'p.html', '--write-baseline', 'b.json', '--allow-growth'],
            { cwd: s.dir },
          )
        ).code,
      ).toBe(0);
      expect(ids()).toEqual(['button-name::button', 'image-alt::img']);
      expect((await runCli(bundle, gateArgs, { cwd: s.dir })).code).toBe(0);
      expect((await runCli(bundle, [...gateArgs, '--exact'], { cwd: s.dir })).code).toBe(0);

      // 2. Fix one ghost. A fixed ghost does not fail the plain gate, and --exact notices it.
      s.write('p.html', oneGhost);
      expect((await runCli(bundle, gateArgs, { cwd: s.dir })).code).toBe(0);
      const exact = await runCli(bundle, [...gateArgs, '--exact'], { cwd: s.dir });
      expect(exact.code).toBe(1);
      expect(exact.stdout).toContain('1 baseline ghost is no longer found (exact mode)');

      // 3. Ratchet down: the same file is the baseline and the output.
      const shrink = await runCli(
        bundle,
        ['audit', 'p.html', '--baseline', 'b.json', '--write-baseline', 'b.json'],
        { cwd: s.dir },
      );
      expect(shrink.code).toBe(0);
      expect(shrink.stdout).toContain('(1 fixed removed, 0 added)');
      expect(ids()).toEqual(['image-alt::img']);
      expect((await runCli(bundle, [...gateArgs, '--exact'], { cwd: s.dir })).code).toBe(0);

      // 4. Add a ghost. The gate fails on it and names it.
      s.write('p.html', page('Three', `${IMG_NO_ALT}<a href="#"></a>`));
      const added = await runCli(bundle, gateArgs, { cwd: s.dir });
      expect(added.code).toBe(1);
      expect(added.stdout).toContain('1 new ghost at serious or above');
      expect(added.stdout).toMatch(/serious {3}Nameless {6}link-name {2}a/);

      // 5. Recording without --allow-growth cannot let it in.
      const noGrowth = await runCli(
        bundle,
        ['audit', 'p.html', '--baseline', 'b.json', '--write-baseline', 'b.json'],
        { cwd: s.dir },
      );
      expect(noGrowth.code).toBe(0);
      expect(ids()).toEqual(['image-alt::img']);
      expect((await runCli(bundle, gateArgs, { cwd: s.dir })).code).toBe(1);

      // 6. Recording onto an existing file without --baseline cannot let it in either.
      await runCli(bundle, ['audit', 'p.html', '--write-baseline', 'b.json'], { cwd: s.dir });
      expect(ids()).toEqual(['image-alt::img']);

      // 7. Only --allow-growth takes it, on purpose.
      expect(
        (
          await runCli(
            bundle,
            ['audit', 'p.html', '--write-baseline', 'b.json', '--allow-growth'],
            { cwd: s.dir },
          )
        ).code,
      ).toBe(0);
      expect(ids()).toEqual(['image-alt::img', 'link-name::a']);
      expect((await runCli(bundle, gateArgs, { cwd: s.dir })).code).toBe(0);
    } finally {
      s.dispose();
    }
  });

  test('a partial run keeps the other targets in the baseline', async () => {
    const s = scratch({ 'a.html': oneGhost, 'b.html': oneGhost });
    try {
      await runCli(bundle, ['audit', '*.html', '--write-baseline', 'b.json', '--allow-growth'], {
        cwd: s.dir,
      });
      s.write('a.html', clean);
      await runCli(
        bundle,
        ['audit', 'a.html', '--baseline', 'b.json', '--write-baseline', 'b.json'],
        { cwd: s.dir },
      );
      expect(parseBaseline(readFileSync(join(s.dir, 'b.json'), 'utf8')).targets).toEqual({
        'a.html': [],
        'b.html': ['image-alt::img'],
      });
    } finally {
      s.dispose();
    }
  });

  test('a target missing from the baseline has all its ghosts new', async () => {
    const s = scratch({ 'a.html': oneGhost, 'other.html': clean });
    try {
      await runCli(
        bundle,
        ['audit', 'other.html', '--write-baseline', 'b.json', '--allow-growth'],
        { cwd: s.dir },
      );
      const run = await runCli(bundle, ['audit', 'a.html', '--baseline', 'b.json'], { cwd: s.dir });
      expect(run.code).toBe(1);
      expect(run.stdout).toContain('- 1 ghost at serious or above');
    } finally {
      s.dispose();
    }
  });

  test('a baseline from another axe-core is refused, unless it is re-recorded with --allow-growth', async () => {
    const s = scratch({ 'a.html': oneGhost });
    try {
      s.write(
        'b.json',
        '{"schemaVersion":1,"axeVersion":"1.2.3","targets":{"a.html":["image-alt::img"]}}',
      );
      const check = await runCli(bundle, ['audit', 'a.html', '--baseline', 'b.json'], {
        cwd: s.dir,
      });
      expect(check.code).toBe(2);
      // Recording without --allow-growth would keep ids of the old version, so it stops too.
      const noGrowth = await runCli(
        bundle,
        ['audit', 'a.html', '--baseline', 'b.json', '--write-baseline', 'b.json'],
        { cwd: s.dir },
      );
      expect(noGrowth.code).toBe(2);
      expect(readFileSync(join(s.dir, 'b.json'), 'utf8')).toContain('1.2.3');
      // The command the message asks for.
      const rerecord = await runCli(
        bundle,
        ['audit', 'a.html', '--baseline', 'b.json', '--write-baseline', 'b.json', '--allow-growth'],
        { cwd: s.dir },
      );
      expect(rerecord.code).toBe(0);
      expect(parseBaseline(readFileSync(join(s.dir, 'b.json'), 'utf8')).axeVersion).toBe(
        AXE_VERSION,
      );
    } finally {
      s.dispose();
    }
  });

  test('record mode writes nothing when an audit fails', async () => {
    const s = scratch({ 'a.html': clean, 'b.html': '<!doctype html><plaintext><p>x</p>' });
    try {
      const run = await runCli(
        bundle,
        ['audit', '*.html', '--write-baseline', 'b.json', '--allow-growth'],
        { cwd: s.dir },
      );
      expect(run.code).toBe(2);
      expect(existsSync(join(s.dir, 'b.json'))).toBe(false);
    } finally {
      s.dispose();
    }
  });

  test('a baseline file that exists but is broken stops record mode too', async () => {
    const s = scratch({ 'a.html': clean });
    try {
      writeFileSync(join(s.dir, 'b.json'), 'not json');
      const run = await runCli(
        bundle,
        ['audit', 'a.html', '--write-baseline', 'b.json', '--allow-growth'],
        { cwd: s.dir },
      );
      expect(run.code).toBe(2);
      expect(run.stderr).toContain('The baseline is not valid JSON');
      expect(readFileSync(join(s.dir, 'b.json'), 'utf8')).toBe('not json');
    } finally {
      s.dispose();
    }
  });
});
