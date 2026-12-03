import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { RunnerPayloadSchema } from '../../../src/core/acceptMessage';
import { AXE_TAGS } from '../../../src/core/constants';
import { mapResults } from '../../../src/core/ghosts';
import type { RawCheck, Rect, RunnerPayload } from '../../../src/core/types';
import {
  EXT_FRAME_WAIT_MS,
  EXT_PING_WAIT_MS,
  OVERLAY_TAG,
  REDACTION_MARK,
} from '../../../src/extension/constants';
import {
  AXE_CONTEXT,
  AXE_RUN_OPTIONS,
  createBusyFlag,
  redactHtml,
  toRunnerPayload,
  type AxeLikeResults,
  type AxeLikeRule,
} from '../../../src/extension/content/audit';
import {
  axeLikeResults,
  measurePlaceholder,
  placeholderElement,
  SECRET_MARK,
} from '../../extensionArbitraries';
import { numRuns } from '../../numRuns';

const R = REDACTION_MARK;

describe('AXE_RUN_OPTIONS and AXE_CONTEXT (07-R2.2)', () => {
  it('runs the product tags, violations and incomplete, without preload, with element refs', () => {
    expect(AXE_RUN_OPTIONS).toEqual({
      runOnly: { type: 'tag', values: [...AXE_TAGS] },
      resultTypes: ['violations', 'incomplete'],
      preload: false,
      elementRef: true,
      pingWaitTime: EXT_PING_WAIT_MS,
      frameWaitTime: EXT_FRAME_WAIT_MS,
    });
  });

  it('leaves the Overlay out of the audit', () => {
    expect(AXE_CONTEXT).toEqual({ exclude: [OVERLAY_TAG] });
  });
});

