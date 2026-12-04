// @vitest-environment jsdom
// Feature: 06-landing-page, Properties 3 to 5, and the opt-in rules of Requirement 12
// Validates: Requirements 12.1, 12.2, 12.4, 12.5, 12.7
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEPTHS,
  MAX_TRAVEL_PX,
  RING_GAP_MS,
  approach,
  isParallaxKind,
  parallaxOffset,
  passOf,
  ringAllowed,
  type ParallaxKind,
} from '../../src/landing/effects/follow';
import {
  EFFECTS_KEY,
  SOUND_KEY,
  asksOnArrival,
  effectsActive,
  effectsBlock,
  readChoice,
  writeChoice,
  type Choice,
} from '../../src/landing/effects/preference';
import {
  CAMERA_FAR,
  CAMERA_NEAR,
  LEAN_HEIGHT,
  LEAN_YAW_DEG,
  cameraPose,
  shortestTurn,
} from '../../src/landing/graveyard/layout';

const choice = fc.constantFrom<Choice | null>('on', 'off', null);
const motion = fc.record({ reduced: fc.boolean(), lockedBySystem: fc.boolean() }).map((m) => ({
  // The system setting always reduces motion (useMotionPreference).
  reduced: m.reduced || m.lockedBySystem,
  lockedBySystem: m.lockedBySystem,
}));

describe('opt-in: off until chosen, and reduced motion always wins (R12.1, R12.5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('the Effects run only when chosen "on" and motion is not reduced', () => {
    fc.assert(
      fc.property(choice, motion, (c, m) => {
        const block = effectsBlock(m);
        expect(effectsActive(c, block)).toBe(c === 'on' && !m.reduced);
        if (m.lockedBySystem) expect(block).toBe('system');
        else if (m.reduced) expect(block).toBe('toggle');
        else expect(block).toBeNull();
      }),
    );
  });

  it('asks on arrival only while a question can still be answered', () => {
    fc.assert(
      fc.property(choice, choice, motion, (effects, sound, m) => {
        const block = effectsBlock(m);
        const open = asksOnArrival(effects, sound, block);
        if (effects !== null && sound !== null) expect(open).toBe(false);
        if (sound === null) expect(open).toBe(true);
        if (effects === null && !m.reduced) expect(open).toBe(true);
      }),
    );
  });

  it('nothing is stored at first: both choices read as unanswered', () => {
    expect(readChoice(EFFECTS_KEY)).toBeNull();
    expect(readChoice(SOUND_KEY)).toBeNull();
  });

  it('stores and reads each answer, and ignores anything else in storage', () => {
    writeChoice(EFFECTS_KEY, 'on');
    writeChoice(SOUND_KEY, 'off');
    expect(readChoice(EFFECTS_KEY)).toBe('on');
    expect(readChoice(SOUND_KEY)).toBe('off');
    window.localStorage.setItem(EFFECTS_KEY, 'yes please');
    expect(readChoice(EFFECTS_KEY)).toBeNull();
  });

  it('a browser that refuses storage still works: reads are null, writes do not throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(readChoice(EFFECTS_KEY)).toBeNull();
    expect(() => {
      writeChoice(SOUND_KEY, 'on');
    }).not.toThrow();
  });
});

describe('the eased follow', () => {
  it('moves toward the target without passing it, the same at any frame rate', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -2000, max: 2000, noNaN: true }),
        fc.double({ min: -2000, max: 2000, noNaN: true }),
        fc.double({ min: 0.01, max: 1, noNaN: true }),
        fc.integer({ min: 1, max: 8 }),
        (from, to, tau, split) => {
          const once = approach(from, to, 0.1, tau);
          let stepped = from;
          for (let i = 0; i < split; i += 1) stepped = approach(stepped, to, 0.1 / split, tau);
          expect(Math.abs(once - stepped)).toBeLessThan(1e-6 * (1 + Math.abs(from - to)));
          const lo = Math.min(from, to);
          const hi = Math.max(from, to);
          expect(once).toBeGreaterThanOrEqual(lo - 1e-9);
          expect(once).toBeLessThanOrEqual(hi + 1e-9);
        },
      ),
    );
  });
});

const kind = fc.constantFrom(...(Object.keys(DEPTHS) as ParallaxKind[]));

