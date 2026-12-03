import { GhostMark } from './GhostMark';
import { MotionToggle, type MotionToggleProps } from './MotionToggle';
import { PageNav, type PageSections } from './PageNav';

export interface SiteHeaderProps extends MotionToggleProps {
  sections: PageSections;
}

/**
 * A masthead: the in-page links, the wordmark, the motion toggle. The nav comes right after the
 * skip link (spec 04 R1.2), and the DOM order is the visual order (R1.3): below 1024 px the links
 * take the first row and the wordmark and toggle the second, so the header never needs more than
 * two rows at 375 px; from 1024 px all three share one row with the wordmark in the middle.
 */
export function SiteHeader(props: SiteHeaderProps) {
  const { sections, ...toggle } = props;
  return (
    <header className="site-header">
      <PageNav sections={sections} />
      <p className="wordmark">
        <GhostMark />
        <span>A11y Ghost Hunt</span>
      </p>
      <div className="site-header__tools">
        <MotionToggle {...toggle} />
      </div>
    </header>
  );
}