describe('redactHtml (owner decision: value attributes and textarea text)', () => {
  it.each([
    // The owner's cases: password and hidden inputs, both quotes, uppercase names.
    ['<input type="password" value="hunter2">', `<input type="password" value="${R}">`],
    [
      '<input type="hidden" name="csrf" value="9f8e7d6c">',
      `<input type="hidden" name="csrf" value="${R}">`,
    ],
    ["<input type='hidden' value='tok-123'>", `<input type='hidden' value='${R}'>`],
    ['<INPUT TYPE="PASSWORD" VALUE="Hunter2">', `<INPUT TYPE="PASSWORD" VALUE="${R}">`],
    ['<input Value="a" vAlUe=\'b\'>', `<input Value="${R}" vAlUe='${R}'>`],
    // Unquoted, spaced, empty, adjacent and slash-separated values.
    ['<input value=hunter2 type=password>', `<input value=${R} type=password>`],
    ['<input value = "a b" >', `<input value = "${R}" >`],
    ['<input value=\n\t"x">', `<input value=\n\t"${R}">`],
    ['<input value="">', `<input value="${R}">`],
    ['<input a="1"value="x">', `<input a="1"value="${R}">`],
    ['<input/value="x"/>', `<input/value="${R}"/>`],
    // Any element with a value attribute.
    ['<option value="2">Two</option>', `<option value="${R}">Two</option>`],
    ['<li value="3">c</li>', `<li value="${R}">c</li>`],
    ['<button name="b" value="pay-42">Pay</button>', `<button name="b" value="${R}">Pay</button>`],
    // Textareas, with odd closing tags and markup inside.
    [
      '<textarea name="m">Dear Bob, my PIN is 1234</textarea>',
      `<textarea name="m">${R}</textarea>`,
    ],
    ['<TEXTAREA ROWS=3>Hi\nthere</TEXTAREA>', `<TEXTAREA ROWS=3>${R}</TEXTAREA>`],
    ['<textarea>a <b>bold</b> b</textarea >', `<textarea>${R}</textarea >`],
    ['<textarea title="a>b">x</textarea>', `<textarea title="a>b">${R}</textarea>`],
    ['<textarea></textarea>', `<textarea>${R}</textarea>`],
    ['<textarea value="v">t</textarea>', `<textarea value="${R}">${R}</textarea>`],
    ['<label>Note <textarea>t</textarea></label>', `<label>Note <textarea>${R}</textarea></label>`],
    // Cut snippets are redacted to their end.
    ['<input type="password" value="hunt', `<input type="password" value="${R}`],
    ["<input value='hunt", `<input value='${R}`],
    ['<textarea>Dear B', `<textarea>${R}`],
    // axe-core's cut form writes quotes inside values as they are.
    [
      '<input class="w-full" value="pa"ss" type="password">',
      `<input class="w-full" value="${R}" type="password">`,
    ],
    ['<input value="aaaaaaaaaaaaaaaaaaaa..." ...>', `<input value="${R}" ...>`],
  ])('%j', (html, expected) => {
    expect(redactHtml(html)).toBe(expected);
  });

  it.each([
    '<img src="a.png" alt="A loaf">',
    '<input type="text" name="email" placeholder="Your value">',
    '<input data-value="keep" aria-valuetext="keep" ng-value="keep" :value="keep">',
    '<input value>',
    '<input value=>',
    '<p>The value of x</p>',
    '<input name="textarea">',
    '<textareas>x</textareas>',
    '',
  ])('leaves %j as it is', (html) => {
    expect(redactHtml(html)).toBe(html);
  });

  it('is idempotent', () => {
    for (const html of [
      '<input value="a">',
      '<i title=\'x value="\' value="secret">',
      '<i value="a value=\'b" c=\'d">',
      '<textarea title="a value=\'b">S</textarea>\'>',
    ]) {
      const once = redactHtml(html);
      expect(redactHtml(once), html).toBe(once);
      expect(once).not.toContain('secret');
    }
  });

  it('also redacts a value that only looks like one, inside comments and other attributes', () => {
    expect(redactHtml('<!-- <input value="x"> -->')).toBe(`<!-- <input value="${R}"> -->`);
    expect(redactHtml('<img alt=\'say value="hi"\'>')).toBe(`<img alt='say value="${R}"'>`);
  });

  it('redacts a value a raw-text element could hide, whatever the parsing context', () => {
    // In <svg> the <style> content is markup; in HTML it is raw text. Both readings are redacted.
    const svg = redactHtml('<svg><style><a title="</style>" value="secret"></style></svg>');
    expect(svg).not.toContain('secret');
    const script = redactHtml('<script>a<b c="</script><input value=\'secret\'>"</script>');
    expect(script).not.toContain('secret');
  });
});

// --- toRunnerPayload, on hand-written results ---------------------------------------------

const img = placeholderElement(1, { x: 8, y: 120, width: 100, height: 40 });

const contrastCheck = {
  id: 'color-contrast',
  message: 'Element has insufficient color contrast of 2.8',
  data: {
    fgColor: '#999999',
    bgColor: '#ffffff',
    contrastRatio: 2.85,
    expectedContrastRatio: '4.5:1',
    fontSize: '12.0pt (16px)',
    fontWeight: 'normal',
    messageKey: null,
  },
  relatedNodes: [{ html: '<body>', element: img }],
};

const priceNode = {
  target: ['main > p.price'],
  html: '<p class="price" data-user="ada">Ada</p>',
  impact: 'serious' as const,
  failureSummary: 'Fix any of the following: low contrast',
  element: img,
  xpath: ['/html/body/main/p'],
  any: [contrastCheck],
  all: [],
  none: [],
};

const contrastRule = {
  id: 'color-contrast',
  impact: 'serious' as const,
  tags: ['wcag2aa', 'wcag143'],
  description: 'extra rule key',
  help: 'Elements must meet minimum color contrast ratio thresholds',
  helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/color-contrast',
  nodes: [priceNode],
};

