import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../../src/core/constants';
import {
  CAMERA_FAR,
  CAMERA_NEAR,
  KEY_STEP_DEG,
  LOOK_HEIGHT,
  SPIRIT_COUNT,
  SPIRIT_STEP_DEG,
  cameraPose,
  driftFromRect,
  facingText,
  gravePosition,
  nearestSpirit,
  normalizeYaw,
  shortestTurn,
  spiritYaw,
  yawAfterKey,
} from '../../../src/landing/graveyard/layout';

// The graveyard's geometry: the camera that the slider, the turn buttons, dragging and the
// scroll drift share, and the ten graves it looks at.

const yaw = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });
const drift = fc.double({ min: 0, max: 1, noNaN: true });
const index = fc.integer({ min: 0, max: SPIRIT_COUNT - 1 });
const EPS = 1e-6;

const angleClose = (a: number, b: number): boolean => Math.abs(shortestTurn(a, b)) < 1e-6;

describe('angles', () => {
  it('normalizeYaw lands in [0, 360), is idempotent and ignores whole turns', () => {
    fc.assert(
      fc.property(yaw, fc.integer({ min: -50, max: 50 }), (y, turns) => {
        const n = normalizeYaw(y);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThan(360);
        expect(normalizeYaw(n)).toBe(n);
        expect(angleClose(normalizeYaw(y + 360 * turns), n)).toBe(true);
      }),
    );
  });

  it('shortestTurn is the short way round and gets there', () => {
    fc.assert(
      fc.property(yaw, yaw, (from, to) => {
        const turn = shortestTurn(from, to);
        expect(turn).toBeGreaterThanOrEqual(-180);
        expect(turn).toBeLessThan(180 + EPS);
        expect(angleClose(normalizeYaw(from + turn), normalizeYaw(to))).toBe(true);
      }),
    );
  });
});

describe('cameraPose', () => {
  it('keeps the camera between its near and far poses, looking at the centre, for any input', () => {
    fc.assert(
      fc.property(yaw, fc.double({ min: -5, max: 5, noNaN: true }), (y, d) => {
        const { position, target } = cameraPose(y, d);
        const distance = Math.hypot(position[0], position[2]);
        expect(distance).toBeGreaterThanOrEqual(CAMERA_NEAR.distance - EPS);
        expect(distance).toBeLessThanOrEqual(CAMERA_FAR.distance + EPS);
        expect(position[1]).toBeGreaterThanOrEqual(CAMERA_NEAR.height - EPS);
        expect(position[1]).toBeLessThanOrEqual(CAMERA_FAR.height + EPS);
        expect(target).toEqual([0, LOOK_HEIGHT, 0]);
      }),
    );
  });

  it('at a spirit yaw, that spirit is the nearest one to the camera, at any scroll drift', () => {
    fc.assert(
      fc.property(index, drift, (i, d) => {
        const { position } = cameraPose(spiritYaw(i), d);
        const distances = SPECIES.map((_, j) => {
          const [x, , z] = gravePosition(j);
          return Math.hypot(position[0] - x, position[2] - z);
        });
        const nearest = distances.indexOf(Math.min(...distances));
        expect(nearest).toBe(i);
      }),
    );
  });
});

describe('driftFromRect', () => {
  it('stays in [0, 1] and only grows as the element moves up the viewport', () => {
    const viewport = fc.integer({ min: 200, max: 3000 });
    const height = fc.integer({ min: 0, max: 5000 });
    fc.assert(
      fc.property(
        viewport,
        height,
        fc.integer({ min: -9000, max: 9000 }),
        fc.nat(4000),
        (vh, h, top, up) => {
          const a = driftFromRect(top, h, vh);
          const b = driftFromRect(top - up, h, vh);
          expect(a).toBeGreaterThanOrEqual(0);
          expect(a).toBeLessThanOrEqual(1);
          expect(b).toBeGreaterThanOrEqual(a);
        },
      ),
    );
    expect(driftFromRect(900, 600, 900)).toBe(0);
    expect(driftFromRect(-600, 600, 900)).toBe(1);
  });
});

describe('the slider keys', () => {
  it('turn by a third of a grave with the arrows and a whole grave with Page Up and Down', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 359.999, noNaN: true }), (y) => {
        const right = yawAfterKey('ArrowRight', y) ?? NaN;
        const left = yawAfterKey('ArrowLeft', right) ?? NaN;
        expect(angleClose(right, y + KEY_STEP_DEG)).toBe(true);
        expect(angleClose(left, y)).toBe(true);
        expect(yawAfterKey('ArrowUp', y)).toBe(right);
        expect(yawAfterKey('ArrowDown', right)).toBe(left);
        expect(angleClose(yawAfterKey('PageUp', y) ?? NaN, y + SPIRIT_STEP_DEG)).toBe(true);
        expect(angleClose(yawAfterKey('PageDown', y) ?? NaN, y - SPIRIT_STEP_DEG)).toBe(true);
      }),
    );
    expect(yawAfterKey('Home', 200)).toBe(0);
    expect(yawAfterKey('End', 10)).toBe(324);
    for (const key of ['Enter', ' ', 'Tab', 'a', 'Escape']) expect(yawAfterKey(key, 40)).toBeNull();
  });
});

describe('facingText', () => {
  it('names the spirit in front, or the two the view is between', () => {
    expect(facingText(0, SPECIES)).toBe('Facing Faded');
    expect(facingText(6, SPECIES)).toBe('Facing Faded');
    expect(facingText(12, SPECIES)).toBe('Between Faded and Nameless');
    expect(facingText(348, SPECIES)).toBe('Between Wisp and Faded');
    expect(facingText(330, SPECIES)).toBe('Facing Wisp');
    expect(facingText(spiritYaw(7), SPECIES)).toBe('Facing Doppelganger');
  });

  it('always names real species, and the nearest one when it faces one', () => {
    fc.assert(
      fc.property(yaw, (y) => {
        const text = facingText(y, SPECIES);
        const names = text.replace(/^Facing |^Between /, '').split(' and ');
        for (const name of names) expect(SPECIES).toContain(name);
        if (text.startsWith('Facing')) expect(names[0]).toBe(SPECIES[nearestSpirit(y).index]);
      }),
    );
  });
});
