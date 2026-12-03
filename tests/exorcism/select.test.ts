// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildAuditDocument } from '../../src/core/srcdoc';
import {
  headSelectorProblem,
  resolveSingle,
  resolveTarget,
  structuralSelector,
} from '../../src/exorcism/select';
import { htmlWithInjections } from '../arbitraries';
import { numRuns } from '../numRuns';
import { sanitizedOrNull } from '../sanitizeHelpers';

const parser = new DOMParser();

// Several metas in <head>: the review's selector-drift case (spec 01 R2.9, spec 03 R1.3).
const PAGE = [
  '<!doctype html><html lang="en"><head>',
  '<meta charset="utf-8">',
  '<meta name="description" content="A page">',
  '<meta name="viewport" content="width=device-width, user-scalable=no">',
  '<title>Drift</title>',
  '</head><body>',
  '<p id="one">One</p><p class="twin">A</p><p class="twin">B</p>',
  '</body></html>',
].join('');

function audit(html = PAGE): Document {
  return buildAuditDocument(html, parser);
}

describe('resolveTarget (R1.3, R6.4)', () => {
  it('resolves a selector that matches exactly one element', () => {
    const doc = audit();
    const out = resolveTarget(doc, ['#one']);
    expect(out.ok && out.value.textContent).toBe('One');
    expect(resolveSingle(doc, ['#one'])?.id).toBe('one');
  });

  it.each([
    [[], 'axe gave no selector'],
    [[''], 'axe gave no selector'],
    [['iframe', '#one'], 'inside a frame'],
    [['my-widget >>> button'], 'inside a shadow root'],
    [['p[[['], 'could not be read'],
    [['#missing'], 'matches no element'],
    [['.twin'], 'matches 2 elements'],
    [['p'], 'matches 3 elements'],
  ])('%j is refused: %s', (target, reason) => {
    const out = resolveTarget(audit(), target);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error).toContain(reason);
    expect(resolveSingle(audit(), target)).toBeNull();
  });

  it('never resolves to a node the audit inserted', () => {
    const doc = audit();
    const meta = resolveTarget(doc, ['head > meta:nth-child(1)']);
    expect(meta.ok).toBe(false);
    if (!meta.ok) expect(meta.error).toContain('the audit added');
    const scripts = resolveTarget(doc, ['head > script']);
    expect(scripts.ok).toBe(false);
    if (!scripts.ok)
      expect(scripts.error).toBe(
        'The selector matches 3 elements, 3 of them in <head>, so no automatic edit.',
      );
  });
});

describe('selector drift in <head> (task 2.5, R1.3)', () => {
  it('a positional head selector from the srcdoc resolves to the same meta in the audit document', () => {
    // In the srcdoc the CSP meta is child 1, so the viewport meta is child 4.
    const target = ['head > meta:nth-child(4)'];
    const el = resolveSingle(audit(), target);
    expect(el?.getAttribute('name')).toBe('viewport');
    // A plain parse of the Sanitized HTML would point somewhere else: child 4 there is <title>.
    const plain = parser.parseFromString(PAGE, 'text/html');
    expect(plain.querySelectorAll(target[0] ?? '')).toHaveLength(0);
    expect(plain.querySelector('head > meta:nth-child(3)')?.getAttribute('name')).toBe('viewport');
    expect(resolveSingle(audit(), ['head > meta:nth-child(3)'])?.getAttribute('name')).toBe(
      'description',
    );
  });

  it('a head selector that matches two elements is refused with a reason', () => {
    const problem = headSelectorProblem(audit(), 'meta[name]');
    expect(problem).toBe(
      'The selector matches 2 elements, 2 of them in <head>, so no automatic edit.',
    );
    const out = resolveTarget(audit(), ['meta[name]']);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error).toBe(problem);
  });

  it('a head selector that matches nothing says so, and body selectors are not its business', () => {
    expect(headSelectorProblem(audit(), 'head > meta:nth-child(9)')).toBe(
      'The selector matches nothing in <head>, so no automatic edit.',
    );
    expect(headSelectorProblem(audit(), 'head > meta:nth-child(4)')).toBeNull();
    expect(headSelectorProblem(audit(), '.twin')).toBeNull();
    expect(headSelectorProblem(audit(), '#missing')).toBeNull();
    expect(headSelectorProblem(audit(), 'p[[[')).toBeNull();
  });
});

describe('structuralSelector', () => {
  it('names an element by position from the root', () => {
    const doc = audit();
    const el = doc.querySelector('meta[name="viewport"]');
    if (el === null) throw new Error('no viewport meta');
    expect(structuralSelector(el)).toBe(':root > head:nth-child(1) > meta:nth-child(4)');
    expect(structuralSelector(doc.documentElement)).toBe(':root');
  });

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('resolves to exactly the element it was made from, for every element of any page', () => {
    fc.assert(
      fc.property(htmlWithInjections, (html) => {
        const sanitized = sanitizedOrNull(html, parser);
        fc.pre(sanitized !== null);
        if (sanitized === null) return;
        const doc = buildAuditDocument(sanitized.html, parser);
        for (const el of Array.from(doc.querySelectorAll('*'))) {
          const found = Array.from(doc.querySelectorAll(structuralSelector(el)));
          expect(found).toEqual([el]);
        }
      }),
      { numRuns: numRuns(300) },
    );
  }, 30_000);
});
