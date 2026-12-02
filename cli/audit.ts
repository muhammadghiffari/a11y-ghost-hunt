import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { glob, readFile, stat } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext } from '@playwright/test';
import { build } from 'esbuild';
import { acceptMessage } from '../src/core/acceptMessage';
import {
  ALLOWED_FILE_EXTENSIONS,
  AUDIT_TIMEOUT_MS,
  FRAME_INITIAL_HEIGHT,
  MAX_INPUT_BYTES,
  NONCE_BYTES,
} from '../src/core/constants';
import { mapResults } from '../src/core/ghosts';
import { buildReport } from '../src/core/report';
import { type SanitizeReport, validateInput } from '../src/core/sanitize';
import type { Report } from '../src/core/types';
import type { BrowserAuditOutcome, BrowserAuditRequest } from './browserEntry';
import { compareText } from './baseline';

/** A run-time problem with one sentence for the user. The CLI exits with code 2 (R1.4). */
export class AuditFailure extends Error {
  override readonly name = 'AuditFailure';
}

/** Extra time on top of the in-page timeout before the host gives up on a hung page. */
const HOST_GRACE_MS = 5_000;

const SOURCE_URLS = {
  entry: new URL('../cli/browserEntry.ts', import.meta.url),
  runner: new URL('../src/runner/runner.js', import.meta.url),
};

export interface TargetFile {
  /** Relative to the working directory, forward slashes. The name in reports and baselines. */
  name: string;
  html: string;
}

export interface AuditedTarget {
  name: string;
  report: Report;
  sanitizedHtml: string;
  sanitize: SanitizeReport;
}

export interface AuditRun {
  audited: AuditedTarget[];
  /** One sentence per target that could not be audited. A run with failures is not a pass. */
  failures: Array<{ name: string; message: string }>;
}

// ---------------------------------------------------------------------------
// Targets: glob, size check, read (R1.1, R1.3)
// ---------------------------------------------------------------------------

const hasHtmlExtension = (path: string): boolean => {
  const lower = path.toLowerCase();
  return ALLOWED_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext));
};

/** A path or glob as the name used in reports: relative to `cwd`, forward slashes. */
function nameOf(path: string, cwd: string): string {
  return relative(cwd, resolve(cwd, path)).split(sep).join('/');
}

async function expandOne(pattern: string, cwd: string): Promise<string[]> {
  const direct = await stat(resolve(cwd, pattern)).catch(() => null);
  if (direct?.isDirectory()) {
    throw new AuditFailure(
      `"${pattern}" is a directory. Pass a glob such as "${pattern.replace(/\/+$/, '')}/**/*.html".`,
    );
  }
  if (direct?.isFile()) {
    if (!hasHtmlExtension(pattern)) {
      throw new AuditFailure(`"${pattern}" is not an .html or .htm file.`);
    }
    return [nameOf(pattern, cwd)];
  }
  const found: string[] = [];
  for await (const path of glob(pattern, { cwd })) {
    if (!hasHtmlExtension(path)) continue;
    const info = await stat(resolve(cwd, path)).catch(() => null);
    if (info?.isFile()) found.push(nameOf(path, cwd));
  }
  if (found.length === 0) throw new AuditFailure(`No .html or .htm file matches "${pattern}".`);
  return found;
}

/**
 * Every file the targets name, once, sorted by name. A target that matches nothing is an error
 * rather than a smaller audit: a typo in a glob must not turn the gate into a pass.
 */
export async function expandTargets(patterns: readonly string[], cwd: string): Promise<string[]> {
  const names = new Set<string>();
  for (const pattern of patterns) {
    for (const name of await expandOne(pattern, cwd)) names.add(name);
  }
  return [...names].sort(compareText);
}

/** Reads one target with the app's own input rules: size, not empty, an HTML file name. */
export async function readTarget(name: string, cwd: string): Promise<TargetFile> {
  const path = resolve(cwd, name);
  let size: number;
  let text: string;
  try {
    size = (await stat(path)).size;
    if (size > MAX_INPUT_BYTES) {
      throw new AuditFailure(
        `${name} is ${String(Math.ceil(size / 1024))} KB; the limit is ${String(MAX_INPUT_BYTES / 1024)} KB.`,
      );
    }
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (error instanceof AuditFailure) throw error;
    const code = (error as NodeJS.ErrnoException).code;
    throw new AuditFailure(`Cannot read ${name}${code === undefined ? '' : ` (${code})`}.`);
  }
  const checked = validateInput({ text, fileName: name });
  if (!checked.ok) throw new AuditFailure(`${name}: ${checked.error.message}`);
  return { name, html: checked.value };
}

// ---------------------------------------------------------------------------
// Sources injected into the page
// ---------------------------------------------------------------------------

let bundlePromise: Promise<string> | undefined;

/** The core, bundled once per process and kept in memory, so there is no stale file on disk. */
function browserBundle(): Promise<string> {
  bundlePromise ??= build({
    entryPoints: [fileURLToPath(SOURCE_URLS.entry)],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    legalComments: 'none',
    logLevel: 'silent',
  }).then((result) => {
    const file = result.outputFiles[0];
    if (file === undefined) throw new AuditFailure('Could not bundle the audit code for the page.');
    return file.text;
  });
  return bundlePromise;
}

