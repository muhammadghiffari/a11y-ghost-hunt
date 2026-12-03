import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CLOUD_GAP,
  CLOUD_SWELL,
  MAX_LIGHT_RATE,
  SWELL_MIN_MS,
  approach,
  cloudLight,
  lanternLevel,
  spiritGlow,
  stormSchedule,
  swell,
} from '../../../src/landing/graveyard/light';
import { numRuns } from '../../numRuns';

// Round 2 of PR #16, required difference 1: no flash, no sudden jump in brightness. Every light
// level of the scene is 0 to 1 and never moves faster than a full swing per 800 ms, so a swell
// from dark to full takes at least 800 ms and nothing can flash three times a second.

const time = fc.double({ min: 0, max: 3600, noNaN: true });
const step = fc.double({ min: 1e-4, max: 0.05, noNaN: true });
const SCHEDULE = stormSchedule(1031, 3600);
/** Allows for floating point only. */
const SLACK = 1e-9;

function slowEnough(level: (t: number) => number): void {
  fc.assert(
    fc.property(time, step, (t, dt) => {
      const a = level(t);
      const b = level(t + dt);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      expect(Math.abs(b - a)).toBeLessThanOrEqual(MAX_LIGHT_RATE * dt + SLACK);
    }),
    { numRuns: numRuns(1000) },
  );
}

describe('slow light', () => {
  it('a full swing takes at least SWELL_MIN_MS', () => {
    expect(SWELL_MIN_MS).toBeGreaterThanOrEqual(800);
    expect(MAX_LIGHT_RATE).toBeCloseTo(1000 / SWELL_MIN_MS, 12);
  });

  it('the moonlight swells never change faster than a full swing per 800 ms', () => {
    slowEnough((t) => cloudLight(t, SCHEDULE));
  });

  it('the lantern breathes no faster than that', () => {
    slowEnough(lanternLevel);
  });

  it('each spirit glows no faster than that, whatever its phase', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 7, noNaN: true }), (phase) => {
        slowEnough((t) => spiritGlow(t, phase));
      }),
      { numRuns: numRuns(20) },
    );
  });

  it('a selection lights up and dims no faster than that, and gets there', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.constantFrom(0, 1),
        step,
        (level, target, dt) => {
          const next = approach(level, target, dt);
          expect(Math.abs(next - level)).toBeLessThanOrEqual(MAX_LIGHT_RATE * dt + SLACK);
          expect(Math.abs(target - next)).toBeLessThanOrEqual(Math.abs(target - level));
        },
      ),
    );
    let level = 0;
    for (let i = 0; i < 200; i += 1) level = approach(level, 1, 1 / 60);
    expect(level).toBe(1);
  });

  it('a swell rises, holds and falls once, and is dark outside its time', () => {
    expect(swell(9.9, 10)).toBe(0);
    expect(swell(10 + CLOUD_SWELL.rise, 10)).toBe(1);
    expect(swell(10 + CLOUD_SWELL.rise + CLOUD_SWELL.hold / 2, 10)).toBe(1);
    expect(swell(10 + CLOUD_SWELL.rise + CLOUD_SWELL.hold + CLOUD_SWELL.fall, 10)).toBe(0);
  });
});

describe('stormSchedule', () => {
  it('spaces the swells 26 to 46 s apart, so they never overlap, and is the same for a seed', () => {
    fc.assert(
      fc.property(fc.nat(), (seed) => {
        const starts = stormSchedule(seed, 1200);
        expect(stormSchedule(seed, 1200)).toEqual(starts);
        let previous = 0;
        for (const start of starts) {
          expect(start - previous).toBeGreaterThanOrEqual(CLOUD_GAP.min);
          expect(start - previous).toBeLessThanOrEqual(CLOUD_GAP.max);
          previous = start;
        }
        expect(CLOUD_GAP.min).toBeGreaterThan(
          CLOUD_SWELL.rise + CLOUD_SWELL.hold + CLOUD_SWELL.fall,
        );
      }),
      { numRuns: numRuns(50) },
    );
  });
});
