// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { REDACTION_MARK } from '../../../src/extension/constants';
import { redactHtml } from '../../../src/extension/content/audit';
import { htmlWithInjections } from '../../arbitraries';
import { SECRET_MARK, snippetWithSecrets } from '../../extensionArbitraries';

// The redaction checked by a real HTML parser (jsdom's parse5): whatever a browser would read
// out of a redacted snippet, in a template (any element allowed) or as a whole document, holds no
// value and no textarea text. This complements the secret check of Property 2, which runs in
// plain Node.

const XHTML = 'http://www.w3.org/1999/xhtml';

/** Every element, including those inside template contents. */
function elementsIn(root: ParentNode): Element[] {
  return Array.from(root.querySelectorAll('*')).flatMap((el) =>
    el instanceof HTMLTemplateElement ? [el, ...elementsIn(el.content)] : [el],
  );
}

function parsedElements(html: string): Element[] {
  const template = document.createElement('template');
  template.innerHTML = html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return [...elementsIn(template.content), ...elementsIn(doc)];
}

const anyHtml = fc.oneof(
  { weight: 3, arbitrary: snippetWithSecrets },
  { weight: 1, arbitrary: htmlWithInjections },
);

describe('redactHtml, read back by an HTML parser', () => {
  it('leaves no value and no textarea text that a parser can find, and is idempotent', () => {
    fc.assert(
      fc.property(anyHtml, (html) => {
        const out = redactHtml(html);
        expect(out).not.toContain(SECRET_MARK);
        expect(redactHtml(out)).toBe(out);
        for (const el of parsedElements(out)) {
          for (const name of el.getAttributeNames()) {
            if (name.toLowerCase() === 'value') {
              expect([REDACTION_MARK, '']).toContain(el.getAttribute(name));
            }
          }
          if (el.localName === 'textarea' && el.namespaceURI === XHTML) {
            expect(el.textContent).toBe(REDACTION_MARK);
          }
        }
      }),
    );
  }, 30_000);

  it('changes nothing in a snippet without "value" or "<textarea"', () => {
    fc.assert(
      fc.property(htmlWithInjections, (html) => {
        fc.pre(!/value/i.test(html) && !/<textarea/i.test(html));
        expect(redactHtml(html)).toBe(html);
      }),
    );
  });
});
