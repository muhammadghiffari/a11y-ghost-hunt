import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AXE_TAGS } from '../../src/core/constants';
import { extractWcag } from '../../src/core/wcag';
import { OBSOLETE_IN_WCAG22, understandingUrl, wcag22Criterion } from '../../src/core/wcag22';
import { GUIDANCE } from '../../src/exorcism/guidance';
import {
  GUIDE_AXE_VERSION,
  GUIDE_DETAILS,
  GUIDE_DETAILS_LIST,
  detailFor,
  examplePage,
  guideTexts,
  type GuideDetail,
} from '../../src/exorcism/guidanceDetail';
import { SOURCE_HOSTS, sourceProblem } from '../../src/exorcism/guidanceSources';

// Validates: Requirements 4.3, 4.4, 4.6 (spec 03). The examples are checked with axe in
// guidanceDetail.examples.test.ts (jsdom) and tests/e2e/guide-examples.spec.ts (Chromium).

const PACKAGE = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as {
  dependencies: Record<string, string>;
};

const allRules = axe.getRules();
const runRules = new Set(axe.getRules([...AXE_TAGS]).map((r) => r.ruleId));

/** axe's own rule objects carry `reviewOnFail`; the public getRules() does not show it. */
const auditRules = (
  axe as unknown as { _audit: { rules: Array<{ id: string; reviewOnFail: boolean }> } }
)._audit.rules;

function tagsOf(ruleId: string): string[] {
  return allRules.find((r) => r.ruleId === ruleId)?.tags ?? [];
}

function helpUrlOf(ruleId: string): string {
  return allRules.find((r) => r.ruleId === ruleId)?.helpUrl ?? '';
}

const forEachGuide = (name: string, check: (d: GuideDetail) => void) =>
  it.each(GUIDE_DETAILS_LIST.map((d) => [d.rules.join(', '), d] as const))(`${name}: %s`, (_, d) =>
    check(d),
  );

/**
 * One or more sentences that end with a period and start with a capital letter, a color, "axe",
 * a quoted value, or a piece of markup that a sentence may open with (aria-label, tabindex="0").
 */
