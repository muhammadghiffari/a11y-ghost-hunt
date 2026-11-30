import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

const STORAGE_KEY = 'ghost-hunt-motion';
const QUERY = '(prefers-reduced-motion: reduce)';
type Choice = 'reduced' | 'full';

function readStored(): Choice | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'reduced' || value === 'full' ? value : null;
  } catch {
    return null; // storage unavailable: keep in-memory defaults (spec 04 R6.3)
  }
}

function writeStored(choice: Choice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // ignore: the choice still applies for this visit
  }
}

function systemQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null;
}

export interface MotionPreference {
  /** True when ambient motion and transitions are off. */
  reduced: boolean;
  /** True when the operating system asks for reduced motion; the toggle cannot override it. */
  lockedBySystem: boolean;
  toggle: () => void;
}

/**
 * Motion is reduced when the OS asks for it or the in-app toggle is on (spec 04 R6.2). The
 * result is written to `html[data-motion]`, which motion.css keys on.
 */
export function useMotionPreference(): MotionPreference {
  const [system, setSystem] = useState(() => systemQuery()?.matches ?? false);
  const [stored, setStored] = useState<Choice | null>(readStored);

  useEffect(() => {
    const query = systemQuery();
    if (query === null) return;
    const onChange = (event: MediaQueryListEvent): void => {
      setSystem(event.matches);
    };
    query.addEventListener('change', onChange);
    return () => {
      query.removeEventListener('change', onChange);
    };
  }, []);

  const reduced = system || stored === 'reduced';

  useLayoutEffect(() => {
    document.documentElement.dataset['motion'] = reduced ? 'reduced' : 'full';
  }, [reduced]);

  const toggle = useCallback(() => {
    if (system) return;
    const next: Choice = stored === 'reduced' ? 'full' : 'reduced';
    setStored(next);
    writeStored(next);
  }, [system, stored]);

  return { reduced, lockedBySystem: system, toggle };
}
