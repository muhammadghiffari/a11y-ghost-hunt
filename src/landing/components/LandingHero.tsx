import { Glyph } from '../../ui/glyphs/Glyph';
import { HERO_ART, artUrl, srcSet } from '../art';
import {
  DEMO_ACTION,
  HERO_CUE,
  HERO_EYEBROW,
  HERO_HEADLINE,
  HERO_SUPPORT,
  HERO_TRIALS,
} from '../copy';
import type { ExtensionCopy } from '../extension';
import { demoHref } from '../links';

export interface LandingHeroProps {
  copy: ExtensionCopy;
  /** The opt-in Effects run: the painting gets the lantern light that follows the pointer. */
  lantern?: boolean;
}

/**
 * Section 1, after the owner's reference: the moonlit graveyard full bleed, the headline low on
 * the left, three cards for the trials on the right, and the way down into the graveyard. The
 * same markup is static in index.html (its image has fetchpriority="high" there, where the
 * preload scanner sees it), so the swap to React changes nothing on screen. The painting is an
 * <img> with three widths; the copy sits on a scrim of at least 85% night (landing.css).
 */
export function LandingHero(props: LandingHeroProps) {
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
        <img
          className="lp-hero__image"
          src={artUrl(HERO_ART.fallback)}
          srcSet={srcSet(HERO_ART.widths)}
          sizes="100vw"
          width={HERO_ART.width}
          height={HERO_ART.height}
          alt=""
          data-parallax="hero-image"
        />
        {/* The lantern lights the painting under the scrim, never the text over it. */}
        {props.lantern === true && <span className="lp-lantern" data-lantern="" />}
        {/* The scrim never moves: only the painting and the moon's halo shift with depth. */}
        <span className="lp-hero__veil" />
        <span className="lp-hero__moonglow" data-parallax="hero-glow" />
      </div>
      <div className="lp-hero__copy">
        <p className="lp-eyebrow">{HERO_EYEBROW}</p>
        <h1 id="lp-hero-title" className="lp-hero__title">
          {HERO_HEADLINE}
        </h1>
        <p className="lp-hero__support">{HERO_SUPPORT}</p>
        <div className="lp-actions">
          {demoFirst ? demo(true) : extension(true)}
          {demoFirst ? extension(false) : demo(false)}
        </div>
      </div>
      <ul className="lp-hero__trials" aria-label="The three trials">
        {HERO_TRIALS.map((trial, index) => (
          <li
            key={trial.id}
            className="lp-hero__trial"
            data-parallax="hero-card"
            data-depth={String(1 + index * 0.4)}
          >
            <a className="lp-trial-card" href={`#${trial.id}`}>
              <Glyph species={trial.species} className="lp-trial-card__glyph" />
              <span className="lp-trial-card__number">Trial {String(index + 1)}</span>
              <span className="lp-trial-card__title">{trial.title}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className="lp-hero__cue" href="#graveyard">
        {HERO_CUE}
      </a>
    </section>
  );
}
