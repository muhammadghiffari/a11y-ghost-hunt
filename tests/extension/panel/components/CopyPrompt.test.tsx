// @vitest-environment jsdom
// Spec 07 task 14: "Copy fix prompt" in the side panel: each row's button, the button above the
// list, the "Copied" announcement, and the failure text with the prompt shown for copying by
// hand. The clipboard is a fake here; the browser's own clipboard is measured in
// tests/e2e/extension/copyPrompt.spec.ts.
// Validates: Requirements 16.1, 16.2, 16.3, 16.5 (spec 07)
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ghost } from '../../../../src/core/types';
import { FIX_PROMPT_MAX_GHOSTS } from '../../../../src/extension/constants';
import { fixPromptText, severeGhosts } from '../../../../src/extension/fixPrompt';
import { CopyPromptButton } from '../../../../src/extension/panel/components/CopyPromptButton';
import { SeverePromptControls } from '../../../../src/extension/panel/components/SeverePromptControls';
import {
  COPIED_TEXT,
  COPY_BY_HAND_LABEL,
  COPY_FAILED_TEXT,
  COPY_ROW_LABEL,
  COPY_SEVERE_LABEL,
  PROMPT_NOTE,
  REPORT_NOTE,
} from '../../../../src/extension/panel/state/panelText';
import { useCopyPrompt } from '../../../../src/extension/panel/state/useCopyPrompt';
import { scenarioGhost } from '../../../arbitraries';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADDRESS = 'https://example.com/shop/cart';

function g(id: string, impact: Ghost['impact']): Ghost {
  return { ...scenarioGhost('image-alt', [`#${id}`]), impact, html: `<img id="${id}">` };
}

let container: HTMLDivElement;
let root: Root;
let announced: string[];
let written: string[];
let refuse: boolean;

