import { INSTALL_STEPS, PERMISSIONS, type ExtensionCopy } from '../extension';
import { SectionHead } from './SectionHead';

export interface InstallSectionProps {
  copy: ExtensionCopy;
}

/**
 * Section 5: how the extension is installed, what it may do and what it never does. Every
 * sentence comes from the one extensionStatus constant, so while it is 'planned' nothing here
 * says the extension is available, and the button is the Releases page, labelled as coming.
 */
export function InstallSection({ copy }: InstallSectionProps) {
  return (
    <section id="install" className="lp-section" aria-labelledby="install-title">
      <SectionHead id="install-title" title="Install the extension">
        <p className="lp-lead lp-status">{copy.status}</p>
      </SectionHead>
      <div className="lp-install">
        <div className="lp-install__steps">
          <h3 className="lp-subhead">Four steps</h3>
          <p>{copy.installLead}</p>
          <ol className="lp-steps">
            {INSTALL_STEPS.map((step) => (
              <li key={step.text} className="lp-steps__item">
                {step.text}
                {step.code !== undefined && (
                  <>
                    {' '}
                    <code>{step.code}</code>
                  </>
                )}
              </li>
            ))}
          </ol>
          <div className="lp-download">
            <span className="lp-download__candle" aria-hidden="true" />
            <div className="lp-download__text">
              <a className="button button--primary" href={copy.download.href}>
                {copy.download.label}
              </a>
              <p className="caption lp-download__note">{copy.download.note}</p>
            </div>
          </div>
        </div>
        <div className="lp-install__trust">
          <h3 className="lp-subhead">Permissions</h3>
          <p>{copy.permissionsLead}</p>
          <dl className="lp-permissions">
            {PERMISSIONS.map((permission) => (
              <div key={permission.name} className="lp-permissions__item">
                <dt>
                  <code>{permission.name}</code>
                </dt>
                <dd>{permission.why}</dd>
              </div>
            ))}
          </dl>
          <h3 className="lp-subhead">Privacy</h3>
          <p>{copy.privacy}</p>
        </div>
      </div>
    </section>
  );
}
