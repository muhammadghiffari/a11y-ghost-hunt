import { useCallback, useState } from 'react';
import { sanitizeHtml } from '../../core/sanitize';
import { GlyphSprite } from '../glyphs/GlyphSprite';
import { noticeLines } from '../state/noticeText';
import { useMotionPreference } from '../state/useMotionPreference';
import { SeanceTable } from './SeanceTable';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { SkipLink } from './SkipLink';

export function App() {
  const motion = useMotionPreference();
  const [notices, setNotices] = useState<string[] | null>(null);

  // Until the Stage exists (task 6) a Haunt runs the Sanitizer only and reports its notices.
  const onHaunt = useCallback((source: string) => {
    const { report } = sanitizeHtml(source, new DOMParser());
    setNotices(noticeLines(report));
  }, []);

  return (
    <div className="app">
      <SkipLink />
      <GlyphSprite />
      <SiteHeader
        reduced={motion.reduced}
        lockedBySystem={motion.lockedBySystem}
        onToggle={motion.toggle}
      />
      <main id="main" className="site-main" tabIndex={-1}>
        <SeanceTable onHaunt={onHaunt} notices={notices} />
      </main>
      <SiteFooter />
    </div>
  );
}
