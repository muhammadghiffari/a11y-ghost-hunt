// SPIKE host (spec 01 task 6.0). Task 8.2 replaces it with a React host built on useAudit/AuditFrame.
import axeSource from 'axe-core/axe.min.js?raw';
import runnerSource from '../../../src/runner/runner.js?raw';
import {
  AUDIT_TIMEOUT_MS,
  FRAME_INITIAL_HEIGHT,
  SANDBOX_ATTRIBUTE,
} from '../../../src/core/constants';
import { sanitizeHtml } from '../../../src/core/sanitize';
import { buildSrcdoc } from '../../../src/core/srcdoc';

declare global {
  interface Window {
    __canaries: unknown[];
  }
}

const PROBE = `(function(){var r={};
try{void parent.document.body;r.parentDocument='readable'}catch(e){r.parentDocument='threw'}
try{void localStorage.length;r.localStorage='readable'}catch(e){r.localStorage='threw'}
try{void document.cookie;r.cookie='readable'}catch(e){r.cookie='threw'}
try{parent.name='probe-write';r.parentName='writable'}catch(e){r.parentName='threw'}
parent.postMessage({canary:'probe-control',probe:r},'*');})();`;

const params = new URLSearchParams(location.search);
const scenario = params.get('scenario') ?? 'normal';
const timeoutMs = Number(params.get('timeout') ?? AUDIT_TIMEOUT_MS);

window.__canaries = [];
window.addEventListener('message', (e: MessageEvent<unknown>) => {
  const d = e.data;
  if (typeof d === 'object' && d !== null && 'canary' in d) window.__canaries.push(d);
});

const root = document.getElementById('root') as HTMLElement;
root.innerHTML = `
  <label for="source">Page HTML</label>
  <textarea id="source" rows="4" cols="60"></textarea>
  <button id="haunt" type="button">Haunt</button>
  <p id="status" role="status" aria-live="polite"></p>
  <pre id="result" data-status="idle"></pre>`;
const source = document.getElementById('source') as HTMLTextAreaElement;
const haunt = document.getElementById('haunt') as HTMLButtonElement;
const status = document.getElementById('status') as HTMLElement;
const result = document.getElementById('result') as HTMLElement;

haunt.addEventListener('click', () => {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const parser = new DOMParser();
  const html = scenario === 'unsanitized' ? source.value : sanitizeHtml(source.value, parser).html;
  const srcdoc = buildSrcdoc(
    html,
    { nonce, axeSource, runnerSource: scenario === 'probe' ? PROBE + runnerSource : runnerSource },
    parser,
  );
  const frame = document.createElement('iframe');
  frame.title = 'Audited page';
  frame.setAttribute('sandbox', SANDBOX_ATTRIBUTE);
  frame.style.width = '1280px';
  frame.style.height = `${String(FRAME_INITIAL_HEIGHT)}px`;
  status.textContent = 'Auditing...';
  result.dataset['status'] = 'auditing';
  const timer = window.setTimeout(() => {
    window.removeEventListener('message', onMessage);
    status.textContent = 'The audit timed out.';
    result.dataset['status'] = 'timeout';
  }, timeoutMs);
  function onMessage(e: MessageEvent<unknown>): void {
    const d = e.data as {
      source?: string;
      nonce?: string;
      type?: string;
      payload?: unknown;
    } | null;
    if (e.source !== frame.contentWindow || d?.source !== 'ghost-hunt-runner' || d.nonce !== nonce)
      return;
    window.clearTimeout(timer);
    window.removeEventListener('message', onMessage);
    result.textContent = JSON.stringify(d.payload);
    result.dataset['status'] = d.type === 'result' ? 'done' : 'error';
    status.textContent = 'Done.';
  }
  window.addEventListener('message', onMessage);
  frame.srcdoc = srcdoc;
  root.appendChild(frame);
});
