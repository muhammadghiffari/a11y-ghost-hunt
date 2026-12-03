import { useMemo } from 'react';
import { AXE_LIMITS } from '../copy';
import { toPreviewModel } from '../previewModel';
import { RECORDED } from '../recorded';
import { RecordedFigure } from './RecordedFigure';
import { RecordedResults } from './RecordedResults';
import { SectionHead } from './SectionHead';

/**
 * Section 5, "Haunt a page": the reference's pasted-HTML auditor becomes the recorded Cursed
 * Bakery audit, the page on one side and its results on the other, with a link into the demo,
 * where the audit runs for real. This page itself never runs axe-core.
 */
export function HauntSection() {
  const model = useMemo(() => toPreviewModel(RECORDED), []);
  return (
    <section id="haunt" className="lp-section lp-haunt" aria-labelledby="haunt-title">
      <SectionHead id="haunt-title" eyebrow="The tool, recorded" title="Haunt a page">
        <p className="lp-lead">
          A real audit of the Cursed Bakery demo, recorded with the tool’s own pipeline: each marker
          sits where axe-core found the problem. This page does not run axe-core. The demo does, in
          your browser, on the three demo pages or on HTML you paste.
        </p>
      </SectionHead>
      <div className="lp-auditor">
        <div className="lp-auditor__page">
          <RecordedFigure model={model} />
        </div>
        <div className="lp-auditor__results">
          <RecordedResults model={model} />
        </div>
      </div>
      <p className="lp-limits">{AXE_LIMITS}</p>
    </section>
  );
}
