import { AXE_TAGS, IMPACTS } from '../../core/constants';
import { flattenTarget, ghostId, truncateSnippet } from '../../core/ghosts';
import type {
  Impact,
  RawCheck,
  RawNode,
  RawRule,
  Rect,
  Result,
  RunnerPayload,
} from '../../core/types';
import {
  EXT_FRAME_WAIT_MS,
  EXT_PING_WAIT_MS,
  OVERLAY_TAG,
  REDACT_MAX_PASSES,
  REDACTION_MARK,
} from '../constants';

// The pure part of the Content script's audit (07 design.md, "audit.ts"). No chrome.*, and no
// DOM access: elements are only passed through and measured by the caller's `measure`.

/** The options of `axe.run` in the page (07-R2.2). */
export const AXE_RUN_OPTIONS = {
  runOnly: { type: 'tag', values: [...AXE_TAGS] },
  resultTypes: ['violations', 'incomplete'],
  // axe-core 4.14.1 otherwise fetches cross-origin stylesheets with XMLHttpRequest (read in the source).
  preload: false,
  // node.element, for markers; never sent (Property 2); not set for nodes from frames (read in the source).
  elementRef: true,
  pingWaitTime: EXT_PING_WAIT_MS,
  frameWaitTime: EXT_FRAME_WAIT_MS,
} as const;

/** The context of `axe.run`: the whole document except the Overlay (07-R2.2). */
export const AXE_CONTEXT = { exclude: [OVERLAY_TAG] } as const;

// --- What axe-core gives back, as far as this module reads it -------------------------------
// axe-core's own AxeResults fits these types. Extra keys are allowed and never copied.

export interface AxeLikeCheck {
  readonly id: string;
  readonly data?: unknown;
  readonly message?: string | undefined;
}

export interface AxeLikeNode {
  readonly target: ReadonlyArray<string | readonly string[]>;
  readonly html: string;
  readonly impact?: Impact | null | undefined;
  readonly failureSummary?: string | undefined;
  readonly any: readonly AxeLikeCheck[];
  readonly all: readonly AxeLikeCheck[];
  readonly none: readonly AxeLikeCheck[];
  /** Set by axe-core with `elementRef: true`; never for a node found inside a frame. */
  readonly element?: Element | null | undefined;
}

export interface AxeLikeRule {
  readonly id: string;
  readonly impact?: Impact | null | undefined;
  readonly tags: readonly string[];
  readonly help: string;
  readonly helpUrl: string;
  readonly nodes: readonly AxeLikeNode[];
}

/**
 * axe-core's results plus the two facts the Content script adds before calling
 * `toRunnerPayload`: `axeVersion` (`axe.version`) and `documentHeight`, measured as runner.js
 * does (the larger of the root's and the body's `scrollHeight`).
 */
export interface AxeLikeResults {
  readonly axeVersion: string;
  readonly documentHeight: number;
  readonly violations: readonly AxeLikeRule[];
  readonly incomplete: readonly AxeLikeRule[];
}

export interface AuditOutput {
  /** What leaves the page in the result message (07-R2.3). */
  payload: RunnerPayload;
  /** Ghost id -> element, for violation nodes with an element. It never leaves the page. */
  elements: ReadonlyMap<string, Element>;
}

// --- Redaction (owner's privacy decision, 2026-12-03) ---------------------------------------
//
// A snippet is axe-core's `outerHTML` of the element, cut to its opening tag when longer than
// 300 characters; in that cut form axe-core writes attribute values without escaping quotes.
// The extension may audit pages behind a login, so before a snippet leaves the page the value of
// every `value` attribute becomes one ellipsis inside the same quotes, and so does the text of
// every textarea.
//
// The rules follow the HTML tokenizer but are applied wherever the text could be read as markup
// (inside comments, raw text and other attributes too), so the parsing context does not decide
// what is redacted. In rare cases they redact more than a browser would read as a value; the
// tests read the output back with an HTML parser. A round can join pieces of text into a new
// candidate, so rounds repeat until nothing changes.

