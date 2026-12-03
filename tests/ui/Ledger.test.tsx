// @vitest-environment jsdom
// Validates: Requirements 2.7, 3.1 to 3.7, 4.1 to 4.3, 5.4 (spec 04, task 7)
import { act, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hauntingLevel, levelSentence } from '../../src/core/level';
import { buildReport } from '../../src/core/report';
import type { Ghost, Shadow } from '../../src/core/types';
import { GhostRow } from '../../src/ui/components/GhostRow';
import { HauntMeter } from '../../src/ui/components/HauntMeter';
import { Ledger } from '../../src/ui/components/Ledger';
import { LedgerFilters } from '../../src/ui/components/LedgerFilters';
import { NO_FILTERS, applyFilters, type Filters } from '../../src/ui/state/filters';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function ghost(
  id: string,
  impact: Ghost['impact'],
  species: Ghost['species'],
  ruleId: string,
  rect: Ghost['rect'] = { x: 10, y: 10, width: 40, height: 20 },
): Ghost {
  return {
    id,
    ruleId,
    impact,
    species,
    wcag: ruleId === 'region' ? [] : ['1.1.1'],
    target: [`#${id}`, 'img.hero'],
    html: `<img id="${id}" src="x.png">`,
    rect,
    help: `Help for ${ruleId}`,
    helpUrl: 'https://example.test',
    summary: '',
  };
}

const GHOSTS: Ghost[] = [
  ghost('a', 'critical', 'Nameless', 'image-alt'),
  ghost('b', 'serious', 'Faded', 'color-contrast'),
  ghost('c', 'serious', 'Nameless', 'link-name', null),
  ghost('d', 'moderate', 'Lost', 'region'),
];
const SHADOWS: Shadow[] = [
  {
    id: 's',
    ruleId: 'color-contrast',
    species: 'Faded',
    wcag: ['1.4.3'],
    target: ['#s'],
    html: '<p id="s">',
    rect: null,
    help: 'Contrast',
    helpUrl: 'https://example.test',
    message: 'Background is an image',
  },
];
const report = (ghosts: Ghost[]) =>
  buildReport({ name: 't.html', width: 1280, axeVersion: '4.14.1', ghosts, shadows: SHADOWS });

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
});

function render(element: ReactElement): void {
  act(() => {
    root.render(element);
  });
}

const click = (el: Element | null | undefined): void => {
  if (el === null || el === undefined) throw new Error('nothing to click');
  act(() => {
    (el as HTMLElement).click();
  });
};

const byText = (selector: string, text: string): HTMLElement => {
  const found = [...container.querySelectorAll<HTMLElement>(selector)].find((el) =>
    el.textContent?.startsWith(text),
  );
  if (found === undefined) throw new Error(`no ${selector} starting with "${text}"`);
  return found;
};

