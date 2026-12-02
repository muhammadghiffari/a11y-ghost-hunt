import { useCallback, useState } from 'react';
import { sanitizeHtml } from '../../core/sanitize';
import { GlyphSprite } from '../glyphs/GlyphSprite';
import { noticeLines } from '../state/noticeText';
import { useMotionPreference } from '../state/useMotionPreference';
import { Atmosphere } from './Atmosphere';
import { Hero } from './Hero';
import { SeanceTable } from './SeanceTable';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { SkipLink } from './SkipLink';

export function App() {
  const motion = useMotionPreference();
  const [notices, setNotices] = useState<string[] | null>(null);

  // Until the Stage exists (task 6) a Haunt runs the Sanitizer only and reports its notices.
  // Returns the refusal text when the page has no safe form to audit, else null.
  const onHaunt = useCallback((source: string): string | null => {
    const result = sanitizeHtml(source, new DOMParser());
    if (!result.ok) {
      // Notices from an earlier page must not stay next to the refusal. An empty list keeps
      // the first-run state as it was: shown until one Haunt has really happened.
      setNotices((previous) => (previous === null ? null : []));
      return result.error.message;
    }
    setNotices(noticeLines(result.value.report));
    return null;
  }, []);

  return (
    <div className="app">
      <SkipLink />
      <GlyphSprite />
      <Atmosphere />
      <SiteHeader
        reduced={motion.reduced}
        lockedBySystem={motion.lockedBySystem}
        onToggle={motion.toggle}
      />
      <main id="main" className="site-main" tabIndex={-1}>
        <Hero firstRun={notices === null} />
        <SeanceTable onHaunt={onHaunt} notices={notices} />
      </main>
      <SiteFooter />
    </div>
  );
}
