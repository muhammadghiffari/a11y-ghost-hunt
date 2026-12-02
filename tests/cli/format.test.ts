// Spec 05 task 4: the three report formats and the step summary. Properties 6 and 7 are
// optional and not written here; these are example tests, including the hostile-text cases.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Baseline } from '../../cli/baseline';
import {
  CELL_MAX,
  escapeCell,
  formatJson,
  formatMarkdown,
  formatRemovalNote,
  formatText,
  plainText,
} from '../../cli/format';
import { evaluateGate, type GateOptions, type TargetResult } from '../../cli/gate';
import { appendStepSummary } from '../../cli/summary';
import { ghostId } from '../../src/core/ghosts';
import { buildReport, ReportSchema } from '../../src/core/report';
import type { SanitizeReport } from '../../src/core/sanitize';
import type { Ghost, Impact } from '../../src/core/types';

const OPTIONS: GateOptions = { failOn: 'serious', maxLevel: null, exact: false };

function ghost(
  ruleId: string,
  selector: string,
  impact: Impact,
  extra: Partial<Ghost> = {},
): Ghost {
  return {
    id: ghostId(ruleId, [selector]),
    ruleId,
    impact,
    species: 'Faded',
    wcag: [],
    target: [selector],
    html: `<p>${selector}</p>`,
    rect: null,
    help: 'Elements must have sufficient color contrast',
    helpUrl: 'https://example.test',
    summary: 'summary',
    ...extra,
  };
}

function result(name: string, ghosts: Ghost[]): TargetResult {
  return {
    name,
    report: buildReport({ name, width: 1280, axeVersion: '4.14.1', ghosts, shadows: [] }),
  };
}

const a = result('src/demo/a.html', [
  ghost('color-contrast', '.hero > h2', 'serious'),
  ghost('region', 'main', 'minor'),
]);
const b = result('src/demo/b.html', []);
const baseline: Baseline = {
  schemaVersion: 1,
  axeVersion: '4.14.1',
  targets: { 'src/demo/a.html': [ghostId('region', ['main']), 'gone::x'] },
};

/** The number of `|` that are not escaped, reading `\` as "the next character is text". */
function unescapedPipes(line: string): number {
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '\\') i += 1;
    else if (line[i] === '|') count += 1;
  }
  return count;
}

describe('formatText (R4.1)', () => {
  const gate = evaluateGate([a, b], baseline, OPTIONS);
  const text = formatText(gate, [a, b]);

  it('prints name, level and label, impact counts, the verdict with reasons and the new ghosts', () => {
    expect(text).toContain('src/demo/a.html\n');
    expect(text).toMatch(/Haunting level \d+ of 100: \w+/);
    expect(text).toContain('critical 0, serious 1, moderate 0, minor 1');
    expect(text).toContain('Verdict: FAIL');
    expect(text).toContain('- 1 new ghost at serious or above');
    expect(text).toContain('New ghosts:');
    expect(text).toMatch(/serious {3}Faded {9}color-contrast {2}\.hero > h2/);
    expect(text).toContain('Baseline: 1 new, 1 known, 1 fixed');
    expect(text.trimEnd().endsWith('Gate: FAIL (1 of 2 targets failed)')).toBe(true);
  });

  it('does not list known ghosts as new', () => {
    expect(text).not.toMatch(/minor {2}Faded/);
  });

  it('says PASS for a clean target and for a passing gate', () => {
    const clean = evaluateGate([b], null, OPTIONS);
    const out = formatText(clean, [b]);
    expect(out).toContain('Verdict: PASS');
    expect(out).toContain('Gate: PASS (1 target)');
    expect(out).not.toContain('New ghosts:');
  });

  it('never sends a control character from the page or a file name to the terminal', () => {
    const evil = result('dir/\u001b[2Jx.html', [
      ghost('color-contrast', 'p\u001b]0;pwned\u0007', 'critical', { ruleId: 'rule\u0000id' }),
    ]);
    const out = formatText(evaluateGate([evil], null, OPTIONS), [evil]);
    // eslint-disable-next-line no-control-regex
    expect(out).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
    expect(out).toContain('\\u001b[2J');
    expect(plainText('a\tb\nc')).toBe('a\\u0009b\\u000ac');
  });
});

