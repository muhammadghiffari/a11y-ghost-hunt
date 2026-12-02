// @vitest-environment jsdom
// Validates: Requirements 1.5, 9.3, 9.6 (spec 04); NO_FIXED_POINT (spec 01 R1)
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/ui/components/App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REFUSAL = 'This page cannot be audited safely.';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<App />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

function pasteBox(): HTMLTextAreaElement {
  const textarea = container.querySelector<HTMLTextAreaElement>('#paste-input');
  if (textarea === null) throw new Error('no #paste-input');
  return textarea;
}

function typeIntoPasteBox(value: string): void {
  // The native setter bypasses React's value tracking, so the input event is seen as a change.
  // eslint-disable-next-line @typescript-eslint/unbound-method -- it is called with .call below
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(pasteBox(), value);
    pasteBox().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function haunt(): void {
  act(() => {
    container
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

describe('App: first run (R9.1)', () => {
  it('explains the app in two sentences beside the one h1 until the first Haunt', () => {
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    const why = container.querySelector('.first-run__why')?.textContent ?? '';
    expect(why.match(/[.!?](\s|$)/g)).toHaveLength(2);
    expect(container.querySelector('.first-run')?.textContent).toContain(
      'Nothing leaves your browser.',
    );

    typeIntoPasteBox('<p>hi</p>');
    haunt();

    expect(container.querySelector('.first-run')).toBeNull();
    expect(container.querySelectorAll('h1')).toHaveLength(1);
  });
});

describe('App: status region (spec 04 task 5.3, spec 01 R2.7)', () => {
  it('announces the audit status in the one status region; the visible line is not live', () => {
    const region = container.querySelector('#status-region');
    expect(region?.getAttribute('role')).toBe('status');
    expect(region?.textContent).toBe('');

    typeIntoPasteBox('<p>hi</p>');
    haunt();

    expect(region?.textContent).toBe('Auditing...');
    const line = container.querySelector('#audit-status');
    expect(line?.textContent).toBe('Auditing...');
    expect(line?.hasAttribute('role')).toBe(false);
    expect(line?.hasAttribute('aria-live')).toBe(false);
    // Spec 03's Exorcism summary keeps its own region; nothing else in the app is live.
    const live = [...container.querySelectorAll('[role="status"], [aria-live]')].map((el) =>
      el.id === '' ? el.className : el.id,
    );
    expect(live.sort()).toEqual(['exorcism-summary__live', 'status-region']);
  });
});

describe('App: Haunt', () => {
  it('refuses <plaintext>hi: the message shows beside the paste box and no notices appear', () => {
    typeIntoPasteBox('<plaintext>hi');
    haunt();

    const message = container.querySelector('#paste-error');
    expect(message?.textContent).toBe(REFUSAL);
    expect(pasteBox().getAttribute('aria-invalid')).toBe('true');
    expect(pasteBox().getAttribute('aria-describedby')).toContain('paste-error');
    expect(document.activeElement).toBe(pasteBox());
    expect(container.querySelector('aside')).toBeNull();
    expect(container.textContent).not.toContain('Notices');
  });

  it('a refusal clears the notices of the page before it, and the next good page clears the refusal', () => {
    typeIntoPasteBox('<script>1</script><p>hi</p>');
    haunt();
    expect(container.querySelector('aside')?.textContent).toContain('1 script');

    typeIntoPasteBox('<plaintext>hi');
    haunt();
    expect(container.querySelector('#paste-error')?.textContent).toBe(REFUSAL);
    expect(container.querySelector('aside')).toBeNull();

    typeIntoPasteBox('<p>hi</p>');
    haunt();
    expect(container.querySelector('#paste-error')).toBeNull();
    expect(container.querySelector('aside')?.textContent).toContain('Nothing was removed');
  });
});
