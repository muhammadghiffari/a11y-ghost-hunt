import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FALLBACK_NOTES,
  canPlay,
  sceneDecision,
  type FallbackReason,
  type SceneControls,
  type SceneEnvironment,
} from '../../../src/landing/graveyard/gate';

// Round 2 of PR #16, scope B.1: the 3D view loads only near the viewport, with WebGL, at least
// 768 px wide, with motion allowed, without Save-Data and not paused before it loaded.

const env = fc.record<SceneEnvironment>({
  near: fc.boolean(),
  webgl: fc.constantFrom(true, false, null),
  wide: fc.boolean(),
  reducedMotion: fc.boolean(),
  saveData: fc.boolean(),
});
const controls = fc.record({
  paused: fc.boolean(),
  mounted: fc.boolean(),
  failure: fc.constantFrom(null, 'context-lost' as const, 'load-error' as const),
});

describe('sceneDecision', () => {
  it('chooses the scene exactly when every condition of scope B.1 holds', () => {
    fc.assert(
      fc.property(env, controls, (e, c) => {
        const allowed =
          c.failure === null &&
          e.near &&
          e.webgl === true &&
          e.wide &&
          !e.reducedMotion &&
          !e.saveData &&
          !(c.paused && !c.mounted);
        expect(sceneDecision(e, c).kind === 'scene').toBe(allowed);
      }),
    );
  });

  it('never loads under reduced motion or Save-Data, whatever else holds', () => {
    fc.assert(
      fc.property(env, controls, (e, c) => {
        const d1 = sceneDecision({ ...e, reducedMotion: true }, c);
        const d2 = sceneDecision({ ...e, saveData: true }, c);
        expect(d1.kind).toBe('fallback');
        expect(d2.kind).toBe('fallback');
      }),
    );
  });

  it('keeps a mounted scene when it is paused, and does not load one that was paused first', () => {
    const ready: SceneEnvironment = {
      near: true,
      webgl: true,
      wide: true,
      reducedMotion: false,
      saveData: false,
    };
    expect(sceneDecision(ready, { paused: true, mounted: true, failure: null })).toEqual({
      kind: 'scene',
    });
    expect(sceneDecision(ready, { paused: true, mounted: false, failure: null })).toEqual({
      kind: 'fallback',
      reason: 'paused',
    });
  });

  it('gives the visitor the reason that matters most: failures, then their choices, then the device', () => {
    const base: SceneEnvironment = {
      near: true,
      webgl: false,
      wide: false,
      reducedMotion: true,
      saveData: true,
    };
    const quiet: SceneControls = { paused: true, mounted: false, failure: null };
    const reason = (e: SceneEnvironment, c = quiet): FallbackReason | null => {
      const d = sceneDecision(e, c);
      return d.kind === 'fallback' ? d.reason : null;
    };
    expect(reason(base, { ...quiet, failure: 'context-lost' })).toBe('context-lost');
    expect(reason(base)).toBe('reduced-motion');
    expect(reason({ ...base, reducedMotion: false })).toBe('save-data');
    expect(reason({ ...base, reducedMotion: false, saveData: false })).toBe('narrow');
    expect(reason({ ...base, reducedMotion: false, saveData: false, wide: true })).toBe('no-webgl');
    expect(
      reason({ ...base, reducedMotion: false, saveData: false, wide: true, webgl: null }),
    ).toBe('waiting');
    expect(
      reason({ ...base, reducedMotion: false, saveData: false, wide: true, webgl: true }),
    ).toBe('paused');
  });
});

describe('FALLBACK_NOTES', () => {
  it('says something for every reason but waiting, and only Pause can be undone here', () => {
    for (const [reason, note] of Object.entries(FALLBACK_NOTES) as [FallbackReason, string][]) {
      if (reason === 'waiting') expect(note).toBe('');
      else expect(note.length, reason).toBeGreaterThan(20);
      expect(canPlay(reason), reason).toBe(reason === 'paused');
    }
  });

  it('says the illustration carries the same spirits whenever the 3D view is off for good', () => {
    for (const reason of [
      'reduced-motion',
      'save-data',
      'narrow',
      'no-webgl',
      'context-lost',
      'load-error',
    ] as const) {
      expect(FALLBACK_NOTES[reason], reason).toContain('the same ten spirits');
    }
  });
});
