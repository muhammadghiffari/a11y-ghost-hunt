import { ExternalLink, FileArchive, FolderOpen, Puzzle, ToggleRight } from 'lucide-react';
import { ICON_PROPS } from '../../ui/iconProps';
import { CUTOUTS, artUrl } from '../art';
import { INSTALL_STEPS, PERMISSIONS, type ExtensionCopy } from '../extension';
import { demoHref } from '../links';
import { SectionHead } from './SectionHead';

export interface InstallSectionProps {
  copy: ExtensionCopy;
}

/** One picture per install step, in INSTALL_STEPS order; decorative beside each step's title. */
const STEP_ICONS = [FileArchive, Puzzle, ToggleRight, FolderOpen] as const;

/**
 * Section 6, the reference's extension section: what the extension does and the download on the
 * left, its four install steps on the right, then what it may do and what it never does. The
 * extension comes first; after it, one line offers the web app as the demo that needs no install
 * (R11.1). Every sentence comes from the one extensionStatus constant (extension.ts), so while it
 * is 'planned' nothing here says the extension is available, and the button is the Releases page,
 * labelled as coming. There is no download built in the page: the button is a link to GitHub.
 */
export function InstallSection({ copy }: InstallSectionProps) {
  return (
    <section id="install" className="lp-section lp-install" aria-labelledby="install-title">
      <div className="lp-install__intro">
        <SectionHead id="install-title" eyebrow={copy.eyebrow} title="Install the extension">
          <p className="lp-lead lp-status">{copy.status}</p>
          {copy.haunt.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </SectionHead>
        <h3 className="lp-subhead">How it goes</h3>
        <ol className="lp-steps lp-steps--plain">
          {copy.steps.map((step) => (
            <li key={step} className="lp-steps__item">
              {step}
            </li>
          ))}
        </ol>
        <div className="lp-download">
          <img
            className="lp-download__lantern"
            src={artUrl(CUTOUTS.pumpkin.file)}
            width={CUTOUTS.pumpkin.width}
            height={CUTOUTS.pumpkin.height}
            alt=""
            loading="lazy"
            decoding="async"
          />
          <div className="lp-download__text">
            <a className="button button--primary" href={copy.download.href}>
              {copy.download.label}
              <ExternalLink {...ICON_PROPS} />
            </a>
            <p className="caption lp-download__note">{copy.download.note}</p>
          </div>
        </div>
        <p className="lp-install__demo">
          {copy.demo.lead} <a href={demoHref()}>{copy.demo.label}</a>
        </p>
      </div>
      <div className="lp-install__steps">
        <h3 className="lp-subhead">Four steps</h3>
        <p>{copy.installLead}</p>
        <ol className="lp-steps lp-steps--install">
          {INSTALL_STEPS.map((step, index) => {
            const Icon = STEP_ICONS[index];
            return (
              <li key={step.title} className="lp-steps__item">
                <span className="lp-steps__title">
                  {Icon !== undefined && <Icon {...ICON_PROPS} className="lp-steps__icon" />}
                  {step.title}
                </span>
                <span className="lp-steps__text">
                  {step.text}
                  {step.code !== undefined && (
                    <>
                      {' '}
                      <code>{step.code}</code>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="lp-install__trust">
        <div>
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
        </div>
        <div>
          <h3 className="lp-subhead">Privacy</h3>
          <p>{copy.privacy}</p>
        </div>
      </div>
    </section>
  );
}
