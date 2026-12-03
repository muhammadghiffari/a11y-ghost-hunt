// @vitest-environment jsdom
// Validates: Requirements 1.5, 9.1, 9.3
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_INPUT_BYTES } from '../../src/core/constants';
import { SeanceTable, type SeanceTableProps } from '../../src/ui/components/SeanceTable';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

function render(props: Partial<SeanceTableProps> = {}): { onHaunt: ReturnType<typeof vi.fn> } {
  const onHaunt = vi.fn();
  act(() => {
    root.render(
      <SeanceTable
        onHaunt={props.onHaunt ?? onHaunt}
        notices={props.notices ?? null}
        loadDemo={props.loadDemo ?? (() => null)}
        busy={props.busy}
      />,
    );
  });
  return { onHaunt };
}

function byId<T extends HTMLElement>(id: string): T {
  const element = container.querySelector<T>(`#${id}`);
  if (element === null) throw new Error(`no element #${id}`);
  return element;
}

function typeInto(textarea: HTMLTextAreaElement, value: string): void {
  // The native setter bypasses React's value tracking, so the input event is seen as a change.
  // eslint-disable-next-line @typescript-eslint/unbound-method -- it is called with .call below
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function submit(): void {
  const form = container.querySelector('form');
  act(() => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

function describedByIds(element: HTMLElement): string[] {
  return (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
}

async function chooseFile(input: HTMLInputElement, file: File): Promise<void> {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await file.text();
  });
}

function demoButton(name: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('#demos button')].find(
    (b) => b.textContent === `Haunt the ${name}`,
  );
  if (button === undefined) throw new Error(`no demo button for ${name}`);
  return button;
}

describe('Séance Table: structure (R1.5)', () => {
  it('has three demo buttons, a labelled paste box, a labelled .html/.htm file input, width radios and Haunt', () => {
    render();
    const demos = [...container.querySelectorAll('fieldset button')].map((b) => b.textContent);
    expect(demos).toEqual([
      'Haunt the Cursed Bakery',
      'Haunt the Haunted Hotel',
      'Haunt the Séance Blog',
    ]);
    expect(container.querySelector('label[for="paste-input"]')?.textContent).toBe(
      'Paste your HTML',
    );
    expect(container.querySelector('label[for="file-input"]')).not.toBeNull();
    expect(byId<HTMLInputElement>('file-input').accept).toBe('.html,.htm');
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((r) => r.value)).toEqual(['375', '768', '1280']);
    expect(radios.find((r) => r.checked)?.value).toBe('1280');
    expect(container.querySelector('button[type="submit"]')?.textContent).toBe('Haunt');
  });

  it('shows the first-run state with one primary demo button until a Haunt happened (R9.1)', () => {
    render();
    const primary = [...container.querySelectorAll('#demos .button--primary')];
    expect(primary.map((b) => b.textContent)).toEqual(['Haunt the Cursed Bakery']);
    render({ notices: ['Nothing was removed and no external resources were found.'] });
    expect(container.querySelectorAll('#demos .button--primary')).toHaveLength(0);
    // Still one button per demo: the first-run action is the Cursed Bakery card's own button.
    expect(container.querySelectorAll('#demos button')).toHaveLength(3);
  });
});

describe('Séance Table: validation (R1.5, R9.3)', () => {
  it('empty paste: message beside the box, aria-invalid, aria-describedby, focus, no Haunt', () => {
    const { onHaunt } = render();
    const textarea = byId<HTMLTextAreaElement>('paste-input');
    expect(textarea.hasAttribute('aria-invalid')).toBe(false);
    expect(describedByIds(textarea)).toEqual(['paste-help']);

    submit();

    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(describedByIds(textarea)).toContain('paste-error');
    const message = byId('paste-error');
    expect(message.textContent).toContain('Nothing to haunt');
    expect(message.textContent).toContain('Paste some HTML'); // a next step, no blame
    expect(document.activeElement).toBe(textarea);
    expect(onHaunt).not.toHaveBeenCalled();
  });

  it('clears the error and calls onHaunt with the text and width once the input is valid', () => {
    const { onHaunt } = render();
    const textarea = byId<HTMLTextAreaElement>('paste-input');
    submit();
    expect(textarea.getAttribute('aria-invalid')).toBe('true');

    typeInto(textarea, '<p>boo</p>');
    act(() => {
      container.querySelector<HTMLInputElement>('input[value="768"]')?.click();
    });
    submit();

    expect(textarea.hasAttribute('aria-invalid')).toBe(false);
    expect(container.querySelector('#paste-error')).toBeNull();
    expect(describedByIds(textarea)).toEqual(['paste-help']);
    expect(onHaunt).toHaveBeenCalledExactlyOnceWith('<p>boo</p>', 768, 'pasted.html');
  });

  it('whitespace only counts as empty', () => {
    render();
    typeInto(byId<HTMLTextAreaElement>('paste-input'), '  \n\t ');
    submit();
    expect(byId('paste-error').textContent).toContain('Nothing to haunt');
  });

  it('input over the limit: reason with sizes and a next step', () => {
    const { onHaunt } = render();
    typeInto(byId<HTMLTextAreaElement>('paste-input'), 'a'.repeat(MAX_INPUT_BYTES + 1));
    submit();
    const textarea = byId<HTMLTextAreaElement>('paste-input');
    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(byId('paste-error').textContent).toMatch(/limit is 512 KB/);
    expect(byId('paste-error').textContent).toContain('smaller page');
    expect(onHaunt).not.toHaveBeenCalled();
  });

  it('input exactly at the limit is accepted', () => {
    const { onHaunt } = render();
    typeInto(byId<HTMLTextAreaElement>('paste-input'), 'a'.repeat(MAX_INPUT_BYTES));
    submit();
    expect(onHaunt).toHaveBeenCalledTimes(1);
  });

  it('wrong file type: message beside the file input, aria-invalid, aria-describedby, focus', async () => {
    const { onHaunt } = render();
    const input = byId<HTMLInputElement>('file-input');
    await chooseFile(input, new File(['<p>x</p>'], 'notes.txt', { type: 'text/plain' }));

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(describedByIds(input)).toContain('file-error');
    expect(byId('file-error').textContent).toBe('Upload an .html or .htm file.');
    expect(document.activeElement).toBe(input);
    expect(byId<HTMLTextAreaElement>('paste-input').hasAttribute('aria-invalid')).toBe(false);
    expect(onHaunt).not.toHaveBeenCalled();
  });

  it('a good .html file fills the paste box and clears the file error', async () => {
    render();
    const input = byId<HTMLInputElement>('file-input');
    await chooseFile(input, new File(['<p>x</p>'], 'notes.txt'));
    expect(input.getAttribute('aria-invalid')).toBe('true');

    await chooseFile(input, new File(['<h1>page</h1>'], 'Page.HTML', { type: 'text/html' }));

    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(container.querySelector('#file-error')).toBeNull();
    expect(byId<HTMLTextAreaElement>('paste-input').value).toBe('<h1>page</h1>');
  });
});

