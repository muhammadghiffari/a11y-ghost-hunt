import snapshotJson from './snapshot/cursed-bakery.json';
import screenshotUrl from './snapshot/cursed-bakery.jpg';
import type { LandingSnapshot } from './snapshot';

/**
 * The committed snapshot, as the landing page reads it. There is no validator here on purpose:
 * zod would roughly double the page's own script, and the file is a build input that
 * tests/landing/snapshot.test.ts parses with LandingSnapshotSchema in CI (spec 06 Error
 * Handling: a snapshot that does not parse is a developer error). The JSON module's inferred
 * type is wider than LandingSnapshot (string instead of the literal names), hence the assertion.
 */
export const RECORDED = snapshotJson as LandingSnapshot;

/** Same origin, hashed by Vite. */
export const RECORDED_SCREENSHOT_URL: string = screenshotUrl;
