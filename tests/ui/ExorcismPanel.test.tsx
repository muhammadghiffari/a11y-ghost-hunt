// @vitest-environment jsdom
// Validates: spec 03 Requirements 3.1 to 3.4, 4.1, 5.1 to 5.8, 7.1 to 7.3, 7.5
import { act, useCallback, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contrastRatio, parseColor } from '../../src/core/color';
import { hauntingLevel } from '../../src/core/level';
import type { Ghost } from '../../src/core/types';
import { ExorcismPanel } from '../../src/ui/components/ExorcismPanel';
import { HistoryControls } from '../../src/ui/components/HistoryControls';
import type { AuditStatus } from '../../src/ui/state/useAudit';
import { useExorcism } from '../../src/ui/state/useExorcism';
import { scenarioGhost } from '../arbitraries';
import { sanitizedOrThrow } from '../sanitizeHelpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PAGE = sanitizedOrThrow(
  [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, user-scalable=no"><title>Bakery</title></head>',
    '<body><p class="tagline" style="margin: 0">Bread that rises at midnight</p>',
    '<a id="skip" href="#menu" tabindex="3">Menu</a>',
    '<img id="loaf" src="data:,">',
    '<ul id="hours"><li>Thursday</li><div>Fog days</div></ul>',
    '<p>Read about <a id="story" href="#s">our story</a>.</p>',
    '</body></html>',
  ].join(''),
  new DOMParser(),
).html;

const CONTRAST = scenarioGhost('color-contrast', ['.tagline'], {
  fgColor: '#c4b2a0',
  bgColor: '#fbf6ee',
  contrastRatio: 1.94,
  expectedContrastRatio: 4.5,
});
const VIEWPORT = scenarioGhost('meta-viewport', ['meta[name="viewport"]']);
const TABINDEX = scenarioGhost('tabindex', ['#skip']);
const IMAGE = { ...scenarioGhost('image-alt', ['#loaf']), impact: 'critical' as const };
const LIST = scenarioGhost('list', ['#hours']);
const LINK = scenarioGhost('link-in-text-block', ['#story']);
const ALL: Ghost[] = [IMAGE, CONTRAST, LINK, LIST, VIEWPORT, TABINDEX];

interface Control {
  /** Sources the hook asked to audit, in order. */
  runs: string[];
  /** Ends the running audit with these ghosts. */
  finish: (ghosts: Ghost[]) => void;
}
let control: Control;

/** The panel on the real hook, with a fake audit the test finishes by hand. */
function Harness(props: { original: string }) {
  const [audit, setAudit] = useState<{
    ghosts: Ghost[] | null;
    status: AuditStatus;
    runId: number;
  }>({ ghosts: null, status: 'auditing', runId: 1 });
  const [runs] = useState<string[]>([]);
  const run = useCallback(
    (source: string) => {
      runs.push(source);
      setAudit((a) => ({ ghosts: null, status: 'auditing', runId: a.runId + 1 }));
    },
    [runs],
  );
  const exorcism = useExorcism({ ...audit, width: 1280, run });
  const { start } = exorcism;
  useEffect(() => {
    start(props.original);
  }, [start, props.original]);
  control = {
    runs,
    finish: (ghosts) => {
      setAudit((a) => ({ ...a, ghosts, status: 'done' }));
    },
  };
  return <ExorcismPanel exorcism={exorcism} targetName="cursed-bakery.html" />;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
});

function mount(ghosts: Ghost[] = ALL): void {
  act(() => {
    root.render(<Harness original={PAGE} />);
  });
  act(() => {
    control.finish(ghosts);
  });
}

function button(name: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent?.trim() === name,
  );
  if (found === undefined) throw new Error(`no button "${name}"`);
  return found;
}

function click(el: HTMLElement): void {
  act(() => {
    el.click();
  });
}

function card(title: string): HTMLLIElement {
  const heading = [...container.querySelectorAll('h4')].find((h) => h.textContent === title);
  const item = heading?.closest('li');
  if (!(item instanceof HTMLLIElement)) throw new Error(`no card "${title}"`);
  return item;
}

function liveText(): string {
  return container.querySelector('[role="status"]')?.textContent ?? '';
}

