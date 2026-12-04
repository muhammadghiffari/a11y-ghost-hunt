// @vitest-environment jsdom
// Spec 07 task 6.2: the side panel's "What Ghost Hunt can't do" section.
// Validates: Requirements 4.2, 9.1 (spec 07)
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIMITS } from '../../../../src/extension/limitsText';
import { LimitsSection } from '../../../../src/extension/panel/components/LimitsSection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<LimitsSection />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('LimitsSection', () => {
  it('is a section named by its h2, outside the disclosure', () => {
    const section = container.querySelector('section');
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe("What Ghost Hunt can't do");
    expect(section?.getAttribute('aria-labelledby')).toBe(heading?.id);
    expect(heading?.closest('details')).toBeNull();
  });

  it('keeps the limits in a closed <details> whose <summary> comes first', () => {
    const details = container.querySelector('details');
    expect(details?.open).toBe(false);
    expect(details?.firstElementChild?.tagName).toBe('SUMMARY');
    expect(details?.firstElementChild?.textContent).toBe('Read the limits');
  });

  it('renders every line of LIMITS, in order, as list items', () => {
    const items = [...container.querySelectorAll('li')].map((li) => li.textContent);
    expect(items).toEqual([...LIMITS]);
  });

  it('gives each section its own heading id, so both can sit in one footer', () => {
    const other = document.createElement('div');
    document.body.append(other);
    const second = createRoot(other);
    act(() => {
      second.render(<LimitsSection />);
    });
    const ids = [...document.querySelectorAll('h2')].map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    act(() => {
      second.unmount();
    });
    other.remove();
  });
});
