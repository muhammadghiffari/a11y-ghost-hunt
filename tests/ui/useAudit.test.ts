// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { defaultPrepare } from '../../src/ui/state/useAudit';

const NONCE = '0123456789abcdef0123456789abcdef';

describe('defaultPrepare (R1.6, R2.1)', () => {
  it('builds no srcdoc for a page with no fixed point and says why', () => {
    const out = defaultPrepare('<plaintext>hi', NONCE);
    expect(out).toEqual({
      ok: false,
      error: { code: 'NO_FIXED_POINT', message: 'This page cannot be audited safely.' },
    });
  });

  it('builds the srcdoc and keeps the sanitize report for an ordinary page', () => {
    const out = defaultPrepare('<p onclick="x">hi</p>', NONCE);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.value.srcDoc).toContain(`script-src 'nonce-${NONCE}'`);
    expect(out.value.sanitizeReport?.removed.eventHandler).toBe(1);
  });
});