describe('Séance Table: demos', () => {
  it('audits a bundled demo with the chosen width', () => {
    const loadDemo = vi.fn(() => '<h1>bakery</h1>');
    const { onHaunt } = render({ loadDemo });
    act(() => {
      container.querySelector<HTMLInputElement>('input[value="375"]')?.click();
    });
    act(() => {
      demoButton('Cursed Bakery').click();
    });
    expect(loadDemo).toHaveBeenCalledWith('cursed-bakery');
    expect(onHaunt).toHaveBeenCalledExactlyOnceWith('<h1>bakery</h1>', 375, 'cursed-bakery.html');
  });

  it('the first-run button audits the Cursed Bakery', () => {
    const { onHaunt } = render({ loadDemo: () => '<h1>bakery</h1>' });
    const start = container.querySelector<HTMLButtonElement>('#demos .button--primary');
    act(() => {
      start?.click();
    });
    expect(onHaunt).toHaveBeenCalledExactlyOnceWith('<h1>bakery</h1>', 1280, 'cursed-bakery.html');
  });

  it('a demo missing from the build is reported beside the demo buttons', () => {
    const { onHaunt } = render({ loadDemo: () => null });
    act(() => {
      demoButton('Haunted Hotel').click();
    });
    const group = container.querySelector('fieldset#demos');
    expect(group?.getAttribute('aria-describedby')).toBe('demo-error');
    expect(byId('demo-error').textContent).toContain('Haunted Hotel');
    expect(byId('demo-error').textContent).toContain('Paste some HTML');
    expect(onHaunt).not.toHaveBeenCalled();
  });
});

describe('Séance Table: loading state (design pass)', () => {
  const busyButtons = (): string[] =>
    [...container.querySelectorAll('button.button--busy')].map((b) => b.textContent ?? '');

  it('only the demo button that started the running Haunt shows the busy ring', () => {
    const { onHaunt } = render({ loadDemo: () => '<h1>hotel</h1>' });
    act(() => {
      demoButton('Haunted Hotel').click();
    });
    expect(onHaunt).toHaveBeenCalledOnce();
    expect(busyButtons()).toEqual([]); // not busy until the audit runs

    render({ loadDemo: () => '<h1>hotel</h1>', busy: true });
    // The name stays the same while busy; the ring is decorative.
    expect(busyButtons()).toEqual(['Haunt the Haunted Hotel']);
    const ring = container.querySelector('button.button--busy .busy-mark');
    expect(ring?.getAttribute('aria-hidden')).toBe('true');

    render({ loadDemo: () => '<h1>hotel</h1>', busy: false });
    expect(busyButtons()).toEqual([]);
  });

  it('the Haunt button shows it while pasted HTML is audited, and keeps its name', () => {
    render();
    typeInto(byId<HTMLTextAreaElement>('paste-input'), '<p>boo</p>');
    submit();
    render({ busy: true });
    expect(busyButtons()).toEqual(['Haunt']);
    expect(container.querySelector('button[type="submit"]')?.textContent).toBe('Haunt');
  });
});

describe('Séance Table: notices (R9.6)', () => {
  it('lists the notices after a Haunt in a named aside', () => {
    render({
      notices: ["2 external resources can't load here; results reflect the page without them."],
    });
    const aside = container.querySelector('aside');
    expect(aside?.getAttribute('aria-labelledby')).toBe('notices-heading');
    expect(aside?.textContent).toContain('2 external resources');
  });
});