const frameNode = {
  target: ['iframe'],
  html: '<iframe src="https://ads.example/x?uid=1"></iframe>',
  impact: 'critical' as const,
  any: [{ id: 'frame-tested', message: 'Unable to inject axe-core', data: { a: 1 } }],
  all: [],
  none: [],
};

const frameRule = {
  id: 'frame-tested',
  impact: 'critical' as const,
  tags: ['best-practice'],
  help: 'Frames should be tested with axe-core',
  helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/frame-tested',
  nodes: [frameNode],
};

const results = {
  axeVersion: '4.14.1',
  documentHeight: 1800,
  url: 'https://example.com/account?session=abc',
  violations: [contrastRule],
  incomplete: [frameRule],
  passes: [{ id: 'html-has-lang' }],
};

/** The rect a node gets when its element measures as `rect`. */
function rectFor(rect: Rect | null): Rect | null | undefined {
  const node = { ...priceNode, element: placeholderElement(2, rect) };
  const input = { ...results, violations: [{ ...contrastRule, nodes: [node] }] };
  return toRunnerPayload(input, measurePlaceholder).payload.violations[0]?.nodes[0]?.rect;
}

describe('toRunnerPayload (07-R2.3)', () => {
  it('copies only the fields the Report needs', () => {
    const { payload, elements } = toRunnerPayload(results, measurePlaceholder);
    expect(payload).toStrictEqual({
      axeVersion: '4.14.1',
      documentHeight: 1800,
      violations: [
        {
          id: 'color-contrast',
          impact: 'serious',
          tags: ['wcag2aa', 'wcag143'],
          help: 'Elements must meet minimum color contrast ratio thresholds',
          helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/color-contrast',
          nodes: [
            {
              target: ['main > p.price'],
              html: '<p class="price" data-user="ada">Ada</p>',
              impact: 'serious',
              failureSummary: 'Fix any of the following: low contrast',
              any: [
                {
                  id: 'color-contrast',
                  data: {
                    fgColor: '#999999',
                    bgColor: '#ffffff',
                    contrastRatio: 2.85,
                    expectedContrastRatio: '4.5:1',
                  },
                },
              ],
              all: [],
              none: [],
              rect: { x: 8, y: 120, width: 100, height: 40 },
            },
          ],
        },
      ],
      incomplete: [
        {
          id: 'frame-tested',
          impact: 'critical',
          tags: ['best-practice'],
          help: 'Frames should be tested with axe-core',
          helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/frame-tested',
          nodes: [
            {
              target: ['iframe'],
              html: '<iframe src="https://ads.example/x?uid=1"></iframe>',
              impact: 'critical',
              any: [{ id: 'frame-tested', message: 'Unable to inject axe-core' }],
              all: [],
              none: [],
              rect: null,
            },
          ],
        },
      ],
    });
    expect([...elements]).toEqual([['color-contrast::main > p.price', img]]);
  });

  it('redacts values and textarea text in every snippet, violations and Shadows', () => {
    const input = {
      ...results,
      violations: [
        {
          ...contrastRule,
          id: 'label',
          nodes: [{ ...priceNode, html: '<input value="ada@x.test">' }],
        },
      ],
      incomplete: [
        { ...frameRule, nodes: [{ ...frameNode, html: '<textarea>Dear Bob</textarea>' }] },
      ],
    };
    const { payload } = toRunnerPayload(input, measurePlaceholder);
    expect(payload.violations[0]?.nodes[0]?.html).toBe(`<input value="${R}">`);
    expect(payload.incomplete[0]?.nodes[0]?.html).toBe(`<textarea>${R}</textarea>`);
  });

  it('gives a rect that passes the runner schema, or null', () => {
    expect(rectFor({ x: Number.NaN, y: 0, width: 1, height: 1 })).toBeNull();
    expect(rectFor({ x: 0, y: Number.POSITIVE_INFINITY, width: 1, height: 1 })).toBeNull();
    expect(Object.is(rectFor({ x: -0, y: -0, width: 0, height: 0 })?.x, 0)).toBe(true);
    expect(rectFor(null)).toBeNull();
  });

  it('measures only nodes with an element, and maps only violations', () => {
    const seen: Element[] = [];
    const counting = (el: Element): Rect | null => {
      seen.push(el);
      return measurePlaceholder(el);
    };
    const inFrame = { ...priceNode, element: undefined, target: [['iframe', 'p']] };
    const input = {
      ...results,
      violations: [{ ...contrastRule, nodes: [inFrame, priceNode] }],
      incomplete: [
        { ...frameRule, nodes: [{ ...frameNode, element: placeholderElement(3, null) }] },
      ],
    };
    const { payload, elements } = toRunnerPayload(input, counting);
    expect(seen).toHaveLength(2);
    expect(payload.violations[0]?.nodes[0]?.rect).toBeNull();
    expect([...elements.keys()]).toEqual(['color-contrast::main > p.price']);
  });

  it('writes a document height that is not finite, or negative, as 0', () => {
    for (const documentHeight of [Number.NaN, -1, Number.POSITIVE_INFINITY, -0]) {
      const { payload } = toRunnerPayload({ ...results, documentHeight }, measurePlaceholder);
      expect(Object.is(payload.documentHeight, 0)).toBe(true);
    }
  });
});