interface Sources {
  bundle: string;
  axe: string;
  runner: string;
}

async function loadSources(): Promise<Sources> {
  const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
  const [bundle, axe, runner] = await Promise.all([
    browserBundle(),
    readFile(axePath, 'utf8'),
    readFile(SOURCE_URLS.runner, 'utf8'),
  ]);
  return { bundle, axe, runner };
}

// ---------------------------------------------------------------------------
// The audit
// ---------------------------------------------------------------------------

function firstLine(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.split('\n')[0]?.trim() ?? text;
}

async function launch(): Promise<Browser> {
  try {
    // Playwright would exit with 130 on Ctrl+C. The CLI handles the signals itself (exit code 2).
    return await chromium.launch({
      headless: true,
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
    });
  } catch (error) {
    throw new AuditFailure(
      `Could not start Chromium (${firstLine(error)}). Install it with: npx playwright install chromium`,
    );
  }
}

/** The same trust boundary as the app, after the in-page source check: nonce and schema. */
function toReport(
  file: TargetFile,
  outcome: Extract<BrowserAuditOutcome, { ok: true }>,
  nonce: string,
  width: number,
): AuditedTarget {
  // The in-page host has already checked that the message came from the audit frame's window
  // (`event.source`). Window objects do not cross to Node, so the source check passes the same
  // sentinel on both sides here, and acceptMessage still checks the schema and the nonce.
  const frame = {};
  const accepted = acceptMessage({ source: frame, data: outcome.data }, frame, nonce);
  if (!accepted.ok) {
    throw new AuditFailure(
      accepted.error === 'RUNNER_ERROR'
        ? 'The audit failed inside the page.'
        : 'The page sent an answer that is not an audit result.',
    );
  }
  const { ghosts, shadows } = mapResults(accepted.value);
  return {
    name: file.name,
    report: buildReport({
      name: file.name,
      width,
      axeVersion: accepted.value.axeVersion,
      ghosts,
      shadows,
    }),
    sanitizedHtml: outcome.sanitizedHtml,
    sanitize: outcome.sanitizeReport,
  };
}

async function auditOne(
  context: BrowserContext,
  sources: Sources,
  file: TargetFile,
  width: number,
): Promise<AuditedTarget> {
  const page = await context.newPage();
  try {
    await page.setViewportSize({ width, height: FRAME_INITIAL_HEIGHT });
    await page.goto('about:blank');
    await page.addScriptTag({ content: sources.bundle });
    const nonce = randomBytes(NONCE_BYTES).toString('hex');
    const request: BrowserAuditRequest = {
      html: file.html,
      nonce,
      axeSource: sources.axe,
      runnerSource: sources.runner,
      width,
      timeoutMs: AUDIT_TIMEOUT_MS,
    };
    let guard: NodeJS.Timeout | undefined;
    const hung = new Promise<never>((_resolve, reject) => {
      guard = setTimeout(() => {
        reject(new AuditFailure(`The audit timed out after ${String(AUDIT_TIMEOUT_MS / 1000)} s.`));
      }, AUDIT_TIMEOUT_MS + HOST_GRACE_MS);
    });
    let outcome: BrowserAuditOutcome;
    try {
      outcome = await Promise.race([
        page.evaluate((r) => {
          const host = globalThis.__ghostHunt;
          if (host === undefined) throw new Error('The audit code is missing from the page.');
          return host.auditInPage(r);
        }, request),
        hung,
      ]);
    } finally {
      clearTimeout(guard);
    }
    if (!outcome.ok) throw new AuditFailure(outcome.message);
    return toReport(file, outcome, nonce, width);
  } finally {
    await page.close().catch(() => undefined);
  }
}

/**
 * Audits every file in one Chromium instance (R1.3). A file that cannot be audited is listed in
 * `failures` and the others still run, so the caller can show what finished and still exit 2.
 * The browser is closed in `finally`, and when `signal` aborts (Ctrl+C) the run stops.
 */
export async function auditFiles(
  files: readonly TargetFile[],
  width: number,
  signal?: AbortSignal,
): Promise<AuditRun> {
  const sources = await loadSources();
  const browser = await launch();
  const aborted = (): boolean => signal?.aborted === true;
  const onAbort = (): void => {
    void browser.close().catch(() => undefined);
  };
  signal?.addEventListener('abort', onAbort, { once: true });
  const run: AuditRun = { audited: [], failures: [] };
  try {
    const context = await browser.newContext({
      viewport: { width, height: FRAME_INITIAL_HEIGHT },
      serviceWorkers: 'block',
      acceptDownloads: false,
    });
    // R1.5: no network. The audit frame's CSP already blocks it; this stops anything else.
    await context.route(/^(https?|wss?|ftp):/i, (route) => route.abort());
    for (const file of files) {
      if (aborted()) throw new AuditFailure('Interrupted.');
      try {
        run.audited.push(await auditOne(context, sources, file, width));
      } catch (error) {
        if (aborted()) throw new AuditFailure('Interrupted.');
        run.failures.push({ name: file.name, message: firstLine(error) });
      }
    }
    return run;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await browser.close().catch(() => undefined);
  }
}
