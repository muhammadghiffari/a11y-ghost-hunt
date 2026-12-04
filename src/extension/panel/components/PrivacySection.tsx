import { useId } from 'react';
import { PERMISSIONS_INTRO, PRIVACY_STATEMENT } from '../../privacyText';

/**
 * "Privacy and permissions" for the side panel's footer (spec 07 R4.2, R6.3, R6.4). The text is
 * PRIVACY_STATEMENT, rendered as React text only. The heading stays outside the disclosure, so it
 * is in the heading outline whether the details are open or not (a heading inside <summary> can
 * lose its role). Not wired into PanelApp here: the panel's owner adds it to the footer.
 */
export function PrivacySection() {
  const headingId = useId();
  return (
    <section className="panel-text" aria-labelledby={headingId}>
      <h2 id={headingId}>Privacy and permissions</h2>
      <details>
        <summary>Read the statement</summary>
        <p>{PERMISSIONS_INTRO}</p>
        <ul>
          {PRIVACY_STATEMENT.permissions.map((permission) => (
            <li key={permission.name}>
              <code>{permission.name}</code>: {permission.why}.
            </li>
          ))}
        </ul>
        <ul>
          {PRIVACY_STATEMENT.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
