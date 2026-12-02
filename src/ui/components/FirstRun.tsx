import { LockKeyhole } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';

/**
 * Why a visitor would paste HTML (spec 04 R9.1: what the app does, in two sentences), plus the
 * privacy promise. Shown until the first Haunt; the demo cards carry the primary button. The
 * candle beside it is a static, decorative CSS background (art.css).
 */
export function FirstRun() {
  return (
    <div className="first-run">
      <span className="first-run__candle" aria-hidden="true" />
      <div className="first-run__text">
        <p className="first-run__why">
          Paste the HTML an AI tool wrote, a template or a component. See every accessibility
          problem as a ghost you can read about.
        </p>
        <p className="first-run__privacy">
          <LockKeyhole {...ICON_PROPS} />
          <span>Nothing leaves your browser.</span>
        </p>
      </div>
    </div>
  );
}
