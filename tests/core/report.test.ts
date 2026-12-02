import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DISCLAIMER, SNIPPET_MAX, SPECIES, WIDTHS } from '../../src/core/constants';
import { mapResults } from '../../src/core/ghosts';
import { hauntingLevel } from '../../src/core/level';
import {
  buildReport,
  mdCell,
  parseReport,
  reportToMarkdown,
  serializeReport,
} from '../../src/core/report';
import type { Report, RunnerPayload } from '../../src/core/types';
import { axeResults, ghostList, shadowList } from '../arbitraries';

// The real payload described in tests/core/ghosts.test.ts.
const sample = JSON.parse(
  readFileSync(new URL('../fixtures/axe-mapper-sample.json', import.meta.url), 'utf8'),
) as { payload: RunnerPayload };
const mapped = mapResults(sample.payload);
const sampleReport = buildReport({
  name: 'mapper-sample.html',
  width: 1280,
  axeVersion: sample.payload.axeVersion,
  ...mapped,
});

/** Cells of one Markdown table row: pipes that no backslash escapes. */
function cellCount(line: string): number {
  let pipes = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '\\') i += 1;
    else if (line[i] === '|') pipes += 1;
  }
  return pipes - 1;
}

describe('buildReport (R5.1)', () => {
  it('summarizes a real audit: level, label, counts, no rects, the disclaimer', () => {
    expect(sampleReport.schemaVersion).toBe(1);
    expect(sampleReport.tool).toEqual({ name: 'a11y-ghost-hunt', axeVersion: '4.14.1' });
    expect(sampleReport.target).toEqual({ name: 'mapper-sample.html', width: 1280 });
    expect(sampleReport.level).toBe(43); // W = 10 + 6
    expect(sampleReport.label).toBe('Restless');
    expect(sampleReport.counts).toEqual({
      total: 2,
      byImpact: { critical: 1, serious: 1, moderate: 0, minor: 0 },
      bySpecies: {
        Faded: 1,
        Nameless: 1,
        Lost: 0,
        Poltergeist: 0,
        Imp: 0,
        Hex: 0,
        Babel: 0,
        Doppelganger: 0,
        Shackle: 0,
        Wisp: 0,
      },
      shadows: 1,
    });
    expect(Object.keys(sampleReport.counts.bySpecies)).toEqual([...SPECIES]);
    for (const item of [...sampleReport.ghosts, ...sampleReport.shadows]) {
      expect(item).not.toHaveProperty('rect');
    }
    expect(sampleReport.ghosts.map((g) => g.id)).toEqual([
      'image-alt::img',
      'color-contrast::.low',
    ]);
    expect(sampleReport.ghosts[1]?.contrast?.expectedContrastRatio).toBe(4.5);
    expect(sampleReport.disclaimer).toBe(DISCLAIMER);
  });

  it('does not let Shadows change the level', () => {
    const without = buildReport({
      ...sampleReport.target,
      axeVersion: '4.14.1',
      ...mapped,
      shadows: [],
    });
    expect(sampleReport.counts.shadows).toBe(1);
    expect(without.level).toBe(sampleReport.level);
    expect(sampleReport.level).toBe(hauntingLevel(mapped.ghosts));
  });

  it('writes fixed key order, two-space indent and a trailing newline, and no timestamp', () => {
    const text = serializeReport(sampleReport);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.split('\n').slice(0, 5)).toEqual([
      '{',
      '  "schemaVersion": 1,',
      '  "tool": {',
      '    "name": "a11y-ghost-hunt",',
      '    "axeVersion": "4.14.1"',
    ]);
    const topKeys = [...text.matchAll(/^ {2}"([^"]+)":/gm)].map((m) => m[1]);
    expect(topKeys).toEqual([
      'schemaVersion',
      'tool',
      'target',
      'level',
      'label',
      'counts',
      'ghosts',
      'shadows',
      'disclaimer',
    ]);
    expect(text).not.toMatch(/time|date/i);
  });
});

describe('parseReport (R5.3)', () => {
  const text = serializeReport(sampleReport);
  const edited = (change: (r: Record<string, unknown>) => void): string => {
    const raw = JSON.parse(text) as Record<string, unknown>;
    change(raw);
    return JSON.stringify(raw);
  };

  it('reads back what serializeReport wrote', () => {
    expect(parseReport(text)).toEqual({ ok: true, value: sampleReport });
  });

  it('returns an error value, never throws, for text that is not one of our reports', () => {
    const bad = [
      '',
      'not json',
      '{"schemaVersion": 1',
      'null',
      '[]',
      edited((r) => (r['schemaVersion'] = 2)),
      edited((r) => (r['generatedAt'] = '2026-12-02')),
      edited((r) => (r['level'] = 101)),
      edited((r) => (r['level'] = 4.5)),
      edited((r) => (r['label'] = 'Spooky')),
      edited((r) => (r['disclaimer'] = 'This page is compliant.')),
      edited((r) => delete r['ghosts']),
      edited((r) => {
        const ghosts = r['ghosts'] as Record<string, unknown>[];
        if (ghosts[0]) ghosts[0]['html'] = 'x'.repeat(SNIPPET_MAX + 1);
      }),
      edited((r) => {
        const ghosts = r['ghosts'] as Record<string, unknown>[];
        if (ghosts[0]) ghosts[0]['rect'] = { x: 0, y: 0, width: 1, height: 1 };
      }),
      edited((r) => {
        const ghosts = r['ghosts'] as Record<string, unknown>[];
        if (ghosts[0]) ghosts[0]['impact'] = 'spooky';
      }),
    ];
    for (const input of bad) {
      const result = parseReport(input);
      expect(result.ok, input.slice(0, 80)).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
    }
  });
});

