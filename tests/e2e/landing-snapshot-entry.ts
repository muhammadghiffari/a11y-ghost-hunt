// esbuild entry for the landing snapshot recorder (landing-snapshot.spec.ts). It runs the real
// auto Exorcism inside the Playwright page, with the browser's own DOMParser, exactly as the app's
// useExorcism does: plan on the audit document, apply every auto item, then the token diff.
import { DIFF_CONTEXT } from '../../src/core/constants';
import { buildAuditDocument } from '../../src/core/srcdoc';
import type { Ghost } from '../../src/core/types';
import { applyPlan } from '../../src/exorcism/apply';
import {
  collapseUnchanged,
  diffTokens,
  tokenizeForDiff,
  type DiffRow,
} from '../../src/exorcism/htmlDiff';
import { planExorcism } from '../../src/exorcism/plan';
import type { Change } from '../../src/exorcism/types';

export interface RecordedExorcism {
  html: string;
  changes: Change[];
  skipped: { ghostId: string; reason: string }[];
  autoItems: number;
  diff: DiffRow[];
}

function exorciseAuto(source: string, ghosts: Ghost[]): RecordedExorcism {
  const plan = planExorcism(ghosts, buildAuditDocument(source, new DOMParser()));
  const auto = plan.filter((item) => item.mode === 'auto');
  const result = applyPlan(source, auto, {}, ghosts, new DOMParser());
  const diff = collapseUnchanged(
    diffTokens(tokenizeForDiff(source), tokenizeForDiff(result.html)),
    DIFF_CONTEXT,
  );
  return {
    html: result.html,
    changes: result.changes,
    skipped: result.skipped,
    autoItems: auto.length,
    diff,
  };
}

declare global {
  interface Window {
    __landingSnapshot?: { exorciseAuto: typeof exorciseAuto };
  }
}

window.__landingSnapshot = { exorciseAuto };