const WS = new Set(['\t', '\n', '\f', '\r', ' ']);
const isWs = (c: string | undefined): boolean => c !== undefined && WS.has(c);
/** `value` as an attribute name: after a space, a slash or a closing quote, then `=`. */
const VALUE_ATTRIBUTE = /(?<=^|[\t\n\f\r /"'])value[\t\n\f\r ]*=[\t\n\f\r ]*/gi;
const TEXTAREA_START = /<textarea(?=[\t\n\f\r />])/gi;
const TEXTAREA_END = /<\/textarea[\t\n\f\r />]/i;

interface Span {
  start: number;
  end: number;
}

/** What may follow a closing quote: a space, `>`, `/`, another quote, or the end. */
const AFTER_QUOTE = new Set([...WS, '>', '/', '"', "'"]);

/**
 * Where a quoted value ends. A quote counts as the closing one only when AFTER_QUOTE follows it,
 * because axe-core's cut snippets do not escape quotes inside values (`value="pa"ss"`).
 */
function quotedEnd(html: string, from: number, quote: string): number {
  for (let i = html.indexOf(quote, from); i !== -1; i = html.indexOf(quote, i + 1)) {
    const next = html[i + 1];
    if (next === undefined || AFTER_QUOTE.has(next)) return i;
  }
  return html.length;
}

function valueSpans(html: string): Span[] {
  const spans: Span[] = [];
  for (const match of html.matchAll(VALUE_ATTRIBUTE)) {
    const at = match.index + match[0].length;
    const first = html[at];
    if (first === '"' || first === "'") {
      spans.push({ start: at + 1, end: quotedEnd(html, at + 1, first) });
    } else if (first !== undefined && first !== '>') {
      let end = at;
      while (end < html.length && !isWs(html[end]) && html[end] !== '>') end += 1;
      spans.push({ start: at, end });
    }
  }
  return spans;
}

type TagState = 'beforeName' | 'name' | 'afterName' | 'beforeValue' | 'dq' | 'sq' | 'unquoted';

/**
 * The index just past the `>` that ends a tag whose attributes start at `from`, or -1 if the
 * text ends first. The attribute states of the HTML tokenizer, without keeping names or values.
 */
function tagEnd(html: string, from: number): number {
  let state: TagState = 'beforeName';
  for (let i = from; i < html.length; i += 1) {
    const c = html[i];
    if (state === 'dq' || state === 'sq') {
      if (c === (state === 'dq' ? '"' : "'")) state = 'beforeName';
      continue;
    }
    if (c === '>') return i + 1;
    if (state === 'unquoted') {
      if (isWs(c)) state = 'beforeName';
    } else if (state === 'beforeValue') {
      if (c === '"') state = 'dq';
      else if (c === "'") state = 'sq';
      else if (!isWs(c)) state = 'unquoted';
    } else if (state === 'name' || state === 'afterName') {
      // After "/" the tokenizer is back before a name, where "=" starts a name, not a value.
      if (c === '=') state = 'beforeValue';
      else if (c === '/') state = 'beforeName';
      else if (isWs(c)) state = 'afterName';
      else state = 'name';
    } else if (!isWs(c) && c !== '/') {
      // beforeName. A closing quote also lands here: "after attribute value (quoted)" and
      // "self-closing start tag" behave like it for every character but ">", handled above.
      state = 'name';
    }
  }
  return -1;
}

function textareaSpans(html: string): Span[] {
  const spans: Span[] = [];
  for (const match of html.matchAll(TEXTAREA_START)) {
    const start = tagEnd(html, match.index + match[0].length);
    if (start === -1) continue;
    const close = html.slice(start).search(TEXTAREA_END);
    spans.push({ start, end: close === -1 ? html.length : start + close });
  }
  return spans;
}

/** One round: every span, merged where spans touch or overlap, becomes one REDACTION_MARK. */
function redactOnce(html: string): string {
  const spans = [...valueSpans(html), ...textareaSpans(html)].sort(
    (a, b) => a.start - b.start || a.end - b.end,
  );
  let out = '';
  let cursor = 0;
  let current: Span | null = null;
  for (const span of spans) {
    if (current !== null && span.start <= current.end) {
      current.end = Math.max(current.end, span.end);
      continue;
    }
    if (current !== null) {
      out += html.slice(cursor, current.start) + REDACTION_MARK;
      cursor = current.end;
    }
    current = { ...span };
  }
  if (current !== null) {
    out += html.slice(cursor, current.start) + REDACTION_MARK;
    cursor = current.end;
  }
  return out + html.slice(cursor);
}

/**
 * The snippet with every `value` attribute's value and every textarea's text replaced by
 * REDACTION_MARK, quotes kept: `<input type="password" value="…">`, `<textarea>…</textarea>`.
 * A cut snippet is redacted to its end. Pure and idempotent. If the rounds have not settled after
 * REDACT_MAX_PASSES, the whole snippet becomes REDACTION_MARK (fail closed).
 */
export function redactHtml(html: string): string {
  let current = html;
  for (let pass = 0; pass < REDACT_MAX_PASSES; pass += 1) {
    const next = redactOnce(current);
    if (next === current) return current;
    current = next;
  }
  return REDACTION_MARK;
}

// --- The payload ----------------------------------------------------------------------------

type ResultKind = 'violation' | 'incomplete';

const CONTRAST_CHECK = 'color-contrast';
const CONTRAST_FIELDS = ['fgColor', 'bgColor', 'contrastRatio', 'expectedContrastRatio'] as const;

/** JSON keeps -0 as 0; writing 0 up front lets the payload survive a JSON round trip unchanged. */
const unsigned = (n: number): number => (n === 0 ? 0 : n);

function impactOf(value: unknown): Impact | null {
  return IMPACTS.find((impact) => impact === value) ?? null;
}

/** Only the four contrast fields that `mapResults` reads, and only as strings or finite numbers. */
function contrastData(data: unknown): Record<string, string | number> | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const fields = data as Record<string, unknown>;
  const kept: Record<string, string | number> = {};
  for (const key of CONTRAST_FIELDS) {
    const value = fields[key];
    if (typeof value === 'string') kept[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) kept[key] = unsigned(value);
  }
  return Object.keys(kept).length > 0 ? kept : null;
}

function copyCheck(check: AxeLikeCheck, kind: ResultKind): RawCheck {
  const out: RawCheck = { id: check.id };
  if (check.id === CONTRAST_CHECK) {
    const data = contrastData(check.data);
    if (data !== null) out.data = data;
  }
  // Shadows show why axe-core could not decide; a violation's message is never read.
  if (kind === 'incomplete' && typeof check.message === 'string') out.message = check.message;
  return out;
}

/** A rect that passes the runner schema (finite numbers, no -0), or null. */
function cleanRect(rect: Rect | null): Rect | null {
  if (rect === null) return null;
  const { x, y, width, height } = rect;
  if (![x, y, width, height].every((n) => Number.isFinite(n))) return null;
  return { x: unsigned(x), y: unsigned(y), width: unsigned(width), height: unsigned(height) };
}

function copyNode(
  node: AxeLikeNode,
  kind: ResultKind,
  measure: (el: Element) => Rect | null,
): RawNode {
  const element = node.element ?? null;
  return {
    target: node.target.map((part) => (typeof part === 'string' ? part : [...part])),
    // Redacted first, then cut as mapResults cuts it, so no text the Report drops leaves the page.
    html: truncateSnippet(redactHtml(node.html)),
    impact: impactOf(node.impact),
    ...(typeof node.failureSummary === 'string' ? { failureSummary: node.failureSummary } : {}),
    any: node.any.map((check) => copyCheck(check, kind)),
    all: node.all.map((check) => copyCheck(check, kind)),
    none: node.none.map((check) => copyCheck(check, kind)),
    rect: element === null ? null : cleanRect(measure(element)),
  };
}

function copyRule(
  rule: AxeLikeRule,
  kind: ResultKind,
  measure: (el: Element) => Rect | null,
): RawRule {
  return {
    id: rule.id,
    impact: impactOf(rule.impact),
    tags: [...rule.tags],
    help: rule.help,
    helpUrl: rule.helpUrl,
    nodes: rule.nodes.map((node) => copyNode(node, kind, measure)),
  };
}

/**
 * The result message's payload, and the element map that stays in the page (07-R2.3, R2.5).
 * Per rule it copies `id`, `impact`, `tags`, `help`, `helpUrl`; per node `target`, the redacted
 * and cut `html`, `impact`, `failureSummary` and `rect` (`measure(element)`, or null without an
 * element); per check `id`, `message` only on incomplete results, and `data` only on
 * `color-contrast` checks and only with the four contrast fields. Nothing else is copied
 * (Property 2). The map keys are the ghost ids mapResults gives, for violation nodes with an
 * element; for a repeated id the first element wins (Property 4).
 */
export function toRunnerPayload(
  results: AxeLikeResults,
  measure: (el: Element) => Rect | null,
): AuditOutput {
  const elements = new Map<string, Element>();
  for (const rule of results.violations) {
    for (const node of rule.nodes) {
      const element = node.element ?? null;
      if (element === null) continue;
      const id = ghostId(rule.id, flattenTarget(node.target));
      if (!elements.has(id)) elements.set(id, element);
    }
  }
  const height = results.documentHeight;
  return {
    payload: {
      axeVersion: results.axeVersion,
      documentHeight: Number.isFinite(height) && height > 0 ? height : 0,
      violations: results.violations.map((rule) => copyRule(rule, 'violation', measure)),
      incomplete: results.incomplete.map((rule) => copyRule(rule, 'incomplete', measure)),
    },
    elements,
  };
}

// --- One audit at a time (07-R2.6) ----------------------------------------------------------

export interface BusyFlag {
  /** True while an audit runs. */
  readonly busy: boolean;
  /**
   * Runs `task` unless one is running, in which case it answers BUSY at once. The flag clears
   * when the task settles, also when it throws or rejects; a rejection is passed on.
   */
  run<T>(task: () => Promise<T>): Promise<Result<T, 'BUSY'>>;
}

/** axe-core 4.14.1 refuses a second `axe.run` while one runs (read in the source). */
export function createBusyFlag(): BusyFlag {
  let busy = false;
  return {
    get busy() {
      return busy;
    },
    async run<T>(task: () => Promise<T>): Promise<Result<T, 'BUSY'>> {
      if (busy) return { ok: false, error: 'BUSY' };
      busy = true;
      try {
        return { ok: true, value: await task() };
      } finally {
        busy = false;
      }
    },
  };
}