describe('Report: properties', () => {
  it('Property 13: Report round trip', () => {
    // Feature: 01-audit-engine, Property 13
    // Validates: Requirements 5.1, 5.3, 7.1
    const loneSurrogates = fc.string({
      unit: fc.integer({ min: 0xd800, max: 0xdfff }).map((c) => String.fromCharCode(c)),
      maxLength: 3,
    });
    const name = fc.oneof(
      fc.constantFrom('cursed-bakery.html', 'pasted.html', ''),
      fc.string({ unit: 'grapheme' }),
      loneSurrogates,
    );
    const width = fc.oneof(fc.constantFrom(...WIDTHS), fc.integer({ min: 1, max: 10_000 }));
    const found = fc.oneof(
      fc.record({ ghosts: ghostList, shadows: shadowList }),
      axeResults.map(mapResults),
    );
    fc.assert(
      fc.property(name, width, fc.string(), found, (n, w, axeVersion, { ghosts, shadows }) => {
        const report = buildReport({ name: n, width: w, axeVersion, ghosts, shadows });
        const text = serializeReport(report);
        const parsed = parseReport(text);
        if (!parsed.ok) throw new Error(parsed.error);
        expect(parsed.value).toEqual(report);
        expect(parsed.value).toStrictEqual(report);
        expect(serializeReport(report)).toBe(text);
        expect(serializeReport(parsed.value)).toBe(text);
      }),
    );
  });
});

describe('mdCell and reportToMarkdown (R5.2)', () => {
  it('escapes known nasty strings', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['a|b', 'a\\|b'],
      ['line\nbreak\r\nand\rmore\u2028end', 'line break and more end'],
      ['<img src=x onerror=alert(1)>', '&lt;img src=x onerror=alert(1)&gt;'],
      ['`code` and ``more``', '\\`code\\` and \\`\\`more\\`\\`'],
      ['[click](javascript:alert(1))', '\\[click\\](javascript:alert(1))'],
      ['![img](x.png)', '!\\[img\\](x.png)'],
      ['**bold** _it_ ~~gone~~', '\\*\\*bold\\*\\* \\_it\\_ \\~\\~gone\\~\\~'],
      ['back\\slash\\|pipe', 'back\\\\slash\\\\\\|pipe'],
      ['&amp; &', '&amp;amp; &amp;'],
      ['é 日本語 👻', 'é 日本語 👻'],
      ['', ''],
    ];
    for (const [input, output] of cases) expect(mdCell(input), JSON.stringify(input)).toBe(output);
  });

  it('keeps every table row at the expected number of cells for nasty input', () => {
    const nasty = ['a | b', '|||', '\\|', '\\', '`|`', 'x\n| y |', '<td>|</td>', '👻|👻'];
    const report = buildReport({
      name: '| name |',
      width: 375,
      axeVersion: '4.14.1',
      ghosts: nasty.map((s, i) => ({
        ...mapped.ghosts[0]!,
        id: `r${String(i)}::${s}`,
        target: [s],
        html: s,
        help: s,
      })),
      shadows: nasty.map((s, i) => ({ ...mapped.shadows[0]!, id: `s${String(i)}`, message: s })),
    });
    const lines = reportToMarkdown(report).split('\n');
    const ghostRows = lines.filter((l) => /^\| (critical|serious|moderate|minor) \|/.test(l));
    const shadowRows = lines.filter((l) => l.startsWith('| Faded |'));
    expect(ghostRows).toHaveLength(nasty.length);
    expect(shadowRows).toHaveLength(nasty.length);
    for (const line of ghostRows) expect(cellCount(line), line).toBe(7);
    for (const line of shadowRows) expect(cellCount(line), line).toBe(6);
  });

  it('writes the level sentence, both tables and the disclaimer', () => {
    const md = reportToMarkdown(sampleReport);
    expect(md.startsWith('# A11y Ghost Hunt report: mapper-sample.html\n')).toBe(true);
    expect(md).toContain('Haunting level 43 of 100: Restless');
    expect(md).toContain('- Ghosts: 2 (critical 1, serious 1, moderate 0, minor 0)');
    expect(md).toContain('| critical | Nameless | image-alt | 1.1.1 | img |');
    expect(md).toContain('| Faded | color-contrast | 1.4.3 | .grad |');
    expect(md).toContain(`> ${DISCLAIMER}`);
    expect(md.endsWith('\n')).toBe(true);
  });

  it('says what an empty audit means without claiming the page is accessible', () => {
    const empty: Report = buildReport({
      name: 'calm.html',
      width: 768,
      axeVersion: '4.14.1',
      ghosts: [],
      shadows: [],
    });
    const md = reportToMarkdown(empty);
    expect(md).toContain('Haunting level 0 of 100: Calm');
    expect(md).toContain("No automated violations found. Automated tools can't find every issue");
    expect(md).toContain('## Shadows (needs a human look)\n\nNone.');
    expect(md).not.toMatch(/is accessible|is compliant|passes WCAG/i);
  });
});