describe('formatJson (R4.2)', () => {
  const gate = evaluateGate([a, b], baseline, OPTIONS);
  const parsed: unknown = JSON.parse(formatJson(gate, [a, b]));

  it('has the shape { schemaVersion: 1, results: [Report...], gate }', () => {
    expect(parsed).toMatchObject({ schemaVersion: 1, gate: { passed: false } });
    expect(Object.keys(parsed as object)).toEqual(['schemaVersion', 'results', 'gate']);
    const { results } = parsed as { results: unknown[] };
    expect(results).toHaveLength(2);
    for (const report of results) expect(ReportSchema.safeParse(report).success).toBe(true);
  });

  it('lists the gate per target with new, known and fixed ids and the reasons', () => {
    const { gate: g } = parsed as { gate: { targets: Array<Record<string, unknown>> } };
    expect(g.targets[0]).toMatchObject({
      name: 'src/demo/a.html',
      newIds: [ghostId('color-contrast', ['.hero > h2'])],
      knownIds: [ghostId('region', ['main'])],
      fixedIds: ['gone::x'],
      reasons: ['1 new ghost at serious or above'],
      passed: false,
    });
  });

  it('is two-space indented and ends with one newline', () => {
    const text = formatJson(gate, [a, b]);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
    expect(text).toContain('\n  "results": [');
  });
});

