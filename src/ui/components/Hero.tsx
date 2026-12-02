import { FirstRun } from './FirstRun';
import { HeroIllustration } from './HeroIllustration';

/**
 * The first screen's headline, promise and illustration. The page's one h1 lives here; the
 * primary action ("Haunt the Cursed Bakery") is the featured demo card just below, inside the
 * Séance Table, so every demo has exactly one button (spec 04 R1.5, R9.1).
 */
export function Hero(props: { firstRun: boolean }) {
  return (
    <div className="hero">
      <h1 className="hero__title">Find the ghosts in your HTML</h1>
      <p className="hero__promise">
        Catch accessibility problems before the people using your page run into them.
      </p>
      {props.firstRun && <FirstRun />}
      <HeroIllustration />
    </div>
  );
}
