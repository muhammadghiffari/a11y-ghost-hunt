// @vitest-environment jsdom
// Spec 07 task 6.2: the side panel's "Privacy and permissions" section.
// Validates: Requirements 4.2, 6.3, 6.4 (spec 07)
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PrivacySection } from '../../../../src/extension/panel/components/PrivacySection';
import {
  PERMISSIONS_INTRO,
  PRIVACY_STATEMENT,
  privacyLines,
} from '../../../../src/extension/privacyText';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<PrivacySection />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('PrivacySection', () => {
  it('is a section named by its h2, outside the disclosure', () => {
    const section = container.querySelector('section');
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe('Privacy and permissions');
    expect(section?.getAttribute('aria-labelledby')).toBe(heading?.id);
    expect(heading?.closest('details')).toBeNull();
    expect(container.querySelector('summary h2, summary [role="heading"]')).toBeNull();
  });

  it('keeps the statement in a closed <details> whose <summary> comes first', () => {
    const details = container.querySelector('details');
    expect(details?.open).toBe(false);
    expect(details?.firstElementChild?.tagName).toBe('SUMMARY');
    expect(details?.firstElementChild?.textContent).toBe('Read the statement');
  });

  it('renders every line of PRIVACY_STATEMENT, in order, as list items', () => {
    expect(container.querySelector('details > p')?.textContent).toBe(PERMISSIONS_INTRO);
    const items = [...container.querySelectorAll('li')].map((li) => li.textContent);
    expect(items).toEqual(privacyLines());
    const names = [...container.querySelectorAll('li > code')].map((c) => c.textContent);
    expect(names).toEqual(PRIVACY_STATEMENT.permissions.map((p) => p.name));
  });

  it('holds nothing focusable but its summary, and no link or form control', () => {
    expect(
      container.querySelectorAll('a, button, input, select, textarea, [tabindex]'),
    ).toHaveLength(0);
  });
});
