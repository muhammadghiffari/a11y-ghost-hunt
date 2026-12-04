import type { Ghost } from '../../core/types';
import { GUIDE_AXE_VERSION, guideFor, type VerifyMethod } from '../../exorcism/guidanceDetail';
import { sourceProblem, type SourceKind } from '../../exorcism/guidanceSources';

export interface GuidanceBlockProps {
  ghost: Ghost;
  /** Why the ghost has no automatic fix, when it was downgraded (R1.3). */
  reason?: string | undefined;
  id?: string | undefined;
}

/** The text shown for a rule without a detailed guide (R4.3). */
export const NO_DETAIL_TEXT = 'A detailed guide for this rule is not written yet.';

const METHOD_LABEL: Readonly<Record<VerifyMethod, string>> = {
  keyboard: 'Keyboard',
  'screen-reader': 'Screen reader',
  zoom: 'Zoom',
  visual: 'Look',
};

const KIND_LABEL: Readonly<Record<SourceKind, string>> = {
  'w3c-understanding': 'W3C Understanding WCAG 2.2',
  'w3c-technique': 'W3C technique',
  apg: 'W3C ARIA Authoring Practices',
  axe: 'axe-core rule',
  mdn: 'MDN',
};

/** The rule page link only when axe gave an https URL; the payload crosses a trust boundary. */
function safeUrl(url: string): string | null {
  return /^https:\/\//i.test(url) ? url : null;
}

/**
 * Manual guidance (R4.1): the problem in plain words, how to fix it, axe's help with its link,
 * and the element's HTML. Then the detailed guide when one is written (R4.3): summary, who is
 * affected and the criteria, then Steps, Examples, Verify and Sources, each a native `details`
 * so keyboard and screen reader users can skip what they do not need.
 */
export function GuidanceBlock(props: GuidanceBlockProps) {
  const { ghost, reason } = props;
  const { short: guidance, detail } = guideFor(ghost.ruleId, ghost.help, ghost.helpUrl);
  const url = safeUrl(guidance.helpUrl);
  const shared = detail !== null && detail.rules.length > 1;
  return (
    <div className="guidance" id={props.id}>
      {reason !== undefined && (
        <p className="guidance__reason">
          <strong>No automatic fix.</strong> {reason}
        </p>
      )}
      <dl className="facts">
        <dt>What is wrong</dt>
        <dd>{guidance.why}</dd>
        <dt>How to fix it</dt>
        <dd>{guidance.how}</dd>
        <dt>axe rule</dt>
        <dd>
          {url === null ? (
            guidance.help
          ) : (
            <a href={url}>{guidance.help === '' ? ghost.ruleId : guidance.help} (rule page)</a>
          )}
        </dd>
        <dt>HTML</dt>
        <dd>
          <code className="snippet">{ghost.html}</code>
        </dd>
      </dl>
      {detail === null ? (
        <p className="guide__none">{NO_DETAIL_TEXT}</p>
      ) : (
        <div className="guide">
          <p className="guide__summary">{detail.summary}</p>
          <p>
            <strong>Who is affected.</strong> {detail.affected}
          </p>
          {detail.criteria.length === 0 ? (
            <p>
              <strong>WCAG 2.2.</strong> axe lists this rule as a best practice, not under a WCAG
              2.2 success criterion.
            </p>
          ) : (
            <div>
              <p>
                <strong>WCAG 2.2 success criteria</strong>
              </p>
              <ul className="guide__list">
                {detail.criteria.map((c) => {
                  const text = `${c.id} ${c.name} (Level ${c.level})`;
                  const ok =
                    sourceProblem({
                      title: c.name,
                      url: c.understandingUrl,
                      kind: 'w3c-understanding',
                    }) === null;
                  return <li key={c.id}>{ok ? <a href={c.understandingUrl}>{text}</a> : text}</li>;
                })}
              </ul>
            </div>
          )}
          <details className="guide__section">
            <summary>
              Steps to fix<span className="visually-hidden"> {ghost.ruleId}</span>
            </summary>
            <ol className="guide__list">
              {detail.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p>
              <strong>Common mistakes</strong>
            </p>
            <ul className="guide__list">
              {detail.mistakes.map((mistake) => (
                <li key={mistake}>{mistake}</li>
              ))}
            </ul>
          </details>
          <details className="guide__section">
            <summary>
              Examples<span className="visually-hidden"> for {ghost.ruleId}</span>
            </summary>
            <p className="guide__note">
              Each incorrect example is reported by axe-core {GUIDE_AXE_VERSION} under its rule, and
              each correct one passes it.
            </p>
            {detail.examples.map((example, index) => (
              <div className="guide__example" key={`${example.ruleId}-${String(index)}`}>
                <p className="guide__example-label">
                  Incorrect{shared ? ` (${example.ruleId})` : ''}
                </p>
                <pre className="snippet guide__code">
                  <code>{example.bad.markup}</code>
                </pre>
                <p>{example.bad.why}</p>
                <p className="guide__example-label">
                  Correct{shared ? ` (${example.ruleId})` : ''}
                </p>
                <pre className="snippet guide__code">
                  <code>{example.good.markup}</code>
                </pre>
                <p>{example.good.why}</p>
              </div>
            ))}
          </details>
          <details className="guide__section">
            <summary>
              Verify by hand<span className="visually-hidden"> {ghost.ruleId}</span>
            </summary>
            <p>{detail.automationLimit}</p>
            <ul className="guide__list">
              {detail.verify.map((step) => (
                <li key={step.text}>
                  <strong>{METHOD_LABEL[step.method]}:</strong> {step.text}
                </li>
              ))}
            </ul>
          </details>
          <details className="guide__section">
            <summary>
              Sources<span className="visually-hidden"> for {ghost.ruleId}</span>
            </summary>
            <ul className="guide__list">
              {detail.sources
                .filter((source) => sourceProblem(source) === null)
                .map((source) => (
                  <li key={source.url}>
                    <a href={source.url}>{source.title}</a>{' '}
                    <span className="guide__kind">({KIND_LABEL[source.kind]})</span>
                  </li>
                ))}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}
