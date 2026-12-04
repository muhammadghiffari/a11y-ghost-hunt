import { useId } from 'react';
import { LIMITS } from '../../limitsText';

/**
 * "What Ghost Hunt can't do" for the side panel's footer (spec 07 R4.2, R9.1): every line of
 * LIMITS, as React text only. Built like PrivacySection: the heading outside, the list in a
 * disclosure. PanelApp renders it in the panel's footer, after PrivacySection.
 */
export function LimitsSection() {
  const headingId = useId();
  return (
    <section className="panel-text" aria-labelledby={headingId}>
      <h2 id={headingId}>What Ghost Hunt can't do</h2>
      <details>
        <summary>Read the limits</summary>
        <ul>
          {LIMITS.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