describe('formatMarkdown (R4.3)', () => {
  const gate = evaluateGate([a, b], baseline, OPTIONS);
  const md = formatMarkdown(gate, [a, b]);

  it('starts with a summary table: target, level, label, the four impacts, verdict', () => {
    const lines = md.split('\n');
    expect(lines[0]).toBe('# A11y Ghost Hunt: gate failed');
    expect(lines[2]).toBe(
      '| Target | Level | Label | Critical | Serious | Moderate | Minor | Verdict |',
    );
    expect(lines[3]).toBe('| --- | --- | --- | --- | --- | --- | --- | --- |');
    expect(lines[4]).toMatch(
      /^\| src\/demo\/a\.html \| \d+ \| \w+ \| 0 \| 1 \| 0 \| 1 \| Fail \|$/,
    );
    expect(lines[5]).toMatch(/^\| src\/demo\/b\.html \| 0 \| Calm \| 0 \| 0 \| 0 \| 0 \| Pass \|$/);
  });

  it('has one section per target, with a table of its new ghosts or a plain sentence', () => {
    expect(md).toContain('## src/demo/a.html');
    expect(md).toContain('## src/demo/b.html');
    expect(md).toContain('| Impact | Species | Rule | Element | HTML | Problem |');
    expect(md).toContain('| serious | Faded | color-contrast |');
    expect(md).toContain('No new ghosts.');
    expect(md).not.toContain('| minor |');
  });

  it('escapes hostile text so a row keeps its shape and no markup starts', () => {
    const nasty = [
      '<img src=x onerror=alert(1)> | `code` *bold* _it_ [l](http://x) \\ ~~s~~',
      'line one\nline two\r\nline three\u2028four',
      '| | | | |',
      '`` ` ``',
      '![img](http://evil)',
      '<script>alert(1)</script>',
      'x'.repeat(5000),
    ];
    const evil = result('evil | name.html', [
      ...nasty.map((text, i) =>
        ghost('color-contrast', `.n${String(i)}`, 'critical', {
          html: text,
          help: text,
          target: [text],
          id: `id${String(i)}`,
        }),
      ),
    ]);
    const out = formatMarkdown(evaluateGate([evil], null, OPTIONS), [evil]);
    const tableRows = out.split('\n').filter((line) => line.startsWith('|'));
    expect(tableRows.length).toBeGreaterThan(nasty.length);
    for (const line of tableRows) {
      // 8 cells in the summary table, 6 in the ghost table; plus the leading and trailing pipe.
      const pipes = unescapedPipes(line);
      expect([9, 7]).toContain(pipes);
    }
    // No raw line break inside the body of a row: every line of the output is one row, one
    // heading, one list item, a quote or empty.
    for (const line of out.split('\n')) {
      expect(line).toMatch(/^(\||#|- |>|$|Haunting level)/);
    }
    expect(out).not.toMatch(/<(?!\/?br>)[a-z!/]/i);
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<img');
    expect(out).not.toMatch(/(?<!\\)`/);
    expect(out).not.toMatch(/(?<!\\)\[/);
  });

  it('cuts long cells at CELL_MAX characters with an ellipsis, without splitting a pair', () => {
    const cell = escapeCell(`${'a'.repeat(CELL_MAX - 2)}👻👻👻`);
    expect(Array.from(cell).length).toBe(CELL_MAX);
    expect(cell.endsWith('\u2026')).toBe(true);
    expect(cell).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
    expect(escapeCell('short')).toBe('short');
    expect(escapeCell('x'.repeat(CELL_MAX))).toBe('x'.repeat(CELL_MAX));
  });

  it('turns line breaks, pipes and angle brackets into harmless text', () => {
    expect(escapeCell('a|b')).toBe('a\\|b');
    expect(escapeCell('a\nb')).toBe('a b');
    expect(escapeCell('<b>')).toBe('&lt;b&gt;');
    expect(escapeCell('*_`[]')).toBe('\\*\\_\\`\\[\\]');
  });
});

describe('determinism (R4.4)', () => {
  const c = result('src/demo/c.html', [ghost('list', 'ul', 'moderate')]);
  const all = [a, b, c];
  const formats = [
    ['text', formatText],
    ['json', formatJson],
    ['md', formatMarkdown],
  ] as const;

  it.each(formats)('%s: the same input gives the same bytes, in any target order', (_n, format) => {
    const first = format(evaluateGate(all, baseline, OPTIONS), all);
    expect(format(evaluateGate(all, baseline, OPTIONS), all)).toBe(first);
    const shuffled = [c, a, b];
    expect(format(evaluateGate(shuffled, baseline, OPTIONS), shuffled)).toBe(first);
    expect(format(evaluateGate([...all].reverse(), baseline, OPTIONS), [...all].reverse())).toBe(
      first,
    );
  });

  it.each(formats)('%s: no timestamp and no absolute path', (_n, format) => {
    const out = format(evaluateGate(all, baseline, OPTIONS), all);
    expect(out).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
    expect(out).not.toContain(process.cwd());
    expect(out).not.toMatch(/(^|\s)\/(home|Users|tmp|projects)\//);
  });
});

describe('formatRemovalNote (R1.6)', () => {
  const clean: SanitizeReport = {
    removed: {
      script: 0,
      iframe: 0,
      object: 0,
      embed: 0,
      base: 0,
      noscript: 0,
      metaRefresh: 0,
      link: 0,
      eventHandler: 0,
      scriptUrl: 0,
      smilHref: 0,
    },
    externalResources: 0,
  };

  it('is null when the Sanitizer changed nothing', () => {
    expect(formatRemovalNote('a.html', clean)).toBeNull();
  });

  it('names the file and what was removed', () => {
    const note = formatRemovalNote('a.html', {
      removed: { ...clean.removed, script: 2, eventHandler: 1 },
      externalResources: 1,
    });
    expect(note).toBe(
      "a.html: Removed before auditing, for safety: 2 scripts, 1 inline event handler. 1 external resource can't load here; results reflect the page without it.",
    );
  });
});

describe('appendStepSummary (R4.5)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ghost-hunt-summary-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('appends to the file and keeps what other steps wrote', async () => {
    const file = join(dir, 'summary.md');
    writeFileSync(file, 'earlier step\n');
    expect(await appendStepSummary('# report', { GITHUB_STEP_SUMMARY: file })).toBe(true);
    expect(await appendStepSummary('second\n', { GITHUB_STEP_SUMMARY: file })).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe('earlier step\n# report\nsecond\n');
  });

  it('writes nothing when the variable is unset or empty', async () => {
    expect(await appendStepSummary('x', {})).toBe(false);
    expect(await appendStepSummary('x', { GITHUB_STEP_SUMMARY: '' })).toBe(false);
  });
});