// --- Properties ---------------------------------------------------------------------------

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const CONTRAST_FIELDS = ['fgColor', 'bgColor', 'contrastRatio', 'expectedContrastRatio'];

/**
 * The full results as runner.js would post them: every key kept, each rect measured. The
 * snippets are redacted, by the owner's decision, so the comparison is "everything but the
 * redacted text". Cast because axe-like arrays are readonly; mapResults only reads them.
 */
function fullPayload(results: AxeLikeResults): RunnerPayload {
  const rule = (r: AxeLikeRule) => ({
    ...r,
    nodes: r.nodes.map((n) => ({
      ...n,
      html: redactHtml(n.html),
      rect: n.element === undefined || n.element === null ? null : measurePlaceholder(n.element),
    })),
  });
  const full = {
    ...results,
    violations: results.violations.map(rule),
    incomplete: results.incomplete.map(rule),
  };
  return full as unknown as RunnerPayload;
}

/** `measure` gone wrong: what a detached or odd element could report. */
const brokenMeasure = fc.constantFrom(
  (): Rect => ({ x: Number.NaN, y: 0, width: 1, height: 1 }),
  (): Rect => ({ x: 0, y: Number.POSITIVE_INFINITY, width: 1, height: 1 }),
  (): Rect => ({ x: -0, y: -0, width: -0, height: 0 }),
  (el: Element): Rect | null => measurePlaceholder(el),
);

function everyCheck(
  payload: RunnerPayload,
): Array<{ kind: 'violation' | 'incomplete'; check: RawCheck }> {
  const of = (kind: 'violation' | 'incomplete', rules: RunnerPayload['violations']) =>
    rules.flatMap((r) =>
      r.nodes.flatMap((n) => [...n.any, ...n.all, ...n.none].map((check) => ({ kind, check }))),
    );
  return [...of('violation', payload.violations), ...of('incomplete', payload.incomplete)];
}

