// @vitest-environment jsdom
// Validates: Requirements 6.1 (spec 04): the one-time intro, and a Haunt ending it (known issue 4).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hero } from '../../src/ui/components/Hero';
import { INTRO_MS } from '../../src/ui/state/intro';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.useRealTimers();
});

const heroClass = (): string => container.querySelector('.hero')?.className ?? '';

function render(hauntStarted: boolean): void {
  act(() => {
    root.render(<Hero firstRun hauntStarted={hauntStarted} />);
  });
}

describe('Hero intro', () => {
  it('runs once and ends after INTRO_MS', () => {
    render(false);
    expect(heroClass()).toBe('hero hero--intro');
    act(() => {
      vi.advanceTimersByTime(INTRO_MS - 1);
    });
    expect(heroClass()).toBe('hero hero--intro');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(heroClass()).toBe('hero');
  });

  it('a Haunt ends it in the same render, before its timer', () => {
    render(false);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    render(true);
    expect(heroClass()).toBe('hero');
    act(() => {
      vi.advanceTimersByTime(INTRO_MS);
    });
    expect(heroClass()).toBe('hero');
  });

  it('a page opened after a Haunt never shows the intro', () => {
    render(true);
    expect(heroClass()).toBe('hero');
  });
});