function typeInto(input: HTMLInputElement, value: string): void {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- it is called with .call below
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function submit(form: HTMLFormElement): void {
  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

function lastRun(): Document {
  return new DOMParser().parseFromString(control.runs.at(-1) ?? '', 'text/html');
}

describe('ExorcismPanel: the plan (R1, R4.1, R5.1)', () => {
  it('groups the plan into auto, assisted and manual, each with its count', () => {
    mount();
    const headings = [...container.querySelectorAll('h3')].map((h) => h.textContent);
    expect(headings).toEqual([
      'Auto fixes (3)',
      'Assisted fixes (1)',
      'Manual guidance (2)',
      'Changes',
    ]);
    expect(container.querySelector('#exorcism h2')?.textContent).toBe('Exorcism');
  });

  it('previews the contrast fix with both colors, their values and both ratios (R7.5)', () => {
    mount();
    const preview = card('Raise the text contrast').querySelector('.fix-preview');
    const text = preview?.textContent ?? '';
    expect(text).toContain('Attribute style');
    expect(text).toContain('Before margin: 0');
    // Ratios are measured with the WCAG formula on axe's colors, rounded down like axe.
    expect(text).toContain('#c4b2a0, 1.90:1 on');
    expect(text).toContain('#fbf6ee');
    expect(text).toContain('4.50:1 or more');
    expect(preview?.querySelectorAll('.swatch')).toHaveLength(4);
    const after = /color: (#[0-9a-f]{6}) !important/.exec(text)?.[1] ?? '';
    const written = parseColor(after);
    const bg = parseColor('#fbf6ee');
    expect(written.ok && bg.ok && contrastRatio(written.value, bg.value)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(text).toContain(`Text color after${after}`);
  });

  it('shows manual guidance with the why, how, axe link, HTML and any downgrade reason', () => {
    mount();
    const link = card('Fix by hand');
    expect(link.textContent).toContain('What is wrong');
    expect(link.textContent).toContain('How to fix it');
    const rows = [...container.querySelectorAll('.plan-item')].filter((li) =>
      li.textContent?.includes('link-in-text-block'),
    );
    expect(rows[0]?.textContent).toContain('This fix is not built yet');
    expect(
      rows[0]?.querySelector('a[href="https://example.test/link-in-text-block"]'),
    ).not.toBeNull();
    expect(rows[0]?.querySelector('code.snippet')?.textContent).toBe('<x>');
  });

  it('never links a rule page that is not https', () => {
    mount([{ ...LIST, helpUrl: 'javascript:alert(1)' }]);
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(card('Fix by hand').textContent).toContain('help for list');
  });
});

describe('ExorcismPanel: Exorcise all auto fixes, history and summary (R5)', () => {
  it('applies every auto fix in one click, re-audits, and announces fixed, remaining and new', () => {
    mount();
    click(button('Exorcise all auto fixes'));

    expect(control.runs).toHaveLength(1);
    const fixed = lastRun();
    expect(fixed.querySelector('.tagline')?.getAttribute('style')).toMatch(
      /^margin: 0; color: #[0-9a-f]{6} !important$/,
    );
    expect(fixed.querySelector('meta[name="viewport"]')?.getAttribute('content')).toBe(
      'width=device-width',
    );
    expect(fixed.querySelector('#skip')?.hasAttribute('tabindex')).toBe(false);
    // The image has no answer yet, so it is untouched; nothing invents alt text.
    expect(fixed.querySelector('#loaf')?.hasAttribute('alt')).toBe(false);
    // While the page is audited again, every apply and history control is off (R5.6).
    expect(button('Exorcise all auto fixes').getAttribute('aria-disabled')).toBe('true');
    expect(button('Undo last').getAttribute('aria-disabled')).toBe('true');
    expect(container.textContent).toContain('Exorcised: 3 changes made.');

    const after = [IMAGE, LINK, LIST];
    act(() => {
      control.finish(after);
    });
    expect(liveText()).toBe(
      `3 fixed, 3 remaining, 0 new. Haunting level ${String(hauntingLevel(ALL))} to ${String(hauntingLevel(after))}.`,
    );
    expect(container.querySelector('h3')?.textContent).toBe('Auto fixes (0)');
    expect(button('Exorcise all auto fixes').getAttribute('aria-disabled')).toBe('true');
    // The Change list and the diff show exactly what was written.
    const changes = container.querySelector('ol[aria-label="Changes in the last exorcism"]');
    expect(changes?.querySelectorAll('li')).toHaveLength(3);
    expect(changes?.textContent).toContain('Faded: color-contrast on .tagline');
    const diff = container.querySelector('ol[aria-label="HTML diff, original to fixed"]');
    expect(diff?.querySelectorAll('.diff__row--add')).toHaveLength(3);
    expect(diff?.querySelectorAll('.diff__row--remove')).toHaveLength(3);
    expect(diff?.querySelector('.diff__row--add')?.textContent).toMatch(/^\+Added: </);
  });

  it('restores the original in one click, byte for byte, and Redo brings the fix back', () => {
    mount();
    click(button('Exorcise all auto fixes'));
    const fixedSource = control.runs.at(-1);
    act(() => {
      control.finish([IMAGE, LINK, LIST]);
    });

    click(button('Undo last'));
    expect(control.runs.at(-1)).toBe(PAGE);
    act(() => {
      control.finish(ALL);
    });
    expect(liveText()).toContain('Undid the last exorcism.');
    expect(button('Undo last').getAttribute('aria-disabled')).toBe('true');
    expect(button('Redo').hasAttribute('aria-disabled')).toBe(false);

    click(button('Redo'));
    expect(control.runs.at(-1)).toBe(fixedSource);
    act(() => {
      control.finish([IMAGE, LINK, LIST]);
    });
    click(button('Undo last'));
    expect(control.runs.at(-1)).toBe(PAGE);
  });

  it('Reset to original behaves like repeated undo, so Redo can step forward again', () => {
    mount();
    click(button('Exorcise all auto fixes'));
    act(() => {
      control.finish([IMAGE, LINK, LIST]);
    });
    click(button('Reset to original'));
    expect(control.runs.at(-1)).toBe(PAGE);
    act(() => {
      control.finish(ALL);
    });
    expect(liveText()).toContain('Back to the original page.');
    expect(button('Redo').hasAttribute('aria-disabled')).toBe(false);
  });

  it('labels a fix that did not clear its ghost "Applied, still haunted" and links its guidance', () => {
    mount();
    click(button('Exorcise', card('Raise the text contrast')));
    act(() => {
      control.finish(ALL);
    });
    expect(liveText()).toContain('0 fixed, 6 remaining, 0 new.');
    expect(liveText()).toContain('1 fix was applied but the audit still reports its ghost');
    const item = card('Raise the text contrast');
    const label = item.querySelector('.plan-item__haunted');
    expect(label?.textContent).toContain('Applied, still haunted.');
    const href = label?.querySelector('a')?.getAttribute('href') ?? '';
    expect(item.querySelector(href)?.textContent).toContain('How to fix it');
  });

  it('says explicitly when new ghosts appear, and lists them', () => {
    mount();
    click(button('Exorcise all auto fixes'));
    const surprise = scenarioGhost('target-size', ['#skip']);
    act(() => {
      control.finish([IMAGE, LINK, LIST, surprise]);
    });
    expect(liveText()).toContain('3 fixed, 3 remaining, 1 new.');
    expect(liveText()).toContain('1 new ghost appeared after this exorcism, listed below.');
    expect(container.querySelector('ul[aria-label="New ghosts"]')?.textContent).toBe(
      'Imp: target-size on #skip',
    );
  });

  it('moves focus to the summary after a single fix, whose card goes away', () => {
    mount();
    const exorcise = button('Exorcise', card('Fix the tab order'));
    exorcise.focus();
    click(exorcise);
    expect(document.activeElement).toBe(container.querySelector('.exorcism-summary'));
  });

  it('says "Nothing to change" and adds no history entry when the fix is already there', () => {
    mount([
      scenarioGhost('color-contrast', ['.tagline'], {
        fgColor: '#767676',
        bgColor: '#ffffff',
        contrastRatio: 4.4,
        expectedContrastRatio: 4.5,
      }),
    ]);
    click(button('Exorcise all auto fixes'));
    expect(control.runs).toHaveLength(0);
    expect(liveText()).toBe('Nothing to change: these fixes are already in the page.');
    expect(button('Undo last').getAttribute('aria-disabled')).toBe('true');
  });

  it('downloads the fixed HTML as <name>-exorcised.html, built from a Blob', async () => {
    const created: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      created.push(blob);
      return 'blob:fixed';
    });
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    mount();
    expect(container.textContent).toContain('No changes yet.');
    click(button('Exorcise all auto fixes'));
    act(() => {
      control.finish([IMAGE, LINK, LIST]);
    });
    click(button('Download fixed HTML'));
    expect(names).toEqual(['cursed-bakery-exorcised.html']);
    expect(created[0]?.type).toBe('text/html');
    expect(await created[0]?.text()).toBe(control.runs.at(-1));
  });
});

describe('AssistedForm: alt text (R3.1 to R3.4, R7.5)', () => {
  function altForm(): { form: HTMLFormElement; input: HTMLInputElement } {
    const form = card('Describe the image').querySelector('form');
    const input = form?.querySelector<HTMLInputElement>('input[type="text"]');
    if (form === null || form === undefined || input === null || input === undefined) {
      throw new Error('no alt form');
    }
    return { form, input };
  }

  it('has a labelled field with help, and no text filled in for the user', () => {
    mount();
    const { input } = altForm();
    expect(input.labels?.[0]?.textContent).toBe('Alternative text');
    expect(input.value).toBe('');
    const help = document.getElementById(input.getAttribute('aria-describedby') ?? '');
    expect(help?.textContent).toContain('Nothing is filled in for you. Up to 200 characters.');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('rejects blank text with an inline error linked to the field, and applies nothing', () => {
    mount();
    const { form, input } = altForm();
    typeInto(input, '   ');
    submit(form);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ');
    expect(ids).toHaveLength(2);
    const error = document.getElementById(ids[1] ?? '');
    expect(error?.textContent).toBe(
      "Alternative text can't be empty. Pick 'Decorative image' if it carries no meaning.",
    );
    expect(document.activeElement).toBe(input);
    expect(control.runs).toEqual([]);
    expect(form.querySelector('.fix-preview')).toBeNull();
  });

  it('rejects text over 200 characters with a specific message', () => {
    mount();
    const { form, input } = altForm();
    typeInto(input, 'x'.repeat(201));
    submit(form);
    expect(form.textContent).toContain('Use at most 200 characters; this has 201.');
    expect(control.runs).toEqual([]);
  });

  it('previews exactly the alt the user typed, then writes it on Exorcise', () => {
    mount();
    const { form, input } = altForm();
    typeInto(input, '  A dark sourdough loaf with a cracked crust ');
    const preview = form.querySelector('.fix-preview')?.textContent ?? '';
    expect(preview).toContain('Attribute alt');
    expect(preview).toContain('Before (not set)');
    expect(preview).toContain('After A dark sourdough loaf with a cracked crust');
    expect(control.runs).toEqual([]); // the preview applies nothing
    expect(button('Exorcise all ready fixes').hasAttribute('aria-disabled')).toBe(false);

    submit(form);
    expect(lastRun().querySelector('#loaf')?.getAttribute('alt')).toBe(
      'A dark sourdough loaf with a cracked crust',
    );
    // Only this fix ran: the auto fixes were not part of it.
    expect(lastRun().querySelector('#skip')?.getAttribute('tabindex')).toBe('3');
  });

  it('writes alt="" only through "Decorative image"', () => {
    mount();
    const { form, input } = altForm();
    const decorative = form.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(decorative?.labels?.[0]?.textContent).toContain('Decorative image');
    click(decorative as HTMLInputElement);
    expect(input.disabled).toBe(true);
    expect(form.querySelector('.fix-preview')?.textContent).toContain('After (empty)');
    submit(form);
    expect(lastRun().querySelector('#loaf')?.getAttribute('alt')).toBe('');
  });

  it('includes a valid answer in "Exorcise all ready fixes" with the auto fixes', () => {
    mount();
    typeInto(altForm().input, 'A loaf');
    click(button('Exorcise all ready fixes'));
    const fixed = lastRun();
    expect(fixed.querySelector('#loaf')?.getAttribute('alt')).toBe('A loaf');
    expect(fixed.querySelector('#skip')?.hasAttribute('tabindex')).toBe(false);
  });
});

describe('HistoryControls (R5.7, R5.8)', () => {
  it('says only the last 49 changes can be undone once the history is full', () => {
    act(() => {
      root.render(
        <HistoryControls
          canUndo
          canRedo={false}
          full
          busy={false}
          onUndo={() => undefined}
          onRedo={() => undefined}
          onReset={() => undefined}
        />,
      );
    });
    expect(container.textContent).toContain('Only the last 49 changes can be undone.');
    expect(button('Redo').getAttribute('aria-disabled')).toBe('true');
    expect(button('Undo last').hasAttribute('aria-disabled')).toBe(false);
  });
});