describe('parallax', () => {
  it('Property 3: No layer travels more than 32 px, and a scaled layer never shows its edge', () => {
    fc.assert(
      fc.property(
        kind,
        fc.double({ min: -3, max: 3, noNaN: true }),
        fc.record({
          x: fc.double({ min: -3, max: 3, noNaN: true }),
          y: fc.double({ min: -3, max: 3, noNaN: true }),
        }),
        fc.double({ min: -1, max: 5, noNaN: true }),
        fc.record({
          width: fc.integer({ min: 0, max: 4000 }),
          height: fc.integer({ min: 0, max: 4000 }),
        }),
        (k, pass, pointer, factor, box) => {
          const { x, y } = parallaxOffset(k, pass, pointer, factor, box);
          expect(Math.abs(x)).toBeLessThanOrEqual(MAX_TRAVEL_PX);
          expect(Math.abs(y)).toBeLessThanOrEqual(MAX_TRAVEL_PX);
          const scale = DEPTHS[k].scale;
          if (scale > 1) {
            expect(Math.abs(x)).toBeLessThanOrEqual(((scale - 1) / 2) * box.width + 1e-9);
            expect(Math.abs(y)).toBeLessThanOrEqual(((scale - 1) / 2) * box.height + 1e-9);
          }
        },
      ),
    );
  });

  it('text never moves with the scroll: the trial cards follow the pointer only', () => {
    expect(DEPTHS['hero-card'].scroll).toBe(0);
    const at = (pass: number) =>
      parallaxOffset('hero-card', pass, { x: 0, y: 0 }, 1, { width: 150, height: 200 });
    expect(at(-1)).toEqual({ x: 0, y: 0 });
    expect(at(1)).toEqual({ x: 0, y: 0 });
  });

  it('reads the kinds from data-parallax and nothing else', () => {
    for (const k of Object.keys(DEPTHS)) expect(isParallaxKind(k)).toBe(true);
    for (const k of [undefined, '', 'toString', '__proto__', 'hero']) {
      expect(isParallaxKind(k)).toBe(false);
    }
  });

  it('a pass through the viewport runs from -1 to 1', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e5, max: 1e5, noNaN: true }),
        fc.double({ min: 0, max: 1e5, noNaN: true }),
        fc.double({ min: 0, max: 1e4, noNaN: true }),
        (top, height, vh) => {
          const p = passOf(top, height, vh);
          expect(p).toBeGreaterThanOrEqual(-1);
          expect(p).toBeLessThanOrEqual(1);
        },
      ),
    );
    expect(passOf(900, 400, 900)).toBe(-1); // just below the fold
    expect(passOf(-400, 400, 900)).toBe(1); // just gone above the top
  });
});

describe('click rings', () => {
  it('Property 4: Click rings never exceed three in any second, however fast the clicks', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 400 }), { maxLength: 80 }), (gaps) => {
        let now = 0;
        let last = Number.NEGATIVE_INFINITY;
        const rings: number[] = [];
        for (const gap of gaps) {
          now += gap;
          if (ringAllowed(now, last)) {
            rings.push(now);
            last = now;
          }
        }
        for (const start of rings) {
          const inSecond = rings.filter((t) => t >= start && t < start + 1000);
          expect(inSecond.length).toBeLessThanOrEqual(3);
        }
      }),
    );
    expect(RING_GAP_MS).toBeGreaterThan(1000 / 3);
  });
});

describe('the camera lean of the 3D graveyard', () => {
  it('Property 5: The pointer lean never brings the camera nearer and turns it at most 3 degrees', () => {
    const unit = fc.double({ min: -4, max: 4, noNaN: true });
    fc.assert(
      fc.property(
        fc.double({ min: -720, max: 720, noNaN: true }),
        fc.double({ min: -1, max: 2, noNaN: true }),
        unit,
        unit,
        (yaw, drift, x, y) => {
          const plain = cameraPose(yaw, drift);
          const leaned = cameraPose(yaw, drift, { x, y });
          const flat = (p: readonly number[]): number => Math.hypot(p[0] ?? 0, p[2] ?? 0);
          // Same distance from the ring's centre, the same target.
          expect(flat(leaned.position)).toBeCloseTo(flat(plain.position), 9);
          expect(leaned.target).toEqual(plain.target);
          expect(
            Math.abs((leaned.position[1] ?? 0) - (plain.position[1] ?? 0)),
          ).toBeLessThanOrEqual(LEAN_HEIGHT + 1e-9);
          const angle = (p: readonly number[]): number =>
            (Math.atan2(p[0] ?? 0, p[2] ?? 0) * 180) / Math.PI;
          expect(
            Math.abs(shortestTurn(angle(plain.position), angle(leaned.position))),
          ).toBeLessThanOrEqual(LEAN_YAW_DEG + 1e-6);
        },
      ),
    );
    // The camera stays between its two drift ends, which keep it far from everything in the scene.
    const lowest = cameraPose(0, 1, { x: 0, y: 1 }).position[1] ?? 0;
    expect(lowest).toBeCloseTo(CAMERA_NEAR.height - LEAN_HEIGHT, 9);
    expect(cameraPose(0, 0, { x: 1, y: -1 }).position[1]).toBeCloseTo(
      CAMERA_FAR.height + LEAN_HEIGHT,
      9,
    );
  });

  it('no lean is the old camera exactly', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -720, max: 720, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (yaw, drift) => {
          expect(cameraPose(yaw, drift, { x: 0, y: 0 })).toEqual(cameraPose(yaw, drift));
        },
      ),
    );
  });
});
