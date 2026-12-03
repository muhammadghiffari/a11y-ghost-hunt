// @vitest-environment jsdom
// Validates: Requirements 9.2, 9.3 (spec 04): the Haunted Page's empty, summoning and error states.
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HauntedPage } from '../../src/ui/components/HauntedPage';
import type { AuditError, AuditStatus, UseAudit } from '../../src/ui/state/useAudit';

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

/** An audit in the given state, without a frame (srcDoc null), so jsdom renders no iframe. */
function audit(status: AuditStatus, error: AuditError | null = null): UseAudit {
  return {
    status,
    payload: null,
    error,
    sanitizeReport: null,
    srcDoc: null,
    runId: status === 'idle' ? 0 : 1,
    frameHeight: 600,
    statusMessage: status === 'auditing' ? 'Auditing...' : '',
    errorMessage: error?.message ?? null,
    frameRef: createRef<HTMLIFrameElement>(),
    run: vi.fn(),
    rerun: vi.fn(),
  };
}

function render(state: UseAudit): void {
  act(() => {
    root.render(
      <HauntedPage
        audit={state}
        width={1280}
        scale={1}
        stageWidth={1280}
        stageHeight={600}
        onStageWidth={() => {}}
        layout={null}
        total={0}
        selectedId={null}
        onSelectMarker={() => {}}
        stageRef={createRef<HTMLDivElement>()}
      />,
    );
  });
}

const section = (): HTMLElement => {
  const found = container.querySelector<HTMLElement>('#haunted-page');
  if (found === null) throw new Error('no Haunted Page');
  return found;
};

describe('Haunted Page states', () => {
  it('first run: an unlit window that says what to do', () => {
    render(audit('idle'));
    expect(section().classList.contains('haunted-page--idle')).toBe(true);
    expect(container.querySelector('.empty-state')?.textContent).toBe(
      'Nothing haunted yet. Choose a demo or paste a page above.',
    );
    expect(container.querySelector('button')).toBeNull();
  });

  it('while an audit runs: the summoning state with "Auditing..." on the status line', () => {
    render(audit('auditing'));
    expect(section().classList.contains('haunted-page--summoning')).toBe(true);
    expect(container.querySelector('#audit-status')?.textContent).toBe('Auditing...');
    expect(container.querySelector('.empty-state')).toBeNull();
  });

  for (const [code, message, next] of [
    ['TIMEOUT', 'The audit timed out after 10 s.', 'Try again, or haunt one section of the page.'],
    ['RUNNER_ERROR', 'The audit failed inside the page.', 'Try again, or haunt a smaller part'],
  ] as const) {
    it(`${code}: says what happened and what to do, and the retry has focus and audits again`, () => {
      const state = audit('error', { code, message });
      render(state);
      expect(section().classList.contains('haunted-page--error')).toBe(true);
      expect(container.querySelector('#audit-error')?.textContent).toBe(message);
      const retry = [...container.querySelectorAll('button')].find(
        (b) => b.textContent === 'Try the audit again',
      );
      if (retry === undefined) throw new Error('no retry button');
      expect(retry.closest('.haunted-page__retry')?.textContent).toContain(next);
      expect(document.activeElement).toBe(retry);
      act(() => {
        retry.click();
      });
      expect(state.rerun).toHaveBeenCalledOnce();
    });
  }

  it('a page the Sanitizer refused is reported beside the paste box only: no message, no retry', () => {
    render(
      audit('error', { code: 'NO_FIXED_POINT', message: 'This page cannot be audited safely.' }),
    );
    expect(container.querySelector('#audit-error')?.textContent).toBe('');
    expect(container.querySelector('button')).toBeNull();
  });
});
