import {
  LANTERN_TAU,
  LAYER_TAU,
  SPIRIT_IDLE_MS,
  SPIRIT_TRAIL,
  DEPTHS,
  approach,
  isParallaxKind,
  parallaxOffset,
  passOf,
  ringAllowed,
  type Offset,
  type ParallaxKind,
} from './follow';

/**
 * The opt-in Effects of the landing page (spec 06 Requirement 12), loaded by import() only once
 * the visitor turns them on, and stopped by dispose() when they turn them off or motion becomes
 * reduced. Everything here is decoration: it only writes `transform` (and data attributes that
 * landing.css turns into opacity) on elements that are aria-hidden or are the page's own
 * images, so nothing on the page depends on it, and the page works the same without it.
 *
 * - With a mouse or pen (`(hover: hover) and (pointer: fine)`), the lantern light (painted inside
 *   the paintings, under their scrims) and three small spirits follow the pointer with an eased
 *   lag, the light brightens over things that can be pressed, and a press on a button, a link
 *   or a card leaves one soft ring (at most three a second). Touch input is ignored.
 * - From 768 px, the layers marked `data-parallax` shift a few pixels with the scroll, and with
 *   the pointer where there is one.
 * - Nothing moves on its own: frames are drawn only until every layer has caught up with the
 *   last pointer move or scroll, then the loop stops. The page's scroll is never captured.
 */

export interface EffectsHandle {
  dispose(): void;
}

/** What a press on leaves a ring. */
const PRESSABLE = 'a[href], button, summary, [role="slider"], .lp-trial-card';
/** What brightens the lantern. */
const POINTABLE = 'a[href], button, summary, input, select, textarea, label, [role="slider"]';

interface Layer {
  el: HTMLElement;
  kind: ParallaxKind;
  factor: number;
  /** The section whose pass through the viewport drives the layer. */
  frame: Element;
  at: Offset;
}

const query = (q: string): MediaQueryList | null =>
  typeof window.matchMedia === 'function' ? window.matchMedia(q) : null;

