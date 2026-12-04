import { useEffect, useRef } from 'react';
import { GhostMark } from '../../ui/components/GhostMark';
import { SPIRIT_TRAIL } from '../effects/follow';
import type { EffectsHandle } from '../effects/runtime';

/**
 * The opt-in Effects' own layer (spec 06 Requirement 12): three small spirits that follow the
 * pointer, and the rings a press leaves, fixed over the page, aria-hidden and never hit by the
 * pointer. The lantern light is not here: it is painted inside the paintings, under their scrims
 * (LandingHero, GraveyardIllustration), so it never lies over text. LandingApp mounts this only
 * while the Effects run; the runtime that moves everything is a separate chunk, loaded here, and
 * a failed load leaves the page as it is.
 */
export function EffectsLayer() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let handle: EffectsHandle | null = null;
    import('../effects/runtime').then(
      ({ startEffects }) => {
        if (cancelled || layer.current === null) return;
        handle = startEffects(layer.current);
      },
      () => {
        // Decoration only: without the runtime nothing moves, and nothing else changes.
      },
    );
    return () => {
      cancelled = true;
      handle?.dispose();
    };
  }, []);

  return (
    <div ref={layer} className="lp-fx" aria-hidden="true">
      {SPIRIT_TRAIL.map((step, i) => (
        <span key={`${String(step.dx)}:${String(step.dy)}`} className="lp-fx__spirit" data-size={i}>
          <GhostMark />
        </span>
      ))}
    </div>
  );
}
