import { useEffect, useRef, useState, type RefObject } from 'react';

export type RevealState = 'waiting' | 'shown';

/**
 * The landing page's one in-view reveal (design-system.md, Motion): the element rises 8 px and
 * fades in over --dur-reveal the first time it is seen, and never again. The hidden starting
 * state exists only in CSS under prefers-reduced-motion: no-preference and without the in-app
 * Reduce motion choice (landing.css), so with reduced motion, or without JavaScript, or without
 * IntersectionObserver, the element simply shows its final state.
 */
export function useReveal<T extends Element>(): { ref: RefObject<T>; state: RevealState } {
  const ref = useRef<T>(null);
  const [state, setState] = useState<RevealState>('waiting');
  useEffect(() => {
    const el = ref.current;
    if (el === null || typeof IntersectionObserver === 'undefined') {
      setState('shown');
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState('shown');
          observer.disconnect();
        }
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);
  return { ref, state };
}
