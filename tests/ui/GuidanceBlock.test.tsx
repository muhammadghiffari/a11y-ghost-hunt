// @vitest-environment jsdom
// Validates: spec 03 Requirements 4.1, 4.3
import fc from 'fast-check';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ghost } from '../../src/core/types';
import { GUIDANCE } from '../../src/exorcism/guidance';
import { GUIDE_DETAILS, detailFor } from '../../src/exorcism/guidanceDetail';
import { GuidanceBlock, NO_DETAIL_TEXT } from '../../src/ui/components/GuidanceBlock';
import { guideRuleIdArb, scenarioGhost } from '../arbitraries';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function ghostFor(ruleId: string): Ghost {
  return {
    ...scenarioGhost(ruleId, ['#x']),
    help: 'Axe help text',
    helpUrl: `https://dequeuniversity.com/rules/axe/4.14/${ruleId}?application=axeAPI`,
    html: '<button id="x"></button>',
  };
}

function render(ghost: Ghost, reason?: string): void {
  act(() => root.render(<GuidanceBlock ghost={ghost} reason={reason} id="g" />));
}

const summaries = () => [...host.querySelectorAll('details > summary')].map((s) => s.textContent);

describe('GuidanceBlock with a detailed guide (R4.3)', () => {
  it('keeps the short guidance first, unchanged', () => {
    render(ghostFor('button-name'), 'Selector matches 2 elements.');
    const facts = host.querySelector('dl.facts');
    expect(facts?.textContent).toContain(GUIDANCE['button-name']?.why);
    expect(facts?.textContent).toContain(GUIDANCE['button-name']?.how);
    expect(host.querySelector('.guidance__reason')?.textContent).toContain('Selector matches 2');
    const guide = host.querySelector('.guide');
    expect(guide).not.toBeNull();
    // The facts list comes before the guide in document order.
    expect(facts?.compareDocumentPosition(guide as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows the summary, who is affected and the criteria, then four sections in order', () => {
    const detail = GUIDE_DETAILS['button-name'];
    render(ghostFor('button-name'));
    const guide = host.querySelector('.guide');
    const first = guide?.firstElementChild;
    expect(first?.textContent).toBe(detail?.summary);
    expect(guide?.textContent).toContain(detail?.affected);
    const link = [...(guide?.querySelectorAll('a') ?? [])].find((a) =>
      a.textContent?.startsWith('4.1.2 Name, Role, Value (Level A)'),
    );
    expect(link?.getAttribute('href')).toBe(
      'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html',
    );
    expect(summaries()).toEqual([
      'Steps to fix button-name',
      'Examples for button-name',
      'Verify by hand button-name',
      'Sources for button-name',
    ]);
    // Native disclosures, closed at first, with nothing but text in the summary.
    for (const d of host.querySelectorAll('details')) {
      expect(d.open).toBe(false);
      expect(d.querySelector('summary h1, summary h2, summary h3, summary h4')).toBeNull();
    }
  });

  it('numbers the steps and lists the mistakes', () => {
    render(ghostFor('image-alt'));
    const steps = host.querySelector('details ol');
    expect([...(steps?.querySelectorAll('li') ?? [])].map((li) => li.textContent)).toEqual(
      detailFor('image-alt')?.steps,
    );
    expect(host.textContent).toContain('Common mistakes');
  });

  it('shows the examples as text, never as live markup, with text labels', () => {
    render(ghostFor('link-name'));
    const codes = [...host.querySelectorAll('.guide__code code')];
    const detail = detailFor('link-name');
    expect(codes.map((c) => c.textContent)).toEqual(
      detail?.examples.flatMap((e) => [e.bad.markup, e.good.markup]),
    );
    // The example's own <a href="/cart"> is text inside <code>, not an element.
    expect(host.querySelector('.guide__code a, .guide__code img, .guide__code svg')).toBeNull();
    const labels = [...host.querySelectorAll('.guide__example-label')].map((l) => l.textContent);
    expect(labels).toEqual(['Incorrect', 'Correct', 'Incorrect', 'Correct']);
  });

  it('names the rule of each example in a shared guide', () => {
    render(ghostFor('aria-dialog-name'));
    const labels = [...host.querySelectorAll('.guide__example-label')].map((l) => l.textContent);
    expect(labels).toContain('Incorrect (aria-dialog-name)');
    expect(labels).toContain('Correct (aria-meter-name)');
  });

  it('starts Verify with the one-sentence limit of automated tools', () => {
    render(ghostFor('label'));
    const verify = host.querySelectorAll('details')[2];
    expect(verify?.querySelector('p')?.textContent).toBe(detailFor('label')?.automationLimit);
    expect(verify?.textContent).toContain('Screen reader:');
  });

  it('links every source, with its kind in words', () => {
    render(ghostFor('label'));
    const sources = host.querySelectorAll('details')[3];
    const hrefs = [...(sources?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(detailFor('label')?.sources.map((s) => s.url));
    expect(sources?.textContent).toContain('(axe-core rule)');
  });

  it('says that a best-practice rule has no WCAG criterion', () => {
    render(ghostFor('heading-order'));
    expect(host.querySelector('.guide')?.textContent).toContain(
      'axe lists this rule as a best practice, not under a WCAG 2.2 success criterion.',
    );
  });
});

describe('GuidanceBlock without a detailed guide (R4.3)', () => {
  it('shows the short guidance and says the guide is not written yet', () => {
    render(ghostFor('focus-order-semantics'));
    expect(host.querySelector('dl.facts')?.textContent).toContain(
      GUIDANCE['focus-order-semantics']?.why,
    );
    expect(host.querySelector('.guide__none')?.textContent).toBe(NO_DETAIL_TEXT);
    expect(host.querySelector('.guide')).toBeNull();
    expect(host.querySelectorAll('details')).toHaveLength(0);
  });

  it('Property 19: The fallback is shown exactly when there is no guide', () => {
    // Feature: 03-exorcism, Property 19
    // Validates: Requirements 4.3
    fc.assert(
      fc.property(guideRuleIdArb, (ruleId) => {
        const html = renderToStaticMarkup(<GuidanceBlock ghost={ghostFor(ruleId)} />);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const fallback = doc.querySelector('.guide__none')?.textContent === NO_DETAIL_TEXT;
        expect(fallback).toBe(detailFor(ruleId) === null);
        expect(doc.querySelector('.guide') === null).toBe(fallback);
        const facts = doc.querySelector('dl.facts')?.textContent ?? '';
        expect(facts).toContain('What is wrong');
        expect(facts).toContain('How to fix it');
      }),
      { examples: [['__proto__'], ['button-name'], ['video-caption']] },
    );
  });
});
