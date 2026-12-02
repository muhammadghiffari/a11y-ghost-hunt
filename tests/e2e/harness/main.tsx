// E2E-only host for the audit frame (spec 01). It is built only when VITE_E2E_HARNESS=1.
// The `scenario` query parameter swaps the pieces under test: normal (the real pipeline),
// unsanitized (CSP and sandbox alone), probe (a nonce-carrying script that reports what the
// frame can reach), silent (a runner that never answers), forge (a runner that answers with a
// wrong nonce). `timeout` shortens the audit limit for the tests that do not measure it.
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AUDIT_TIMEOUT_MS, DEFAULT_WIDTH, WIDTHS } from '../../../src/core/constants';
import { sanitizeHtml, validateInput } from '../../../src/core/sanitize';
import { buildSrcdoc } from '../../../src/core/srcdoc';
import { AuditFrame } from '../../../src/ui/components/AuditFrame';
import type { Result } from '../../../src/core/types';
import { AXE_SOURCE, RUNNER_SOURCE } from '../../../src/ui/state/auditSources';
import { useAudit, type AuditError, type PreparedAudit } from '../../../src/ui/state/useAudit';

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

// Posts a well-formed result and a well-formed error, both with a nonce that is not this run's.
const FORGER = `(function(){var c=window.__GHOST_HUNT__;
var last=c.nonce.slice(-1);var wrong=c.nonce.slice(0,-1)+(last==='0'?'1':'0');
var payload={axeVersion:'forged',documentHeight:10,violations:[{id:'forged-rule',tags:[],help:'h',helpUrl:'u',nodes:[{target:['p'],html:'<p>',any:[],all:[],none:[],rect:null}]}],incomplete:[]};
parent.postMessage({source:'ghost-hunt-runner',nonce:wrong,type:'result',payload:payload},'*');
parent.postMessage({source:'ghost-hunt-runner',nonce:wrong,type:'error',message:'forged'},'*');})();`;

const params = new URLSearchParams(location.search);
const scenario = params.get('scenario') ?? 'normal';
const timeoutParam = params.get('timeout');

// Anything the frame posts that looks like a canary is recorded for the tests, from any source.
window.__canaries = [];
window.addEventListener('message', (e: MessageEvent<unknown>) => {
  const d = e.data;
  if (typeof d === 'object' && d !== null && 'canary' in d) window.__canaries.push(d);
});

type Prepare = (source: string, nonce: string) => Result<PreparedAudit, AuditError>;

function prepareFor(name: string): Prepare | undefined {
  const build = (html: string, nonce: string, runnerSource: string): string =>
    buildSrcdoc(html, { nonce, axeSource: AXE_SOURCE, runnerSource }, new DOMParser());
  // The sanitized scenarios keep the production rule: a page with no fixed point gets no srcdoc.
  const sanitized =
    (runnerSource: string): Prepare =>
    (source, nonce) => {
      const out = sanitizeHtml(source, new DOMParser());
      if (!out.ok) {
        return { ok: false, error: { code: 'NO_FIXED_POINT', message: out.error.message } };
      }
      return {
        ok: true,
        value: { srcDoc: build(out.value.html, nonce, runnerSource), sanitizeReport: null },
      };
    };
  switch (name) {
    case 'unsanitized':
      return (source, nonce) => ({
        ok: true,
        value: { srcDoc: build(source, nonce, RUNNER_SOURCE), sanitizeReport: null },
      });
    case 'probe':
      return sanitized(PROBE + RUNNER_SOURCE);
    case 'silent':
      return sanitized('');
    case 'forge':
      return sanitized(FORGER);
    default:
      return undefined;
  }
}

function Harness() {
  const [width, setWidth] = useState<number>(DEFAULT_WIDTH);
  const [text, setText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  // The Sanitizer's output for the last page, for the CLI parity test (spec 05, R6.5).
  const [sanitized, setSanitized] = useState('');
  const options = useMemo(
    () => ({
      prepare: prepareFor(scenario),
      timeoutMs: timeoutParam === null ? AUDIT_TIMEOUT_MS : Number(timeoutParam),
    }),
    [],
  );
  const audit = useAudit(width, options);

  const haunt = (): void => {
    const input = validateInput({ text });
    if (!input.ok) {
      setInputError(input.error.message);
      return;
    }
    setInputError(null);
    const clean = sanitizeHtml(input.value, new DOMParser());
    setSanitized(clean.ok ? clean.value.html : '');
    audit.run(input.value);
  };

  return (
    <>
      <label htmlFor="source">Page HTML</label>
      <textarea
        id="source"
        rows={4}
        cols={60}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <label htmlFor="width">Width</label>
      <select
        id="width"
        value={width}
        onChange={(e) => {
          setWidth(Number(e.target.value));
        }}
      >
        {WIDTHS.map((w) => (
          <option key={w} value={w}>
            {w}
          </option>
        ))}
      </select>
      <button id="haunt" type="button" disabled={audit.status === 'auditing'} onClick={haunt}>
        Haunt
      </button>
      {audit.status === 'error' && (
        <button id="retry" type="button" onClick={audit.rerun}>
          Retry
        </button>
      )}
      <p id="input-error" role="alert">
        {inputError}
      </p>
      <AuditFrame
        srcDoc={audit.srcDoc}
        runId={audit.runId}
        width={width}
        height={audit.frameHeight}
        frameRef={audit.frameRef}
        statusMessage={audit.statusMessage}
        errorMessage={audit.errorMessage}
      />
      <pre
        id="result"
        data-status={audit.status}
        data-run={audit.runId}
        data-error-code={audit.error?.code ?? ''}
      >
        {audit.payload === null ? '' : JSON.stringify(audit.payload)}
      </pre>
      <pre id="sanitized">{sanitized}</pre>
      <pre id="sanitize-report">
        {audit.sanitizeReport === null ? '' : JSON.stringify(audit.sanitizeReport)}
      </pre>
    </>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Harness />);
