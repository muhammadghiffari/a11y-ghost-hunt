import { useMemo } from 'react';
import { AXE_LIMITS } from '../copy';
import type { ExtensionCopy } from '../extension';
import { toPreviewModel } from '../previewModel';
import { RECORDED } from '../recorded';
import { RecordedFigure } from './RecordedFigure';
import { SectionHead } from './SectionHead';

export interface HauntSectionProps {
  copy: ExtensionCopy;
}

/** Section 2: what the extension does, in plain words, beside a recorded real audit. */
export function HauntSection(props: HauntSectionProps) {
  const model = useMemo(() => toPreviewModel(RECORDED), []);
  return (
    <section id="haunt" className="lp-section" aria-labelledby="haunt-title">
      <SectionHead id="haunt-title" title="Haunt any page">
        {props.copy.haunt.map((paragraph) => (
          <p key={paragraph} className="lp-lead">
            {paragraph}
          </p>
        ))}
      </SectionHead>
      <div className="lp-haunt">
        <div className="lp-haunt__text">
          <h3 className="lp-subhead">How it goes</h3>
          <ol className="lp-steps">
            {props.copy.steps.map((step) => (
              <li key={step} className="lp-steps__item">
                {step}
              </li>
            ))}
          </ol>
          <p className="lp-limits">{AXE_LIMITS}</p>
        </div>
        <RecordedFigure model={model} />
      </div>
    </section>
  );
}