describe('toRunnerPayload: properties', () => {
  it('Property 2: The payload carries only what the Report needs', () => {
    // Feature: 07-browser-extension, Property 2
    // Validates: Requirements 2.3, 6.2
    // Extended with the owner's privacy decision (2026-12-03): no value attribute's value and no
    // textarea text from any snippet survives (axeLikeResults plants them as secrets).
    fc.assert(
      fc.property(axeLikeResults, fc.option(brokenMeasure, { freq: 4 }), (results, broken) => {
        const measure = broken ?? measurePlaceholder;
        const { payload } = toRunnerPayload(results, measure);

        // It passes the schema, and no key outside it: zod drops unknown keys, so parsing
        // the payload must give the payload back unchanged.
        const parsed = RunnerPayloadSchema.safeParse(payload);
        expect(parsed.success).toBe(true);
        expect(parsed.data).toStrictEqual(payload);
        // It survives the port's JSON round trip unchanged (-0, NaN and undefined included).
        expect(json(payload)).toStrictEqual(payload);

        for (const { kind, check } of everyCheck(payload)) {
          if (check.data !== undefined) {
            expect(check.id).toBe('color-contrast');
            const keys = Object.keys(check.data as object);
            expect(keys.length).toBeGreaterThan(0);
            for (const key of keys) expect(CONTRAST_FIELDS).toContain(key);
          }
          if (kind === 'violation') expect(check).not.toHaveProperty('message');
        }

        for (const rule of [...payload.violations, ...payload.incomplete]) {
          for (const node of rule.nodes) expect(node.html).not.toContain(SECRET_MARK);
        }

        // The panel's mapResults sees the same ghosts and Shadows as from the full results.
        if (broken === null) {
          expect(json(mapResults(json(payload)))).toStrictEqual(
            json(mapResults(fullPayload(results))),
          );
        }
      }),
      { numRuns: numRuns(1000) },
    );
  }, 30_000);

  it('Property 4: Ghost ids agree between the page and the panel', () => {
    // Feature: 07-browser-extension, Property 4
    // Validates: Requirements 2.5, 3.6
    fc.assert(
      fc.property(axeLikeResults, (results) => {
        const { payload, elements } = toRunnerPayload(results, measurePlaceholder);
        // What the panel lists, from the payload as it arrives over the port.
        const listed = new Set(mapResults(json(payload)).ghosts.map((g) => g.id));
        for (const id of elements.keys()) expect(listed.has(id)).toBe(true);

        // Exactly the violation nodes with an element: for each, the id the panel gives that
        // node on its own, with that node's element (the first one for a repeated id).
        const expected = new Map<string, Element>();
        for (const rule of results.violations) {
          for (const node of rule.nodes) {
            if (node.element === undefined || node.element === null) continue;
            const alone = { ...results, violations: [{ ...rule, nodes: [node] }], incomplete: [] };
            const ghosts = mapResults(
              json(toRunnerPayload(alone, measurePlaceholder).payload),
            ).ghosts;
            expect(ghosts).toHaveLength(1);
            const id = ghosts[0]?.id ?? '';
            if (!expected.has(id)) expected.set(id, node.element);
          }
        }
        expect(new Set(elements.keys())).toEqual(new Set(expected.keys()));
        for (const [id, element] of expected) expect(elements.get(id)).toBe(element);
      }),
    );
  });
});

describe('createBusyFlag (07-R2.6)', () => {
  it('answers BUSY while a task runs, and runs again once it settles', async () => {
    const flag = createBusyFlag();
    let finish: (value: string) => void = () => undefined;
    const first = flag.run(() => new Promise<string>((resolve) => (finish = resolve)));
    expect(flag.busy).toBe(true);
    await expect(flag.run(() => Promise.resolve('second'))).resolves.toEqual({
      ok: false,
      error: 'BUSY',
    });
    finish('first');
    await expect(first).resolves.toEqual({ ok: true, value: 'first' });
    expect(flag.busy).toBe(false);
    await expect(flag.run(() => Promise.resolve('third'))).resolves.toEqual({
      ok: true,
      value: 'third',
    });
  });

  it('clears the flag when the task rejects or throws, and passes the failure on', async () => {
    const flag = createBusyFlag();
    await expect(flag.run(() => Promise.reject(new Error('axe failed')))).rejects.toThrow(
      'axe failed',
    );
    expect(flag.busy).toBe(false);
    await expect(
      flag.run(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
    expect(flag.busy).toBe(false);
  });
});
