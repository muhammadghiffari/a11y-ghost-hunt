import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { levelLabel } from '../../src/core/level';
import { ghostCount, heroAltText, toPreviewModel } from '../../src/landing/previewModel';
import { parseSnapshot } from '../../src/landing/snapshot';
import { landingSnapshot } from '../arbitraries';

describe('toPreviewModel', () => {
  it('Property 1: The preview model is faithful to the snapshot and fully recorded', () => {
    // Feature: 06-landing-page, Property 1
    // Validates: Requirements 3.2, 3.4, 8.3
    fc.assert(
      fc.property(landingSnapshot, (s) => {
        const model = toPreviewModel(s);
        expect(model.ghosts.map((g) => g.id)).toEqual(s.before.ghosts.map((g) => g.id));
        model.ghosts.forEach((ghost) => {
          const expected = Object.hasOwn(s.rects, ghost.id) ? s.rects[ghost.id] : null;
          expect(ghost.rect).toEqual(expected);
          expect(ghost.recorded).toBe(true);
        });
        expect(model.levelBefore).toBe(s.before.level);
        expect(model.levelAfter).toBe(s.after.level);
        expect(model.changes).toEqual(s.exorcism.changes);
        expect(model.recorded).toBe(true);
      }),
    );
  });

  it('reads the committed snapshot', () => {
    const parsed = parseSnapshot(
      JSON.parse(
        readFileSync(
          new URL('../../src/landing/snapshot/cursed-bakery.json', import.meta.url),
          'utf8',
        ),
      ),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    const model = toPreviewModel(parsed.value);
    expect(model.ghosts.filter((g) => g.rect !== null).length).toBe(
      Object.keys(parsed.value.rects).length,
    );
    expect(model.levelChange).toContain(String(parsed.value.before.level));
  });
});

describe('heroAltText', () => {
  it('Property 2: The hero text alternative states the snapshot numbers', () => {
    // Feature: 06-landing-page, Property 2
    // Validates: Requirements 2.3
    fc.assert(
      fc.property(landingSnapshot, (s) => {
        const text = heroAltText(s);
        const total = s.before.counts.total;
        expect(text).toContain(String(total));
        expect(text).toContain(String(s.before.level));
        expect(text).toContain(levelLabel(s.before.level));
        expect(text).toContain('Recorded');
        if (total === 1) {
          expect(text).toContain('1 ghost.');
          expect(text).not.toContain('ghosts');
        } else {
          expect(text).toContain(`${String(total)} ghosts`);
        }
      }),
    );
  });

  it('counts ghosts in words', () => {
    expect(ghostCount(0)).toBe('0 ghosts');
    expect(ghostCount(1)).toBe('1 ghost');
    expect(ghostCount(13)).toBe('13 ghosts');
  });
});