export function startEffects(layer: HTMLElement): EffectsHandle {
  const fine = query('(hover: hover) and (pointer: fine)');
  const wide = query('(min-width: 768px)');
  // The lantern lives inside each painting, under its scrim (landing.css, .lp-lantern).
  const lanterns = [...document.querySelectorAll<HTMLElement>('[data-lantern]')];
  const spirits = [...layer.querySelectorAll<HTMLElement>('.lp-fx__spirit')];

  const layers: Layer[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('[data-parallax]')) {
    const kind = el.dataset['parallax'];
    if (!isParallaxKind(kind)) continue;
    layers.push({
      el,
      kind,
      factor: Number(el.dataset['depth'] ?? '1'),
      frame: el.closest('section') ?? el,
      at: { x: 0, y: 0 },
    });
  }

  const pointer = { x: 0, y: 0, seen: false };
  const lamp = { x: 0, y: 0 };
  const trail = SPIRIT_TRAIL.map(() => ({ x: 0, y: 0 }));
  let lastRing = Number.NEGATIVE_INFINITY;
  let raf = 0;
  let last = 0;
  let idle = 0;

  const pointerOn = (): boolean => (fine?.matches ?? false) && pointer.seen;

  function place(el: HTMLElement, x: number, y: number, scale = 1): void {
    el.style.transform =
      scale === 1
        ? `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
        : `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${String(scale)})`;
  }

  function frame(now: number): void {
    raf = 0;
    const dt = last === 0 ? 1 / 60 : Math.min(0.1, (now - last) / 1000);
    last = now;
    let moving = false;

    if (pointerOn()) {
      const before = { x: lamp.x, y: lamp.y };
      lamp.x = approach(lamp.x, pointer.x, dt, LANTERN_TAU);
      lamp.y = approach(lamp.y, pointer.y, dt, LANTERN_TAU);
      for (const el of lanterns) {
        const host = el.parentElement?.getBoundingClientRect();
        if (host !== undefined) place(el, lamp.x - host.left, lamp.y - host.top);
      }
      moving ||= Math.abs(lamp.x - before.x) + Math.abs(lamp.y - before.y) > 0.1;
      let lead = { x: pointer.x, y: pointer.y };
      trail.forEach((spot, i) => {
        const step = SPIRIT_TRAIL[i];
        const el = spirits[i];
        if (step === undefined || el === undefined) return;
        const tx = lead.x + step.dx;
        const ty = lead.y + step.dy;
        spot.x = approach(spot.x, tx, dt, step.tau);
        spot.y = approach(spot.y, ty, dt, step.tau);
        place(el, spot.x, spot.y);
        moving ||= Math.abs(spot.x - tx) + Math.abs(spot.y - ty) > 0.2;
        lead = { x: spot.x - step.dx, y: spot.y - step.dy };
      });
    }

    const vh = window.innerHeight;
    const vw = Math.max(1, window.innerWidth);
    const scrolling = wide?.matches ?? false;
    const hand = pointerOn()
      ? { x: (pointer.x / vw) * 2 - 1, y: (pointer.y / Math.max(1, vh)) * 2 - 1 }
      : { x: 0, y: 0 };
    for (const l of layers) {
      const box = l.frame.getBoundingClientRect();
      const pass = scrolling ? passOf(box.top, box.height, vh) : 0;
      const target = scrolling
        ? parallaxOffset(l.kind, pass, hand, l.factor, {
            width: l.el.offsetWidth,
            height: l.el.offsetHeight,
          })
        : { x: 0, y: 0 };
      const x = approach(l.at.x, target.x, dt, LAYER_TAU);
      const y = approach(l.at.y, target.y, dt, LAYER_TAU);
      moving ||= Math.abs(x - target.x) + Math.abs(y - target.y) > 0.1;
      l.at = { x, y };
      place(l.el, x, y, scrolling ? DEPTHS[l.kind].scale : 1);
    }

    if (moving) raf = window.requestAnimationFrame(frame);
    else last = 0;
  }

  function kick(): void {
    if (raf === 0) raf = window.requestAnimationFrame(frame);
  }

  function showSpirits(shown: boolean): void {
    for (const el of spirits) el.dataset['shown'] = String(shown);
  }

  const onMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (!(fine?.matches ?? false)) return;
    if (!pointer.seen) {
      // Start where the pointer is, so nothing sweeps in from a corner.
      lamp.x = e.clientX;
      lamp.y = e.clientY;
      for (const [i, spot] of trail.entries()) {
        spot.x = e.clientX + (SPIRIT_TRAIL[i]?.dx ?? 0);
        spot.y = e.clientY + (SPIRIT_TRAIL[i]?.dy ?? 0);
      }
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.seen = true;
    const target = e.target instanceof Element ? e.target : null;
    const lit = String(target?.closest(POINTABLE) != null);
    for (const el of lanterns) {
      el.dataset['shown'] = 'true';
      el.dataset['lit'] = lit;
    }
    showSpirits(true);
    window.clearTimeout(idle);
    idle = window.setTimeout(() => {
      showSpirits(false);
    }, SPIRIT_IDLE_MS);
    kick();
  };

  const onLeave = (e: PointerEvent): void => {
    if (e.relatedTarget !== null) return;
    for (const el of lanterns) el.dataset['shown'] = 'false';
    showSpirits(false);
  };

  const onDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (!(fine?.matches ?? false)) return;
    const target = e.target instanceof Element ? e.target.closest(PRESSABLE) : null;
    if (target === null || !ringAllowed(e.timeStamp, lastRing)) return;
    lastRing = e.timeStamp;
    const ring = document.createElement('span');
    ring.className = 'lp-fx__ring';
    layer.append(ring);
    const at = `translate3d(${String(e.clientX)}px, ${String(e.clientY)}px, 0)`;
    if (typeof ring.animate !== 'function') {
      ring.remove();
      return;
    }
    const animation = ring.animate(
      [
        { transform: `${at} scale(0.4)`, opacity: 0.7 },
        { transform: `${at} scale(2.2)`, opacity: 0 },
      ],
      { duration: 560, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' },
    );
    animation.onfinish = () => {
      ring.remove();
    };
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick, { passive: true });
  fine?.addEventListener('change', kick);
  wide?.addEventListener('change', kick);
  kick();
  // Read by the e2e tests: the runtime has loaded and listens.
  layer.dataset['ready'] = 'true';

  return {
    dispose() {
      if (raf !== 0) window.cancelAnimationFrame(raf);
      raf = 0;
      window.clearTimeout(idle);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', kick);
      fine?.removeEventListener('change', kick);
      wide?.removeEventListener('change', kick);
      for (const l of layers) l.el.style.removeProperty('transform');
      for (const ring of layer.querySelectorAll('.lp-fx__ring')) ring.remove();
      delete layer.dataset['ready'];
    },
  };
}
