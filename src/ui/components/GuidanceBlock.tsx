import type { Ghost } from '../../core/types';
import { guidanceFor } from '../../exorcism/guidance';

export interface GuidanceBlockProps {
  ghost: Ghost;
  /** Why the ghost has no automatic fix, when it was downgraded (R1.3). */
  reason?: string | undefined;
  id?: string | undefined;
}

/** The rule page link only when axe gave an https URL; the payload crosses a trust boundary. */
function safeUrl(url: string): string | null {
  return /^https:\/\//i.test(url) ? url : null;
}

/**
 * Manual guidance (R4.1): the problem in plain words, how to fix it, axe's help with its link,
 * and the element's HTML.
 */
export function GuidanceBlock(props: GuidanceBlockProps) {
  const { ghost, reason } = props;
  const guidance = guidanceFor(ghost.ruleId, ghost.help, ghost.helpUrl);
  const url = safeUrl(guidance.helpUrl);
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
    </div>
  );
}
