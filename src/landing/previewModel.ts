import { levelLabel } from '../core/level';
import type { LevelLabel, Rect, ReportGhost } from '../core/types';
import type { DiffRow } from '../exorcism/htmlDiff';
import type { Change } from '../exorcism/types';
import { levelChangeText } from '../ui/state/meterText';
import type { LandingSnapshot } from './snapshot';

/** A recorded ghost with its rect put back from the snapshot (null when it had none). */
export interface PreviewGhost extends ReportGhost {
  rect: Rect | null;
  recorded: true;
}

/** Everything the landing page shows from the snapshot. Pure data, all of it recorded. */
export interface PreviewModel {
  ghosts: PreviewGhost[];
  levelBefore: number;
  levelAfter: number;
  labelBefore: LevelLabel;
  labelAfter: LevelLabel;
  /** "96 to 81", or "No change: 62" (spec 04 levelChangeText). */
  levelChange: string;
  ghostsAfter: number;
  shadows: number;
  changes: Change[];
  diff: DiffRow[];
  summary: LandingSnapshot['exorcism']['summary'];
  screenshot: LandingSnapshot['screenshot'];
  recorded: true;
}

/** Spec 06 design.md, Property 1: faithful to the snapshot, fully marked as recorded. */
export function toPreviewModel(s: LandingSnapshot): PreviewModel {
  return {
    ghosts: s.before.ghosts.map((ghost) => ({
      ...ghost,
      rect: Object.hasOwn(s.rects, ghost.id) ? (s.rects[ghost.id] ?? null) : null,
      recorded: true,
    })),
    levelBefore: s.before.level,
    levelAfter: s.after.level,
    labelBefore: s.before.label,
    labelAfter: s.after.label,
    levelChange: levelChangeText(s.before.level, s.after.level),
    ghostsAfter: s.after.counts.total,
    shadows: s.before.counts.shadows,
    changes: s.exorcism.changes,
    diff: s.exorcism.diff,
    summary: s.exorcism.summary,
    screenshot: s.screenshot,
    recorded: true,
  };
}

/** "N ghosts", with the singular only for one. */
export function ghostCount(n: number): string {
  return `${String(n)} ${n === 1 ? 'ghost' : 'ghosts'}`;
}

/**
 * The text alternative of the recorded screenshot (spec 06 R2.3, Property 2), for example
 * "Screenshot of the Cursed Bakery demo with 13 ghosts. Haunting level 96 of 100: Cursed.
 * Recorded from a real audit."
 */
export function heroAltText(s: LandingSnapshot): string {
  const level = s.before.level;
  return (
    `Screenshot of the Cursed Bakery demo with ${ghostCount(s.before.counts.total)}. ` +
    `Haunting level ${String(level)} of 100: ${levelLabel(level)}. Recorded from a real audit.`
  );
}
