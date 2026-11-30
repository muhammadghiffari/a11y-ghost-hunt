import { MotionToggle, type MotionToggleProps } from './MotionToggle';
import { PageNav } from './PageNav';

export function SiteHeader(props: MotionToggleProps) {
  return (
    <header className="site-header">
      <div className="site-header__title">
        <h1>A11y Ghost Hunt</h1>
        <p className="site-header__tagline">
          Haunt a web page. Every accessibility problem becomes a ghost.
        </p>
      </div>
      <div className="site-header__tools">
        <MotionToggle {...props} />
      </div>
      <PageNav />
    </header>
  );
}