const SENTENCES = /^(?:[A-Z#"]|axe\b|aria-|alt\b|lang\b|tabindex=|maximum-scale=).*[.]$/s;

/** Starting words of an imperative step. A test failure here names the step to rewrite. */
const IMPERATIVE_START = new Set([
  'Add',
  'Ask',
  'Change',
  'Check',
  'Choose',
  'Consider',
  'Darken',
  'Decide',
  'Describe',
  'Find',
  'For',
  'Give',
  'Go',
  'If',
  'Keep',
  'Leave',
  'List',
  'Look',
  'Make',
  'Mark',
  'Move',
  'Name',
  'Note',
  'Offer',
  'Open',
  'Put',
  'Remove',
  'Replace',
  'Run',
  'Search',
  'Turn',
  'Underline',
  'Update',
  'Use',
  'Wrap',
  'Write',
]);

/** Words that would make a guide marketing or a legal promise (R4.6). */
const FORBIDDEN =
  /sponsor|advert|lawsuit|legal|liabilit|complian|conform|certif|guarantee|\bADA\b|\brisk/i;

describe('detailed guides: shape (R4.3, R4.6)', () => {
  it('pins the same axe-core version as the app', () => {
    expect(GUIDE_AXE_VERSION).toBe(axe.version);
    expect(PACKAGE.dependencies['axe-core']).toBe(GUIDE_AXE_VERSION);
  });

  it('gives each rule at most one guide, and the index agrees with the list', () => {
    const rules = GUIDE_DETAILS_LIST.flatMap((d) => d.rules);
    expect(new Set(rules).size).toBe(rules.length);
    expect(Object.keys(GUIDE_DETAILS).sort()).toEqual([...rules].sort());
    for (const d of GUIDE_DETAILS_LIST) for (const r of d.rules) expect(detailFor(r)).toBe(d);
  });

  it('writes guides only for rules axe-core can report as violations with the app tags', () => {
    for (const rule of Object.keys(GUIDE_DETAILS)) {
      expect(runRules.has(rule), `${rule} runs under AXE_TAGS`).toBe(true);
      // axe leaves experimental rules out of a run by tags unless the tag is asked for.
      expect(tagsOf(rule), rule).not.toContain('experimental');
      expect(tagsOf(rule), rule).not.toContain('deprecated');
      expect(auditRules.find((r) => r.id === rule)?.reviewOnFail, `${rule} reviewOnFail`).toBe(
        false,
      );
    }
  });

  it('keeps the short guidance for every rule that has a guide', () => {
    for (const rule of Object.keys(GUIDE_DETAILS))
      expect(Object.hasOwn(GUIDANCE, rule), rule).toBe(true);
  });

  forEachGuide('has at least one example for each of its rules, and only for them', (d) => {
    for (const rule of d.rules)
      expect(
        d.examples.some((e) => e.ruleId === rule),
        rule,
      ).toBe(true);
    for (const e of d.examples) expect(d.rules).toContain(e.ruleId);
  });

  forEachGuide('writes full sentences in every text field', (d) => {
    for (const text of [d.summary, d.affected, ...d.mistakes, ...d.verify.map((v) => v.text)]) {
      expect(text).toMatch(SENTENCES);
    }
    for (const e of d.examples) {
      expect(e.bad.why).toMatch(SENTENCES);
      expect(e.good.why).toMatch(SENTENCES);
    }
    if (d.browserOnly !== undefined) expect(d.browserOnly).toMatch(SENTENCES);
  });

  forEachGuide('keeps the summary short (at most three sentences)', (d) => {
    expect(d.summary.split(/(?<=[.!?])\s+(?=[A-Z])/).length).toBeLessThanOrEqual(3);
  });

  forEachGuide('has 3 to 8 numbered steps, each an imperative sentence', (d) => {
    expect(d.steps.length).toBeGreaterThanOrEqual(3);
    expect(d.steps.length).toBeLessThanOrEqual(8);
    for (const step of d.steps) {
      expect(step).toMatch(SENTENCES);
      expect(IMPERATIVE_START, step).toContain(step.split(/[\s,]/)[0]);
    }
  });

  forEachGuide('has common mistakes and a few hand checks', (d) => {
    expect(d.mistakes.length).toBeGreaterThanOrEqual(1);
    expect(d.verify.length).toBeGreaterThanOrEqual(1);
    expect(d.verify.length).toBeLessThanOrEqual(4);
  });

  forEachGuide(
    'says in exactly one sentence what tools miss and that the hand check covers it',
    (d) => {
      expect(d.automationLimit).toMatch(/^axe\b.*\.$/);
      expect(d.automationLimit).not.toMatch(/[.!?]\s+\S/);
    },
  );

  forEachGuide('contains no sponsored text, legal language or promise of conformance', (d) => {
    for (const text of guideTexts(d)) expect(text).not.toMatch(FORBIDDEN);
  });

  forEachGuide('has examples whose two sides differ and fit their scope', (d) => {
    for (const e of d.examples) {
      expect(e.bad.markup).not.toBe(e.good.markup);
      for (const markup of [e.bad.markup, e.good.markup]) {
        if (e.scope === 'document') expect(markup.startsWith('<!doctype html>\n')).toBe(true);
        else expect(markup).not.toMatch(/<html|<head|<body|<!doctype/i);
      }
    }
  });

  it('places a fragment in a clean page with a lang, a title, a main and an h1', () => {
    const page = examplePage('<p>x</p>');
    expect(page).toContain('<html lang="en">');
    expect(page).toContain('<title>Example</title>');
    expect(page).toMatch(/<main>\n<h1>Example<\/h1>\n<p>x<\/p>\n<\/main>/);
  });
});

describe('detailed guides: WCAG 2.2 criteria (R4.4)', () => {
  forEachGuide(
    'cites only WCAG 2.2 criteria, with the W3C name, level and Understanding URL',
    (d) => {
      for (const c of d.criteria) {
        expect(OBSOLETE_IN_WCAG22, c.id).not.toContain(c.id);
        const known = wcag22Criterion(c.id);
        expect(known, c.id).not.toBeNull();
        if (known === null) continue;
        expect({ name: c.name, level: c.level, url: c.understandingUrl }).toEqual({
          name: known.name,
          level: known.level,
          url: understandingUrl(known),
        });
      }
    },
  );

  forEachGuide('cites exactly the WCAG criteria axe-core tags its rules with', (d) => {
    const fromAxe = new Set(
      d.rules
        .flatMap((r) => extractWcag(tagsOf(r)))
        .filter((id) => !OBSOLETE_IN_WCAG22.includes(id)),
    );
    expect(d.criteria.map((c) => c.id).sort()).toEqual([...fromAxe].sort());
  });

  forEachGuide('cites no criterion twice', (d) => {
    const cited = d.criteria.map((c) => c.id);
    expect(new Set(cited).size).toBe(cited.length);
  });
});

describe('detailed guides: sources (R4.4)', () => {
  it('allows exactly three hosts', () => {
    expect(SOURCE_HOSTS).toEqual(['www.w3.org', 'dequeuniversity.com', 'developer.mozilla.org']);
  });

  forEachGuide('links only https URLs on the allowed hosts, in the shape of their kind', (d) => {
    for (const s of d.sources) expect(sourceProblem(s), s.url).toBeNull();
    for (const c of d.criteria) {
      expect(
        sourceProblem({ title: c.name, url: c.understandingUrl, kind: 'w3c-understanding' }),
      ).toBeNull();
    }
  });

  it('lists every source URL in docs/SOURCES.md with its check status', () => {
    const doc = readFileSync(new URL('../../docs/SOURCES.md', import.meta.url), 'utf8');
    const rows = new Map(
      doc
        .split('\n')
        .filter((line) => line.startsWith('| https://'))
        .map((line) => {
          const cells = line.split('|').map((c) => c.trim());
          return [cells[1] ?? '', cells[4] ?? ''] as const;
        }),
    );
    const urls = new Set(GUIDE_DETAILS_LIST.flatMap((d) => d.sources.map((s) => s.url)));
    for (const url of urls) {
      expect(rows.get(url), url).toMatch(/^(?:not verified|\d{3} on \d{4}-\d{2}-\d{2})$/);
    }
    expect([...rows.keys()].filter((url) => !urls.has(url))).toEqual([]);
  });

  forEachGuide('lists each source once, with a title', (d) => {
    const urls = d.sources.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const s of d.sources) expect(s.title.trim().length).toBeGreaterThan(5);
  });

  forEachGuide('links the axe page of each rule, as axe-core itself links it', (d) => {
    for (const rule of d.rules) {
      const own = helpUrlOf(rule).replace(/\?.*$/, '');
      expect(own).not.toBe('');
      expect(d.sources.filter((s) => s.kind === 'axe').map((s) => s.url)).toContain(own);
    }
  });

  forEachGuide('links the Understanding page of each cited criterion', (d) => {
    const linked = d.sources.filter((s) => s.kind === 'w3c-understanding').map((s) => s.url);
    for (const c of d.criteria) expect(linked).toContain(c.understandingUrl);
  });

  it.each([
    [
      'http, not https',
      {
        title: 't',
        url: 'http://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
        kind: 'w3c-understanding',
      },
    ],
    [
      'another host',
      {
        title: 't',
        url: 'https://example.com/WAI/WCAG22/Understanding/keyboard.html',
        kind: 'w3c-understanding',
      },
    ],
    [
      'a look-alike host',
      {
        title: 't',
        url: 'https://www.w3.org.evil.test/WAI/ARIA/apg/patterns/button/',
        kind: 'apg',
      },
    ],
    [
      'credentials',
      { title: 't', url: 'https://user@www.w3.org/WAI/ARIA/apg/patterns/button/', kind: 'apg' },
    ],
    [
      'a port',
      { title: 't', url: 'https://developer.mozilla.org:8443/en-US/docs/Web/HTML', kind: 'mdn' },
    ],
    [
      'the wrong kind',
      { title: 't', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML', kind: 'axe' },
    ],
    [
      'a query string',
      { title: 't', url: 'https://dequeuniversity.com/rules/axe/4.14/label?x=1', kind: 'axe' },
    ],
    ['not a URL', { title: 't', url: 'javascript:alert(1)', kind: 'mdn' }],
  ] as const)('rejects a source with %s', (_, source) => {
    expect(sourceProblem(source)).not.toBeNull();
  });
});
