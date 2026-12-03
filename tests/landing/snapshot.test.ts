import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diffGhosts } from '../../src/core/diff';
import { parseSnapshot, type LandingSnapshot } from '../../src/landing/snapshot';

// Spec 06 task 2.3 (freshness) and the parseSnapshot unit tests (design.md, Testing Strategy).
// Validates: Requirements 8.3

const ROOT = new URL('../../', import.meta.url).pathname;
const DIR = join(ROOT, 'src/landing/snapshot');
const RECORD =
  'Run RECORD_LANDING_SNAPSHOT=1 npx playwright test tests/e2e/landing-snapshot.spec.ts and commit the result';

const committed: unknown = JSON.parse(readFileSync(join(DIR, 'cursed-bakery.json'), 'utf8'));
const baseline = JSON.parse(readFileSync(join(ROOT, 'baseline/demos.json'), 'utf8')) as {
  axeVersion: string;
  targets: Record<string, string[]>;
};
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
};

function snapshot(): LandingSnapshot {
  const parsed = parseSnapshot(committed);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
}

/** Width and height from a baseline or progressive JPEG's start-of-frame marker. */
function jpegSize(bytes: Buffer): { width: number; height: number } | null {
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1] ?? 0;
    const length = bytes.readUInt16BE(at + 2);
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    }
    at += 2 + length;
  }
  return null;
}

describe('the committed landing snapshot', () => {
  it('parses', () => {
    const parsed = parseSnapshot(committed);
    expect(parsed.ok ? 'valid' : parsed.error).toBe('valid');
  });

  it("has the Cursed Bakery's ghost ids from baseline/demos.json, so a stale snapshot fails", () => {
    const ids = snapshot()
      .before.ghosts.map((g) => g.id)
      .sort();
    const expected = [...(baseline.targets['src/demo/cursed-bakery.html'] ?? [])].sort();
    expect(expected.length).toBeGreaterThan(0);
    expect(ids, RECORD).toEqual(expected);
  });

  it('was recorded with the pinned axe-core, at 1280 px', () => {
    const s = snapshot();
    expect(s.recorded.axeVersion, RECORD).toBe(pkg.dependencies['axe-core']);
    expect(s.recorded.axeVersion).toBe(baseline.axeVersion);
    expect(s.before.tool.axeVersion).toBe(s.recorded.axeVersion);
    expect(s.after.tool.axeVersion).toBe(s.recorded.axeVersion);
    expect(s.before.target.width).toBe(1280);
  });

  it('keeps rects only for its own ghosts, and the screenshot file matches its size', () => {
    const s = snapshot();
    const ids = new Set(s.before.ghosts.map((g) => g.id));
    for (const id of Object.keys(s.rects)) expect(ids.has(id), id).toBe(true);
    const file = join(DIR, s.screenshot.file);
    expect(existsSync(file)).toBe(true);
    expect(jpegSize(readFileSync(file))).toEqual({
      width: s.screenshot.width,
      height: s.screenshot.height,
    });
  });

  it('has a summary that matches its own before and after ghosts', () => {
    const s = snapshot();
    const diff = diffGhosts(s.before.ghosts, s.after.ghosts);
    expect(s.exorcism.summary).toEqual({
      fixed: diff.fixed.length,
      remaining: diff.remaining.length,
      new: diff.new.length,
    });
    // Every recorded change belongs to a ghost of the first audit.
    const ids = new Set(s.before.ghosts.map((g) => g.id));
    for (const change of s.exorcism.changes) expect(ids.has(change.ghostId)).toBe(true);
  });

  it('holds no timestamp', () => {
    expect(JSON.stringify(committed)).not.toMatch(/"(date|time|timestamp|recordedAt)"/i);
  });
});

describe('parseSnapshot', () => {
  const valid = (): Record<string, unknown> =>
    JSON.parse(JSON.stringify(committed)) as Record<string, unknown>;

  it('rejects a snapshot with a missing field', () => {
    const s = valid();
    delete s['after'];
    expect(parseSnapshot(s).ok).toBe(false);
  });

  it('rejects a timestamp-like extra key', () => {
    const s = valid();
    s['recordedAt'] = '2026-12-03T09:00:00Z';
    expect(parseSnapshot(s).ok).toBe(false);
    const nested = valid();
    (nested['recorded'] as Record<string, unknown>)['date'] = '2026-12-03';
    expect(parseSnapshot(nested).ok).toBe(false);
  });

  it('rejects another demo or width', () => {
    const s = valid();
    (s['recorded'] as Record<string, unknown>)['width'] = 375;
    expect(parseSnapshot(s).ok).toBe(false);
  });

  it('returns a readable message, not a throw', () => {
    const result = parseSnapshot('not json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
  });
});
