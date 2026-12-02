import { GhostMark } from './GhostMark';
import { MotionToggle, type MotionToggleProps } from './MotionToggle';
import { PageNav } from './PageNav';

/** Wordmark, in-page links, motion toggle. The nav comes first in focus order (spec 04 R1.2). */
export function SiteHeader(props: MotionToggleProps) {
  return (
    <header className="site-header">
      <p className="wordmark">
        <GhostMark />
        <span>A11y Ghost Hunt</span>
      </p>
      <PageNav />
      <div className="site-header__tools">
        <MotionToggle {...props} />
      </div>
    </header>
  );
}
