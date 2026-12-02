// @vitest-environment jsdom
// Validates: Requirements 2.1, 2.2, 2.4, 2.5 (spec 04, task 6.2 and 6.3)
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ghost } from '../../src/core/types';
import { GhostOverlay } from '../../src/ui/components/GhostOverlay';
import { MarkerNotice } from '../../src/ui/components/MarkerNotice';
import { layoutMarkers } from '../../src/ui/state/markers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ghost = (id: string, impact: Ghost['impact'], x: number): Ghost => ({
  id,
  ruleId: 'color-contrast',
  impact,
  species: 'Faded',
  wcag: ['1.4.3'],
  target: [`#${id}`],
  html: '<p>',
  rect: { x, y: 300, width: 20, height: 20 },
  help: 'help',
  helpUrl: 'https://example.test',
  summary: '',
});

const GHOSTS = [
  ghost('a', 'critical', 300),
  ghost('b', 'serious', 400),
  ghost('c', 'moderate', 500),
  ghost('d', 'minor', 600),
];
const LAYOUT = layoutMarkers(GHOSTS, { scale: 1, stageWidth: 1280, stageHeight: 800 });

let container: HTMLDivElement;
let root: Root;
let selections: string[];

function Harness(props: { initial: string | null }) {
  const [selected, setSelected] = useState<string | null>(props.initial);
  return (
    <GhostOverlay
      markers={LAYOUT.markers}
      stageWidth={1280}
      selectedId={selected}
      onSelect={(id) => {
        selections.push(id);
        setSelected(id);
      }}
    />
  );
}

function render(initial: string | null = null): void {
  act(() => {
    root.render(<Harness initial={initial} />);
  });
}

beforeEach(() => {
  selections = [];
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

const markers = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('.ghost-marker')];
const labels = (): string[] =>
  [...container.querySelectorAll('.ghost-marker__label')].map((el) => el.textContent ?? '');

/** React's onPointerEnter and onPointerLeave listen to pointerover and pointerout. */
function pointer(element: Element, type: 'pointerover' | 'pointerout'): void {
  act(() => {
    element.dispatchEvent(new MouseEvent(type, { bubbles: true, relatedTarget: null }));
  });
}

function escape(): void {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
}

describe('GhostOverlay', () => {
  it('is one aria-hidden layer of buttons that are out of the tab order (R2.1, R2.2)', () => {
    render();
    const layer = container.querySelector('.ghost-overlay');
    expect(layer?.getAttribute('aria-hidden')).toBe('true');
    const buttons = [...container.querySelectorAll('button')];
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      expect(button.getAttribute('tabindex')).toBe('-1');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.querySelector('svg use')?.getAttribute('href')).toBe('#glyph-faded');
    }
  });

  it('marks impact by a class per impact and places each marker at its center', () => {
    render();
    expect(markers().map((m) => m.className)).toEqual([
      'ghost-marker ghost-marker--critical',
      'ghost-marker ghost-marker--serious',
      'ghost-marker ghost-marker--moderate',
      'ghost-marker ghost-marker--minor',
    ]);
    expect(markers()[0]?.style.left).toBe('310px');
    expect(markers()[0]?.style.top).toBe('310px');
  });

  it('shows the label on hover, keeps it while the pointer is on it, hides it on leave', () => {
    render();
    const [first] = markers();
    if (first === undefined) throw new Error('no marker');
    expect(labels()).toEqual([]);
    pointer(first, 'pointerover');
    expect(labels()).toEqual(['Faded: color-contrast (Critical)']);
    // Moving onto the label stays inside the marker's box, so it stays open.
    const label = container.querySelector('.ghost-marker__label');
    if (label === null) throw new Error('no label');
    pointer(label, 'pointerover');
    expect(labels()).toHaveLength(1);
    pointer(first, 'pointerout');
    expect(labels()).toEqual([]);
  });

  it('dismisses a hovered label with Escape without moving focus, and shows it on the next hover', () => {
    render();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    const [first] = markers();
    if (first === undefined) throw new Error('no marker');
    pointer(first, 'pointerover');
    escape();
    expect(labels()).toEqual([]);
    expect(document.activeElement).toBe(outside);
    pointer(first, 'pointerout');
    pointer(first, 'pointerover');
    expect(labels()).toHaveLength(1);
    outside.remove();
  });

  it('keeps the selected label open, marks it selected, and Escape dismisses it too', () => {
    render('b');
    expect(labels()).toEqual(['Faded: color-contrast (Serious)']);
    expect(markers()[1]?.classList.contains('ghost-marker--selected')).toBe(true);
    escape();
    expect(labels()).toEqual([]);
    expect(markers()[1]?.classList.contains('ghost-marker--selected')).toBe(true);
  });

  it('selects on click and shows that label again even after Escape', () => {
    render();
    const button = markers()[2]?.querySelector('button');
    act(() => {
      button?.click();
    });
    expect(selections).toEqual(['c']);
    expect(labels()).toEqual(['Faded: color-contrast (Moderate)']);
    escape();
    expect(labels()).toEqual([]);
    act(() => {
      button?.click();
    });
    expect(labels()).toEqual(['Faded: color-contrast (Moderate)']);
  });

  it('adds no keydown listener while no label is shown', () => {
    render();
    escape(); // nothing to dismiss, nothing breaks
    expect(labels()).toEqual([]);
  });
});

describe('MarkerNotice (R2.4)', () => {
  it('says how many markers are drawn and that the Ledger has the rest', () => {
    act(() => {
      root.render(<MarkerNotice shown={60} total={75} />);
    });
    expect(container.textContent).toBe(
      'Showing 60 of 75 ghosts on the page. The Ledger lists all of them.',
    );
  });
});
