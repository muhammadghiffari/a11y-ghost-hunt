import { useEffect, useState } from 'react';
import { FirstRun } from './FirstRun';
import { HeroIllustration } from './HeroIllustration';

/**
 * How long the one-time intro may run (art.css: the headline's rise and the ghost's settle end
 * before this). After it the intro class is removed for good, so turning motion off and on
 * again never replays it.
 */
export const INTRO_MS = 1000;

/**
 * The first screen's headline, promise and illustration over the night backdrop. The page's
 * one h1 lives here; the primary action ("Haunt the Cursed Bakery") is the featured demo card
 * just below, inside the Séance Table, so every demo has exactly one button (spec 04 R1.5, R9.1).
 *
 * The backdrop is decorative: a CSS background under a scrim (art.css), never under text
 * without the scrim between them.
 */
export function Hero(props: { firstRun: boolean }) {
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIntro(false);
    }, INTRO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className={intro ? 'hero hero--intro' : 'hero'}>
      <span className="hero__backdrop" aria-hidden="true" />
      <h1 className="hero__title">Find the ghosts in your HTML</h1>
      <p className="hero__promise">
        Catch accessibility problems before the people using your page run into them.
      </p>
      {props.firstRun && <FirstRun />}
      <HeroIllustration />
    </div>
  );
}
