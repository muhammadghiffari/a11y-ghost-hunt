import { readFileSync } from 'node:fs';
import { expect, type Page, type Request } from '@playwright/test';
import type { RunnerPayload } from '../../src/core/types';

// Must match BASE in playwright.config.ts (the production base path).
export const HARNESS_PATH = '/a11y-ghost-hunt/tests/e2e/harness/';

export function readFixture(name: string): string {
  return readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
}

export interface RequestLog {
  /** Every URL the page asked for, including ones the browser blocked. */
  all: () => string[];
  /** URLs the browser refused to load because of a Content Security Policy. */
  cspBlocked: () => string[];
  /** Network requests to another origin that were not stopped by a CSP. Must stay empty. */
  foreign: () => string[];
}

/**
 * Records every request the page makes. A request that Chromium blocks for a CSP violation
 * still shows up in Playwright's `request` event but fails with `csp` and never reaches the
 * network (checked against a live server), so it is listed apart from real attempts.
 * Real cross-origin attempts are aborted here so a failing run never touches the internet.
 */
export async function recordRequests(page: Page, baseURL: string): Promise<RequestLog> {
  const requests: Request[] = [];
  const isNetwork = (url: string): boolean => /^(https?|wss?):/i.test(url);
  const appOrigin = new URL(baseURL).origin;
  page.on('request', (request) => requests.push(request));
  await page.route(
    (url) => isNetwork(url.href) && url.origin !== appOrigin,
    (route) => route.abort(),
  );
  const blocked = (r: Request): boolean => r.failure()?.errorText === 'csp';
  return {
    all: () => requests.map((r) => r.url()),
    cspBlocked: () => requests.filter(blocked).map((r) => r.url()),
    foreign: () =>
      requests
        .filter((r) => isNetwork(r.url()) && new URL(r.url()).origin !== appOrigin && !blocked(r))
        .map((r) => r.url()),
  };
}

/** Installs observers (before any page script) that log every change to the parent app. */
export async function watchApp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log: string[] = [];
    Object.defineProperty(window, '__mutations', { value: log });
    document.addEventListener('DOMContentLoaded', () => {
      const observer = new MutationObserver((records) => {
        for (const r of records)
          log.push(`${r.type}:${r.attributeName ?? ''}:${(r.target as Element).nodeName}`);
      });
      observer.observe(document.documentElement, { attributes: true });
      observer.observe(document.head, {
        attributes: true,
        childList: true,
        subtree: true,
        characterData: true,
      });
      observer.observe(document.body, { attributes: true, childList: true });
      const sentinel = document.getElementById('sentinel');
      if (sentinel)
        observer.observe(sentinel, {
          attributes: true,
          childList: true,
          subtree: true,
          characterData: true,
        });
    });
  });
}

export interface AppState {
  windowName: string;
  localStorage: string;
  sessionStorage: string;
  cookie: string;
  sentinel: string;
  head: string;
  mutations: string[];
  canaries: unknown[];
}

export async function appState(page: Page): Promise<AppState> {
  return page.evaluate(() => ({
    windowName: window.name,
    localStorage: JSON.stringify(Object.entries(localStorage)),
    sessionStorage: JSON.stringify(Object.entries(sessionStorage)),
    cookie: document.cookie,
    sentinel: document.getElementById('sentinel')?.outerHTML ?? '',
    head: document.head.outerHTML,
    mutations: [...(window as unknown as { __mutations: string[] }).__mutations],
    canaries: [...(window as unknown as { __canaries: unknown[] }).__canaries],
  }));
}

export async function openHarness(page: Page, query = ''): Promise<void> {
  await watchApp(page);
  await page.goto(`${HARNESS_PATH}${query}`);
  await expect(page.locator('#haunt')).toBeEnabled();
}

export async function hauntHtml(page: Page, html: string): Promise<void> {
  await page.locator('#source').fill(html);
  await page.locator('#haunt').click();
}

export async function readResult(page: Page): Promise<RunnerPayload> {
  await expect(page.locator('#result')).toHaveAttribute('data-status', 'done', { timeout: 15_000 });
  return JSON.parse((await page.locator('#result').textContent()) ?? 'null') as RunnerPayload;
}
