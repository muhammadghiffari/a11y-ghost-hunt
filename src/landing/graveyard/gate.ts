/**
 * When the 3D graveyard may run (round 2 of PR #16, scope B.1). Pure: the section passes in what
 * it measured and gets back either the scene or the illustrated fallback with the reason, which
 * the section says in plain words. The scene's chunk is imported only after this says 'scene'.
 */

export type FallbackReason =
  /** The section is not near the viewport yet, or WebGL has not been probed yet. */
  | 'waiting'
  | 'reduced-motion'
  | 'save-data'
  | 'narrow'
  | 'no-webgl'
  /** Pause was on before the scene loaded, so it never loaded. */
  | 'paused'
  | 'context-lost'
  | 'load-error';

export type SceneFailure = 'context-lost' | 'load-error';

export interface SceneEnvironment {
  /** The section is within about one screen of the viewport (it latches: once near, near). */
  near: boolean;
  /** null until probed; the probe runs only once the section is near. */
  webgl: boolean | null;
  /** At least 768 CSS px wide. */
  wide: boolean;
  /** The OS setting or the page's Reduce motion toggle. */
  reducedMotion: boolean;
  /** navigator.connection.saveData or prefers-reduced-data. */
  saveData: boolean;
}

export interface SceneControls {
  paused: boolean;
  /** The scene is mounted now: pausing it then freezes it instead of removing it. */
  mounted: boolean;
  failure: SceneFailure | null;
}

export type SceneDecision = { kind: 'scene' } | { kind: 'fallback'; reason: FallbackReason };

/** The narrowest viewport that gets the scene (scope B.1). */
export const SCENE_MIN_WIDTH = 768;

/**
 * Failures first (they are final for this visit), then what the visitor asked for (reduced
 * motion, saved data), then what the device cannot do, then Pause. Pause only blocks loading:
 * a mounted scene that is paused stays, frozen on its last frame.
 */
export function sceneDecision(env: SceneEnvironment, controls: SceneControls): SceneDecision {
  if (controls.failure !== null) return { kind: 'fallback', reason: controls.failure };
  if (env.reducedMotion) return { kind: 'fallback', reason: 'reduced-motion' };
  if (env.saveData) return { kind: 'fallback', reason: 'save-data' };
  if (!env.wide) return { kind: 'fallback', reason: 'narrow' };
  if (!env.near || env.webgl === null) return { kind: 'fallback', reason: 'waiting' };
  if (!env.webgl) return { kind: 'fallback', reason: 'no-webgl' };
  if (controls.paused && !controls.mounted) return { kind: 'fallback', reason: 'paused' };
  return { kind: 'scene' };
}

/** What the section says under the illustration, for each reason ('' says nothing). */
export const FALLBACK_NOTES: Readonly<Record<FallbackReason, string>> = {
  waiting: '',
  'reduced-motion':
    'The 3D view is off while motion is reduced. The illustration shows the same ten spirits.',
  'save-data':
    'The 3D view is off because your browser asks to save data. The illustration shows the same ten spirits.',
  narrow: 'The 3D view needs a wider screen. The illustration shows the same ten spirits.',
  'no-webgl':
    'This browser cannot draw the 3D view (no WebGL). The illustration shows the same ten spirits.',
  paused: 'The 3D view is paused. Choose Play to start it.',
  'context-lost':
    'The 3D view stopped when the browser reset its graphics. The illustration shows the same ten spirits; reload the page to try the 3D view again.',
  'load-error':
    'The 3D view could not load. The illustration shows the same ten spirits; reload the page to try again.',
};

/** Reasons the visitor can undo with this section's Play button. */
export function canPlay(reason: FallbackReason): boolean {
  return reason === 'paused';
}