function Harness(props: { ghosts: Ghost[]; resultId?: number }) {
  const copier = useCopyPrompt({
    announce: (text) => announced.push(text),
    writeText: (text) => {
      written.push(text);
      return refuse
        ? Promise.reject(new DOMException('denied', 'NotAllowedError'))
        : Promise.resolve();
    },
  });
  const resultId = props.resultId ?? 1;
  return (
    <div>
      <SeverePromptControls
        ghosts={props.ghosts}
        address={ADDRESS}
        resultId={resultId}
        copier={copier}
      />
      <ol>
        {props.ghosts.map((ghost, i) => (
          <li key={ghost.id}>
            <h3 id={`h-${String(i)}`}>{ghost.id}</h3>
            <CopyPromptButton
              ghost={ghost}
              address={ADDRESS}
              headingId={`h-${String(i)}`}
              resultId={resultId}
              copier={copier}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function render(ghosts: Ghost[], resultId = 1): void {
  act(() => {
    root.render(<Harness ghosts={ghosts} resultId={resultId} />);
  });
}

async function click(button: HTMLButtonElement | null | undefined): Promise<void> {
  if (button === null || button === undefined) throw new Error('no button');
  await act(async () => {
    button.click();
    await Promise.resolve();
  });
}

const buttons = (label: string): HTMLButtonElement[] =>
  [...container.querySelectorAll('button')].filter((b) => b.textContent === label);

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  announced = [];
  written = [];
  refuse = false;
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('Copy fix prompt (07-R16)', () => {
  const ghosts = [g('a', 'serious'), g('b', 'minor'), g('c', 'critical')];

  it('says what the prompt can hold, in the words of the report note', () => {
    render(ghosts);
    expect(container.querySelector('.panel-copy__note')?.textContent).toBe(PROMPT_NOTE);
    expect(PROMPT_NOTE).toBe(REPORT_NOTE.replace('report', 'prompt'));
  });

  it('copies one row’s prompt from its click, announces "Copied" and says what was copied', async () => {
    render(ghosts);
    const row = buttons(COPY_ROW_LABEL);
    expect(row).toHaveLength(3);
    expect(row[1]?.getAttribute('aria-describedby')).toBe('h-1');
    await click(row[1]);
    expect(written).toEqual([fixPromptText(ADDRESS, [ghosts[1] as Ghost])]);
    expect(announced).toEqual([COPIED_TEXT]);
    const done = container.querySelectorAll('.panel-copy__done');
    expect([...done].map((p) => p.textContent)).toEqual(['Copied the prompt for image-alt on #b.']);
    // Under the button that copied, not under the others.
    expect(row[1]?.parentElement?.querySelector('.panel-copy__done')).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('copies the serious and critical ghosts, critical first, and says the cap before the click', async () => {
    render(ghosts);
    const [severe] = buttons(COPY_SEVERE_LABEL);
    const caption = container.querySelector(
      `#${CSS.escape(severe?.getAttribute('aria-describedby') ?? '')}`,
    );
    expect(caption?.textContent).toBe(
      '2 serious and critical ghosts. One prompt holds at most 10.',
    );
    await click(severe);
    expect(written).toEqual([
      fixPromptText(ADDRESS, [ghosts[2] as Ghost, ghosts[0] as Ghost], { outOf: 2 }),
    ]);
    expect(announced).toEqual([COPIED_TEXT]);
    expect(container.querySelector('.panel-copy__done')?.textContent).toBe(
      'Copied the prompt for 2 serious and critical ghosts.',
    );
  });

  it('past the cap, says the prompt holds the first 10 and copies 10 of them', async () => {
    const many = Array.from({ length: 13 }, (_, i) => g(`m${String(i)}`, 'critical'));
    render(many);
    expect(container.querySelector('.panel-copy__caption')?.textContent).toBe(
      '13 serious and critical ghosts. The prompt holds the first 10; one prompt holds at most 10.',
    );
    await click(buttons(COPY_SEVERE_LABEL)[0]);
    const { chosen } = severeGhosts(many);
    expect(chosen).toHaveLength(FIX_PROMPT_MAX_GHOSTS);
    expect(written).toEqual([fixPromptText(ADDRESS, chosen, { outOf: 13 })]);
    expect(written[0]).toContain('It lists the first 10 of 13');
  });

  it('offers no "serious and critical" button when there are none, but keeps the note', () => {
    render([g('x', 'minor'), g('y', 'moderate')]);
    expect(buttons(COPY_SEVERE_LABEL)).toHaveLength(0);
    expect(container.querySelector('.panel-copy__note')).not.toBeNull();
    expect(buttons(COPY_ROW_LABEL)).toHaveLength(2);
  });

  it('when the clipboard refuses, says so in an alert and shows the prompt to copy by hand', async () => {
    refuse = true;
    render(ghosts);
    await click(buttons(COPY_ROW_LABEL)[0]);
    expect(announced).toEqual([]); // never "Copied" for a refusal
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(COPY_FAILED_TEXT);
    const box = container.querySelector('textarea');
    expect(box?.readOnly).toBe(true);
    expect(box?.value).toBe(fixPromptText(ADDRESS, [ghosts[0] as Ghost]));
    const label = container.querySelector(`label[for="${CSS.escape(box?.id ?? '')}"]`);
    expect(label?.textContent).toBe(COPY_BY_HAND_LABEL);
    // A copy that works afterwards replaces the failure.
    refuse = false;
    await click(buttons(COPY_ROW_LABEL)[0]);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(announced).toEqual([COPIED_TEXT]);
  });

  it('a missing clipboard is a refusal too', async () => {
    function Bare() {
      const copier = useCopyPrompt({ announce: (t) => announced.push(t) });
      return (
        <CopyPromptButton
          ghost={ghosts[0] as Ghost}
          address={ADDRESS}
          headingId="h"
          resultId={1}
          copier={copier}
        />
      );
    }
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    try {
      act(() => {
        root.render(<Bare />);
      });
      await click(buttons(COPY_ROW_LABEL)[0]);
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(COPY_FAILED_TEXT);
    } finally {
      if (clipboard === undefined) Reflect.deleteProperty(navigator, 'clipboard');
      else Object.defineProperty(navigator, 'clipboard', clipboard);
    }
  });

  it('a new audit shows no feedback of the last one', async () => {
    render(ghosts, 1);
    await click(buttons(COPY_ROW_LABEL)[0]);
    expect(container.querySelector('.panel-copy__done')).not.toBeNull();
    render(ghosts, 2);
    expect(container.querySelector('.panel-copy__done')).toBeNull();
  });
});
