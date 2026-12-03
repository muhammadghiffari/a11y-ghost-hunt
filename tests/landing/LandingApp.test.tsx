// @vitest-environment jsdom
// Validates: Requirements 1.3, 1.4, 6.1, 8.1, 9.2 (spec 06), the extension status brief and the
// round-2 graveyard (the ten spirit buttons do everything the 3D view does).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPECIES } from '../../src/core/constants';
import { LandingApp } from '../../src/landing/components/LandingApp';
import { DEMO_ACTION, HERO_HEADLINE } from '../../src/landing/copy';
import { EXTENSION_COPY, extensionStatus, type ExtensionStatus } from '../../src/landing/extension';
import { FALLBACK_NOTES } from '../../src/landing/graveyard/gate';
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
const spiritButtons = (): HTMLButtonElement[] => [
  ...container.querySelectorAll<HTMLButtonElement>('.lp-spirits__button'),
];
const card = (): HTMLElement | null => container.querySelector('#spirit-card');

describe('LandingApp structure', () => {
  it('has one h1, the seven sections in order, a main with the skip target and a footer', () => {
    render();
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1')?.textContent).toBe(HERO_HEADLINE);
    const sections = [...container.querySelectorAll('main > section')].map(
      (s) => s.querySelector('h1, h2')?.textContent,
    );
    expect(sections).toEqual([
      HERO_HEADLINE,
      'Walk among the spirits',
      'The ghosts',
      'Three trials',
      'Haunt a page',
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

  it('every in-page link points at something on the page', () => {
    render();
    for (const a of links()) {
      const href = a.getAttribute('href') ?? '';
      if (!href.startsWith('#')) continue;
      expect(container.querySelector(href), href).not.toBeNull();
    }
  });

  it('links the demo action to the tool from the base path', () => {
    render();
    const demo = byText(DEMO_ACTION);
    expect(demo.length).toBeGreaterThanOrEqual(2); // the hero and the final call to action
    for (const a of demo) expect(a.getAttribute('href')).toBe(`${import.meta.env.BASE_URL}app/`);
  });

  it('lists every species in the cast with its glyph, criterion and way to be fixed', () => {
    render();
    const cast = [...container.querySelectorAll('.lp-cast__member')];
    expect(cast.map((m) => m.querySelector('h3')?.textContent)).toEqual([...SPECIES]);
    for (const member of cast) {
      expect(member.querySelector('svg.glyph use')).not.toBeNull();
      expect(member.querySelector('.lp-cast__wcag')?.textContent).toMatch(/^(WCAG|No WCAG)/);
    }
  });
});

describe('the graveyard: ten spirit buttons and the selected spirit card', () => {
  it('has one button per species, in SPECIES order, the first one current', () => {
    render();
    const buttons = spiritButtons();
    expect(buttons.map((b) => b.textContent)).toEqual([...SPECIES]);
    expect(buttons.filter((b) => b.getAttribute('aria-current') === 'true')).toHaveLength(1);
    expect(buttons[0]?.getAttribute('aria-current')).toBe('true');
    for (const b of buttons) expect(b.getAttribute('aria-controls')).toBe('spirit-card');
    expect(card()?.querySelector('h3')?.textContent).toBe(SPECIES[0]);
  });

  it('a button shows that spirit: name, criterion, Haunted and Banished or guidance', () => {
    render();
    const shackle = spiritButtons().find((b) => b.textContent === 'Shackle');
    act(() => {
      shackle?.click();
    });
    expect(shackle?.getAttribute('aria-current')).toBe('true');
    expect(card()?.querySelector('h3')?.textContent).toBe('Shackle');
    expect(card()?.textContent).toContain('WCAG 1.4.4 Resize Text');
    expect(card()?.querySelector('.lp-snippet--haunted')?.textContent).toContain('user-scalable');
    expect(card()?.querySelector('.lp-snippet--banished')?.textContent).toContain(
      'content="width=device-width"',
    );
    expect(
      container.querySelector('.lp-graveyard__pick .visually-hidden[role="status"]')?.textContent,
    ).toBe('Shackle: WCAG 1.4.4 Resize Text.');
    const imp = spiritButtons().find((b) => b.textContent === 'Imp');
    act(() => {
      imp?.click();
    });
    expect(card()?.querySelector('.lp-snippet--banished')).toBeNull();
    expect(card()?.querySelector('.lp-snippet--manual')?.textContent).toContain('Ledger');
  });

  it('the illustration lights the selected grave and is hidden from assistive technology', () => {
    render();
    const yard = container.querySelector('.lp-yard');
    expect(yard?.getAttribute('aria-hidden')).toBe('true');
    expect(yard?.querySelectorAll('.lp-grave')).toHaveLength(10);
    const lit = (): string[] =>
      [...(yard?.querySelectorAll('.lp-grave--selected .lp-grave__name') ?? [])].map(
        (n) => n.textContent,
      );
    expect(lit()).toEqual([SPECIES[0]]);
    act(() => {
      spiritButtons()[7]?.click();
    });
    expect(lit()).toEqual([SPECIES[7]]);
  });

  it('without the 3D view the stage shows the illustration, says why, and has no Pause', () => {
    // jsdom has no matchMedia, so the page counts as narrower than 768 px: the fallback.
    render();
    const stage = container.querySelector('.lp-graveyard__stage');
    expect(stage?.getAttribute('data-scene')).toBe('fallback');
    expect(stage?.getAttribute('data-reason')).toBe('narrow');
    expect(container.querySelector('.lp-graveyard__note')?.textContent).toBe(FALLBACK_NOTES.narrow);
    expect(container.querySelector('.lp-scene, canvas')).toBeNull();
    const labels = [...container.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels.some((l) => /^(Pause|Play|Turn left|Turn right)$/.test(l))).toBe(false);
  });

  it('"Show in the graveyard" in the cast selects that spirit and moves focus to its button', () => {
    render();
    const babel = [...container.querySelectorAll<HTMLButtonElement>('.lp-cast__show')].find((b) =>
      b.textContent.endsWith(': Babel'),
    );
    expect(babel?.textContent).toBe('Show in the graveyard: Babel');
    act(() => {
      babel?.click();
    });
    expect(card()?.querySelector('h3')?.textContent).toBe('Babel');
    act(() => {
      vi.runAllTimers();
    });
    expect(document.activeElement?.textContent).toBe('Babel');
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
    expect(container.querySelector('#install .lp-eyebrow')?.textContent).toBe(
      EXTENSION_COPY.planned.eyebrow,
    );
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

  it('lists four install steps, the three permissions and the privacy statement in both states', () => {
    for (const status of ['planned', 'alpha'] as const) {
      render(status);
      expect(container.querySelectorAll('.lp-steps--install > li')).toHaveLength(4);
      for (const name of ['activeTab', 'scripting', 'sidePanel']) expect(text()).toContain(name);
      expect(text()).toContain(EXTENSION_COPY[status].privacy);
      expect(text()).toContain('chrome://extensions');
    }
  });
});
