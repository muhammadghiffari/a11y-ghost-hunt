import { useEffect, useState } from 'react';
import { INTRO_MS } from '../state/intro';
import { FirstRun } from './FirstRun';
import { HeroIllustration } from './HeroIllustration';

export interface HeroProps {
  firstRun: boolean;
  /**
   * A Haunt has started. It ends the intro at once, in the same render, so the intro never shares
   * the screen with the meter fill and the results reveal (at most three moving layers).
   */
  hauntStarted?: boolean | undefined;
}

/**
 * The first screen's headline, promise and illustration over the night backdrop. The page's
 * one h1 lives here; the primary action ("Haunt the Cursed Bakery") is the featured demo card
 * just below, inside the Séance Table, so every demo has exactly one button (spec 04 R1.5, R9.1).
 *
 * The backdrop is decorative: a CSS background under a scrim (art.css), never under text
 * without the scrim between them.
 */
export function Hero(props: HeroProps) {
  const [timerDone, setTimerDone] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTimerDone(true);
    }, INTRO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  // Once over, by the timer or by a Haunt, it stays over: hauntStarted never goes back to false.
  const intro = !timerDone && props.hauntStarted !== true;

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
