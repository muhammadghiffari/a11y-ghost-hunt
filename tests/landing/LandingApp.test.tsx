// @vitest-environment jsdom
// Validates: Requirements 1.3, 1.4, 6.1, 8.1, 9.2 (spec 06) and the extension status brief.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingApp } from '../../src/landing/components/LandingApp';
import { DEMO_ACTION, HERO_HEADLINE } from '../../src/landing/copy';
import { EXTENSION_COPY, extensionStatus, type ExtensionStatus } from '../../src/landing/extension';
import { RELEASES_URL } from '../../src/landing/links';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.useRealTimers();
});

function render(status?: ExtensionStatus): void {
  act(() => {
    root.render(status === undefined ? <LandingApp /> : <LandingApp status={status} />);
  });
}

const text = (): string => container.textContent;
const links = (): HTMLAnchorElement[] => [...container.querySelectorAll('a')];
const byText = (label: string): HTMLAnchorElement[] =>
  links().filter((a) => a.textContent.trim() === label);

describe('LandingApp structure', () => {
  it('has one h1, the six sections in order, a main with the skip target and a footer', () => {
    render();
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1')?.textContent).toBe(HERO_HEADLINE);
    const sections = [...container.querySelectorAll('main > section')].map(
      (s) => s.querySelector('h1, h2')?.textContent,
    );
    expect(sections).toEqual([
      HERO_HEADLINE,
      'Haunt any page',
      'The ghosts',
      'Three trials',
      'Install the extension',
      'Open source',
    ]);
    for (const section of container.querySelectorAll('main > section')) {
      const labelledBy = section.getAttribute('aria-labelledby') ?? '';
      expect(container.querySelector(`#${labelledBy}`), labelledBy).not.toBeNull();
    }
    expect(container.querySelector('main#main')).not.toBeNull();
    expect(container.querySelector('a.skip-link')?.getAttribute('href')).toBe('#main');
    expect(container.querySelector('footer')).not.toBeNull();
  });

  it('has no positive tabindex and no link without an href', () => {
    render();
    for (const el of container.querySelectorAll('[tabindex]')) {
      expect(Number(el.getAttribute('tabindex'))).toBeLessThanOrEqual(0);
    }
    for (const a of links()) expect(a.getAttribute('href'), a.textContent).toBeTruthy();
  });

  it('links the demo action to the tool from the base path', () => {
    render();
    const demo = byText(DEMO_ACTION);
    expect(demo.length).toBeGreaterThanOrEqual(2); // the hero and the final call to action
    for (const a of demo) expect(a.getAttribute('href')).toBe(`${import.meta.env.BASE_URL}app/`);
  });

  it('shows every species with its glyph and both snippets or guidance', () => {
    render();
    const species = [...container.querySelectorAll('.lp-species')];
    expect(species).toHaveLength(10);
    for (const card of species) {
      expect(card.querySelector('svg.glyph use')).not.toBeNull();
      expect(card.textContent).toContain('Haunted');
    }
  });
});

describe('one constant decides the extension copy', () => {
  it('defaults to the constant', () => {
    render();
    expect(text()).toContain(EXTENSION_COPY[extensionStatus].status);
  });

  it("while 'planned': the download is the Releases page, labelled as coming, and the demo leads", () => {
    render('planned');
    const download = byText(EXTENSION_COPY.planned.download.label);
    expect(download).toHaveLength(1);
    expect(download[0]?.getAttribute('href')).toBe(RELEASES_URL);
    expect(text()).not.toMatch(/Download the alpha/);
    const heroActions = [...container.querySelectorAll('.lp-hero .lp-actions a')];
    expect(heroActions.map((a) => a.textContent)).toEqual([
      DEMO_ACTION,
      EXTENSION_COPY.planned.heroAction,
    ]);
    expect(heroActions[0]?.className).toContain('button--primary');
  });

  it("at 'alpha': the download is the latest release and the extension leads", () => {
    render('alpha');
    const download = byText('Download the alpha');
    expect(download).toHaveLength(1);
    expect(download[0]?.getAttribute('href')).toBe(`${RELEASES_URL}/latest`);
    const heroActions = [...container.querySelectorAll('.lp-hero .lp-actions a')];
    expect(heroActions.map((a) => a.textContent)).toEqual(['Get the extension', DEMO_ACTION]);
    expect(text()).not.toMatch(/alpha release coming/i);
  });

  it('lists the three permissions and the privacy statement in both states', () => {
    for (const status of ['planned', 'alpha'] as const) {
      render(status);
      for (const name of ['activeTab', 'scripting', 'sidePanel']) expect(text()).toContain(name);
      expect(text()).toContain(EXTENSION_COPY[status].privacy);
      expect(text()).toContain('chrome://extensions');
    }
  });
});

describe('the hero ghost arrives once', () => {
  it('drops the intro class after INTRO_MS and never puts it back', () => {
    render();
    const spirit = (): string => container.querySelector('.lp-hero__spirit')?.className ?? '';
    expect(spirit()).toContain('lp-hero__spirit--intro');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(spirit()).toBe('lp-hero__spirit');
    render();
    expect(spirit()).toBe('lp-hero__spirit');
  });
});
