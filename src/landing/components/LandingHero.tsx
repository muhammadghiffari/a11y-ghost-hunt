import { useEffect, useState } from 'react';
import { INTRO_MS } from '../../ui/state/intro';
import { DEMO_ACTION, HERO_HEADLINE, HERO_SUPPORT } from '../copy';
import type { ExtensionCopy } from '../extension';
import { demoHref } from '../links';

export interface LandingHeroProps {
  copy: ExtensionCopy;
}

/**
 * Section 1: the moonlit graveyard (hero-night.webp under a proven scrim, landing.css), the
 * headline and the two actions. The same markup, without the ghost, is static in index.html, so
 * the headline paints before the script and the swap changes nothing on screen. The painted
 * ghost exists only here: it drifts in once (the page's one orchestrated moment) and then bobs.
 * Under reduced motion it is simply there.
 */
export function LandingHero(props: LandingHeroProps) {
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIntro(false);
    }, INTRO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  const demo = (primary: boolean) => (
    <a className={primary ? 'button button--primary' : 'button'} href={demoHref()}>
      {DEMO_ACTION}
    </a>
  );
  const extension = (primary: boolean) => (
    <a className={primary ? 'button button--primary' : 'button'} href="#install">
      {props.copy.heroAction}
    </a>
  );
  const demoFirst = props.copy.heroPrimary === 'demo';

  return (
    <section className="lp-hero" aria-labelledby="lp-hero-title">
      <div className="lp-hero__scene" aria-hidden="true">
        <span className="lp-hero__backdrop" />
        <span className={intro ? 'lp-hero__spirit lp-hero__spirit--intro' : 'lp-hero__spirit'}>
          <span className="lp-hero__ghost" />
        </span>
      </div>
      <div className="lp-hero__copy">
        <h1 id="lp-hero-title" className="lp-hero__title">
          {HERO_HEADLINE}
        </h1>
        <p className="lp-hero__support">{HERO_SUPPORT}</p>
        <div className="lp-actions">
          {demoFirst ? demo(true) : extension(true)}
          {demoFirst ? extension(false) : demo(false)}
        </div>
      </div>
    </section>
  );
}