describe('GhostRow (R3.1, R2.7)', () => {
  it('shows species and rule as the h3, impact as text, help, WCAG, target and the snippet', () => {
    const shown: string[] = [];
    render(
      <ol>
        <GhostRow
          ghost={GHOSTS[0] as Ghost}
          headingId="ghost-0-heading"
          selected={false}
          onShowOnPage={() => shown.push('a')}
        />
      </ol>,
    );
    const row = container.querySelector('li');
    const heading = row?.querySelector('h3');
    expect(heading?.textContent).toBe('Nameless: image-alt');
    expect(heading?.id).toBe('ghost-0-heading');
    expect(heading?.getAttribute('tabindex')).toBe('-1');
    expect(row?.textContent).toContain('ImpactCritical');
    expect(row?.textContent).toContain('ProblemHelp for image-alt');
    expect(row?.textContent).toContain('WCAG1.1.1');
    expect(row?.textContent).toContain('Element#a >> img.hero');
    expect(row?.querySelector('code.snippet')?.textContent).toBe('<img id="a" src="x.png">');
    expect(row?.hasAttribute('aria-current')).toBe(false);
    expect(row?.className).toBe('ghost-row ghost-row--critical');
    // The stone is decorative and holds the species glyph.
    const stone = row?.querySelector('.tombstone');
    expect(stone?.getAttribute('aria-hidden')).toBe('true');
    expect(stone?.querySelector('use')?.getAttribute('href')).toBe('#glyph-nameless');

    const button = byText('button', 'Show on page');
    expect(button.getAttribute('aria-describedby')).toBe('ghost-0-heading');
    click(button);
    expect(shown).toEqual(['a']);
  });

  it('says "No position on the page" instead of the button when the ghost has no rect', () => {
    render(
      <ol>
        <GhostRow ghost={GHOSTS[2] as Ghost} headingId="h" selected onShowOnPage={() => {}} />
      </ol>,
    );
    expect(container.querySelector('.ghost-row__unplaced')?.textContent).toBe(
      'No position on the page',
    );
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('li')?.getAttribute('aria-current')).toBe('true');
    expect(container.querySelector('.ghost-row__selected')?.textContent).toBe('Selected');
  });

  it('also says it for a rect without area (an element in <head>) and for <html> (R2.7)', () => {
    const head = ghost('m', 'moderate', 'Shackle', 'meta-viewport', {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    const onHtml: Ghost = {
      ...ghost('r', 'serious', 'Babel', 'html-has-lang', { x: 0, y: 0, width: 1280, height: 911 }),
      target: ['html'],
    };
    for (const g of [head, onHtml]) {
      render(
        <ol>
          <GhostRow ghost={g} headingId="h" selected={false} onShowOnPage={() => {}} />
        </ol>,
      );
      expect(container.querySelector('.ghost-row__unplaced')?.textContent, g.ruleId).toBe(
        'No position on the page',
      );
      expect(container.querySelector('button'), g.ruleId).toBeNull();
    }
  });
});

describe('LedgerFilters (R3.2)', () => {
  function Harness() {
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    return (
      <LedgerFilters
        ghosts={GHOSTS}
        filters={filters}
        shown={applyFilters(GHOSTS, filters).length}
        onChange={setFilters}
      />
    );
  }

  const pressed = (): string[] =>
    [...container.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent ?? '');

  it('offers All, Critical, Serious, Moderate and Minor with counts, exactly one pressed', () => {
    render(<Harness />);
    const buttons = [...container.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual([
      'All4',
      'Critical1',
      'Serious2',
      'Moderate1',
      'Minor0',
    ]);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-labelledby')).toBe(
      'impact-filter-label',
    );
  });

  it('pressing a filter moves aria-pressed and the check, not only a color', () => {
    render(<Harness />);
    expect(container.querySelectorAll('.filter-button__check')).toHaveLength(1);
    click(byText('button', 'Serious'));
    expect(pressed()).toEqual(['Serious2']);
    const serious = byText('button', 'Serious');
    expect(serious.querySelector('.filter-button__check')).not.toBeNull();
    expect(container.querySelectorAll('.filter-button__check')).toHaveLength(1);
    expect(container.querySelector('.ledger-filters__result')?.textContent).toBe(
      'Showing 2 of 4 ghosts',
    );
  });

  it('lists the species found, with counts under the impact filter, and combines with AND', () => {
    render(<Harness />);
    const select = container.querySelector('select');
    if (select === null) throw new Error('no select');
    expect(container.querySelector('label[for="species-filter"]')?.textContent).toBe('Species');
    // SPECIES order, only the species this audit found.
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'All species (4)',
      'Faded (1)',
      'Nameless (2)',
      'Lost (1)',
    ]);
    click(byText('button', 'Serious'));
    act(() => {
      select.value = 'Nameless';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.querySelector('.ledger-filters__result')?.textContent).toBe(
      'Showing 1 of 4 ghosts',
    );
    expect(byText('button', 'Critical').textContent).toBe('Critical1');
  });
});

describe('HauntMeter (R4)', () => {
  it('is a meter with name, range, value and value text, and the same sentence as text', () => {
    render(<HauntMeter level={62} change={null} />);
    const meter = container.querySelector('[role="meter"]');
    expect(meter?.getAttribute('aria-label')).toBe('Haunting Level');
    expect(meter?.getAttribute('aria-valuemin')).toBe('0');
    expect(meter?.getAttribute('aria-valuemax')).toBe('100');
    expect(meter?.getAttribute('aria-valuenow')).toBe('62');
    expect(meter?.getAttribute('aria-valuetext')).toBe('62 out of 100, Haunted');
    expect(container.querySelector('.haunt-meter__text')?.textContent).toBe(levelSentence(62));
    expect(container.querySelector('.haunt-meter__number')?.textContent).toBe('62');
    const fill = container.querySelector<HTMLElement>('.haunt-meter__fill');
    expect(fill?.style.getPropertyValue('--meter-level')).toBe('0.62');
    expect(fill?.style.getPropertyValue('--meter-from')).toBe('0');
    expect(container.querySelector('.haunt-meter__change')).toBeNull();
  });

  it('shows the change after an Exorcism as text, and fills from the level before', () => {
    render(<HauntMeter level={31} change={{ before: 62, after: 31 }} />);
    expect(container.querySelector('.haunt-meter__change')?.textContent).toBe(
      'After the last change: 62 to 31',
    );
    const fill = container.querySelector<HTMLElement>('.haunt-meter__fill');
    expect(fill?.style.getPropertyValue('--meter-from')).toBe('0.62');
    expect(fill?.style.getPropertyValue('--meter-level')).toBe('0.31');
  });
});

