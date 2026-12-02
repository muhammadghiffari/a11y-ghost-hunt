// @vitest-environment jsdom
// Validates: Requirements 3.3, 9.2 (spec 04, task 5.3)
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StatusRegion } from '../../src/ui/components/StatusRegion';
import { useAnnouncer, type Announcer } from '../../src/ui/state/useAnnouncer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let announcer: Announcer;

function Harness() {
  const value = useAnnouncer();
  useEffect(() => {
    announcer = value;
  });
  return <StatusRegion announcement={value.announcement} />;
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<Harness />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

const region = (): HTMLElement => {
  const el = container.querySelector<HTMLElement>('[role="status"]');
  if (el === null) throw new Error('no status region');
  return el;
};

describe('StatusRegion and useAnnouncer', () => {
  it('exists, empty and visually hidden, before the first message', () => {
    expect(region().textContent).toBe('');
    expect(region().className).toBe('visually-hidden');
    expect(region().hidden).toBe(false);
  });

  it('shows the latest message only', () => {
    act(() => {
      announcer.announce('Auditing...');
    });
    act(() => {
      announcer.announce('Showing 3 of 9 ghosts');
    });
    expect(region().textContent).toBe('Showing 3 of 9 ghosts');
    expect(region().children).toHaveLength(1);
  });

  it('puts the same text twice into a new node, so it is announced again', () => {
    act(() => {
      announcer.announce('Showing 3 of 9 ghosts');
    });
    const first = region().firstElementChild;
    act(() => {
      announcer.announce('Showing 3 of 9 ghosts');
    });
    const second = region().firstElementChild;
    expect(second?.textContent).toBe('Showing 3 of 9 ghosts');
    expect(second).not.toBe(first);
    expect(first?.isConnected).toBe(false);
  });
});
