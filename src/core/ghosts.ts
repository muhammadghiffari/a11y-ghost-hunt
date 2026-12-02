import { IMPACTS, SNIPPET_MAX } from './constants';
import { speciesFor } from './species';
import type {
  ContrastData,
  Ghost,
  Impact,
  RawCheck,
  RawNode,
  RawRule,
  RunnerPayload,
  Shadow,
} from './types';
import { extractWcag } from './wcag';

const SHADOW_PATH_SEPARATOR = ' >>> ';
const FRAME_PATH_SEPARATOR = ' >> ';
const ID_SEPARATOR = '::';
const CONTRAST_RULE = 'color-contrast';
const RATIO_TEXT = /^\s*(\d+(?:\.\d+)?)\s*:\s*1\s*$/;

/** axe's target, one selector per frame; a shadow DOM path (nested array) is joined with ` >>> `. */
export function flattenTarget(t: ReadonlyArray<string | readonly string[]>): string[] {
  return t.map((part) => (typeof part === 'string' ? part : part.join(SHADOW_PATH_SEPARATOR)));
}

/** `ruleId::target joined with " >> "` (R3.2). Same rule and selector, same id, on every run. */
export function ghostId(ruleId: string, target: readonly string[]): string {
  return `${ruleId}${ID_SEPARATOR}${target.join(FRAME_PATH_SEPARATOR)}`;
}

/** Code-unit order, so sorting never depends on the locale (R3.5). */
function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

function impactRank(impact: Impact): number {
  return IMPACTS.indexOf(impact);
}

/** Most severe first, then rule id, then id (R3.5). */
export function compareGhosts(
  a: Pick<Ghost, 'impact' | 'ruleId' | 'id'>,
  b: Pick<Ghost, 'impact' | 'ruleId' | 'id'>,
): number {
  return (
    impactRank(a.impact) - impactRank(b.impact) ||
    compareText(a.ruleId, b.ruleId) ||
    compareText(a.id, b.id)
  );
}

/** Shadows have no impact; they are ordered by rule id, then id, for a stable report. */
export function compareShadows(
  a: Pick<Shadow, 'ruleId' | 'id'>,
  b: Pick<Shadow, 'ruleId' | 'id'>,
): number {
  return compareText(a.ruleId, b.ruleId) || compareText(a.id, b.id);
}

/** At most SNIPPET_MAX UTF-16 code units, never ending on half of a surrogate pair. */
export function truncateSnippet(html: string): string {
  if (html.length <= SNIPPET_MAX) return html;
  const last = html.charCodeAt(SNIPPET_MAX - 1);
  const end = last >= 0xd800 && last <= 0xdbff ? SNIPPET_MAX - 1 : SNIPPET_MAX;
  return html.slice(0, end);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** axe writes the target ratio as "4.5:1"; a plain number is accepted too. */
function ratio(value: unknown): number | null {
  if (typeof value === 'string') {
    const match = RATIO_TEXT.exec(value);
    return match === null ? null : finiteNumber(Number(match[1]));
  }
  return finiteNumber(value);
}

function contrastFromCheck(check: RawCheck): ContrastData | null {
  if (check.id !== CONTRAST_RULE) return null;
  const data = check.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const fields = data as Record<string, unknown>;
  const { fgColor, bgColor } = fields;
  const contrastRatio = finiteNumber(fields['contrastRatio']);
  const expectedContrastRatio = ratio(fields['expectedContrastRatio']);
  if (typeof fgColor !== 'string' || typeof bgColor !== 'string') return null;
  if (contrastRatio === null || expectedContrastRatio === null) return null;
  return { fgColor, bgColor, contrastRatio, expectedContrastRatio };
}

/** The first `color-contrast` check in any, all, none whose data has all four fields (R3.1). */
function contrastFor(node: RawNode): ContrastData | null {
  for (const check of [...node.any, ...node.all, ...node.none]) {
    const found = contrastFromCheck(check);
    if (found !== null) return found;
  }
  return null;
}

/**
 * Why axe could not decide: the messages of the checks it reports for the node, in any, all,
 * none order, without repeats. axe's failure summary is the fallback.
 */
function shadowMessage(node: RawNode): string {
  const messages: string[] = [];
  for (const check of [...node.any, ...node.all, ...node.none]) {
    const text = check.message?.trim() ?? '';
    if (text !== '' && !messages.includes(text)) messages.push(text);
  }
  return messages.length > 0 ? messages.join('\n') : (node.failureSummary ?? '');
}

interface RuleFacts {
  species: Ghost['species'];
  wcag: string[];
}

function factsOf(rule: RawRule): RuleFacts {
  return { species: speciesFor(rule.id), wcag: extractWcag(rule.tags) };
}

function toGhost(rule: RawRule, facts: RuleFacts, node: RawNode): Ghost {
  const target = flattenTarget(node.target);
  const ghost: Ghost = {
    id: ghostId(rule.id, target),
    ruleId: rule.id,
    impact: node.impact ?? rule.impact ?? 'minor',
    species: facts.species,
    wcag: [...facts.wcag],
    target,
    html: truncateSnippet(node.html),
    rect: node.rect === null ? null : { ...node.rect },
    help: rule.help,
    helpUrl: rule.helpUrl,
    summary: node.failureSummary ?? '',
  };
  if (rule.id === CONTRAST_RULE) {
    const contrast = contrastFor(node);
    if (contrast !== null) ghost.contrast = contrast;
  }
  return ghost;
}

function toShadow(rule: RawRule, facts: RuleFacts, node: RawNode): Shadow {
  const target = flattenTarget(node.target);
  return {
    id: ghostId(rule.id, target),
    ruleId: rule.id,
    species: facts.species,
    wcag: [...facts.wcag],
    target,
    html: truncateSnippet(node.html),
    rect: node.rect === null ? null : { ...node.rect },
    help: rule.help,
    helpUrl: rule.helpUrl,
    message: shadowMessage(node),
  };
}

/**
 * One Ghost per violation node and one Shadow per incomplete node (R3.1, R3.6), sorted (R3.5).
 * Pure and total over a payload that passed the runner schema: it never throws.
 */
export function mapResults(p: RunnerPayload): { ghosts: Ghost[]; shadows: Shadow[] } {
  const ghosts = p.violations.flatMap((rule) => {
    const facts = factsOf(rule);
    return rule.nodes.map((node) => toGhost(rule, facts, node));
  });
  const shadows = p.incomplete.flatMap((rule) => {
    const facts = factsOf(rule);
    return rule.nodes.map((node) => toShadow(rule, facts, node));
  });
  return { ghosts: ghosts.sort(compareGhosts), shadows: shadows.sort(compareShadows) };
}