describe('Ledger (R3)', () => {
  let filtered: Filters[];
  let shownOnPage: string[];

  function Harness(props: { ghosts: Ghost[]; selectedId?: string | null }) {
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    return (
      <Ledger
        ghosts={props.ghosts}
        shown={applyFilters(props.ghosts, filters)}
        shadows={SHADOWS}
        report={report(props.ghosts)}
        filters={filters}
        onFiltersChange={(next) => {
          filtered.push(next);
          setFilters(next);
        }}
        selectedId={props.selectedId ?? null}
        onShowOnPage={(id) => shownOnPage.push(id)}
        levelChange={null}
      />
    );
  }

  beforeEach(() => {
    filtered = [];
    shownOnPage = [];
  });

  const rows = (): HTMLElement[] => [
    ...container.querySelectorAll<HTMLElement>('ol[aria-label="Ghosts"] > li'),
  ];

  it('lists every ghost in order, with the count of the report and the level of the report', () => {
    render(<Harness ghosts={GHOSTS} />);
    expect(rows().map((r) => r.querySelector('h3')?.textContent)).toEqual([
      'Nameless: image-alt',
      'Faded: color-contrast',
      'Nameless: link-name',
      'Lost: region',
    ]);
    expect(container.textContent).toContain('4 ghosts: 1 critical, 2 serious, 1 moderate.');
    expect(report(GHOSTS).counts.total).toBe(rows().length);
    expect(container.querySelector('[role="meter"]')?.getAttribute('aria-valuenow')).toBe(
      String(hauntingLevel(GHOSTS)),
    );
    expect(container.querySelector('#ledger-heading')?.textContent).toBe('Ledger');
    expect(container.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      'ledger-heading',
    );
    // Headings are numbered by the position in the full list, so filtering keeps them stable.
    expect(rows().map((r) => r.querySelector('h3')?.id)).toEqual([
      'ghost-0-heading',
      'ghost-1-heading',
      'ghost-2-heading',
      'ghost-3-heading',
    ]);
  });

  it('marks at most one row aria-current', () => {
    const twins = [...GHOSTS, { ...(GHOSTS[1] as Ghost) }]; // the same id twice
    render(<Harness ghosts={twins} selectedId="b" />);
    const current = rows().filter((r) => r.getAttribute('aria-current') === 'true');
    expect(current).toHaveLength(1);
    expect(current[0]?.querySelector('h3')?.id).toBe('ghost-1-heading');
  });

  it('filters rows, drops the reveal class after the first filter, and keeps heading ids', () => {
    render(<Harness ghosts={GHOSTS} />);
    expect(container.querySelector('ol')?.classList.contains('ledger__list--reveal')).toBe(true);
    click(byText('button', 'Serious'));
    expect(filtered).toEqual([{ impact: 'serious', species: 'all' }]);
    expect(rows().map((r) => r.querySelector('h3')?.id)).toEqual([
      'ghost-1-heading',
      'ghost-2-heading',
    ]);
    expect(container.querySelector('ol')?.classList.contains('ledger__list--reveal')).toBe(false);
    click(byText('button', 'Show on page'));
    expect(shownOnPage).toEqual(['b']);
  });

  it('says when no ghost matches, and "Show all ghosts" resets the filters and keeps focus', () => {
    render(<Harness ghosts={GHOSTS} />);
    click(byText('button', 'Minor'));
    expect(rows()).toHaveLength(0);
    expect(container.querySelector('.ledger__no-match')?.textContent).toContain(
      'No ghosts match these filters.',
    );
    click(byText('button', 'Show all ghosts'));
    expect(rows()).toHaveLength(4);
    expect(document.activeElement?.textContent).toBe('All4');
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
  });

  it('with no ghosts, says so without claiming the page is accessible, and shows no filters', () => {
    render(<Harness ghosts={[]} />);
    expect(container.querySelector('.empty-state')?.textContent).toBe(
      "No automated violations found. Automated tools can't find every issue, so check by hand too.",
    );
    expect(container.textContent).not.toMatch(/is accessible|complies|passes WCAG/i);
    expect(container.querySelector('.ledger-filters')).toBeNull();
    expect(container.querySelector('[role="meter"]')?.getAttribute('aria-valuetext')).toBe(
      '0 out of 100, Calm',
    );
  });

  it('keeps the Shadows apart in a details element with their count (R3.5)', () => {
    render(<Harness ghosts={GHOSTS} />);
    const details = container.querySelector('details.shadow-list');
    expect(details?.querySelector('summary')?.textContent).toBe('Shadows (needs a human look): 1');
    expect(details?.querySelector('h3')?.textContent).toBe('Faded: color-contrast');
    expect(details?.textContent).toContain('Why it needs a lookBackground is an image');
  });
});
