import { useId, useMemo, useState } from 'react';
import { runTabTrial, type Stop } from '../trials/tabTrial';

type Phase = 'before' | 'after';

const REGIONS = ['header', 'main', 'footer'] as const;
const REGION_NAMES = { header: 'header', main: 'main content', footer: 'footer' } as const;

/**
 * Trial (b): the real tab order of a small page with two positive tabindex values, before and
 * after the tool's tabindex recipe. "Next stop" walks the order the way the Tab key would, and
 * the candle marks where focus is. The small page is a drawing (aria-hidden); the ordered list
 * beside it says the same in text.
 */
export function TabTrial() {
  const id = useId();
  const trial = useMemo(() => runTabTrial(new DOMParser()), []);
  const [phase, setPhase] = useState<Phase>('before');
  const [current, setCurrent] = useState(0);
  const stops = trial[phase];
  const stop = stops[current];
  const positionOf = (s: Stop): number => stops.findIndex((x) => x.sourceIndex === s.sourceIndex);
  const bySource = [...trial.before].sort((a, b) => a.sourceIndex - b.sourceIndex);
  const move = (delta: number): void => {
    setCurrent((i) => (i + delta + stops.length) % stops.length);
  };
  const choose = (next: Phase): void => {
    setPhase(next);
    setCurrent(0);
  };

  return (
    <article id="trial-tab" className="lp-trial" aria-labelledby={`${id}-title`}>
      <p className="lp-trial__number">Trial 2 · axe-core best practice: tabindex</p>
      <h3 id={`${id}-title`} className="lp-trial__title">
        Follow the keys
      </h3>
      <p className="lp-trial__lead">
        Two elements on this small page have a positive tabindex, so the Tab key jumps to them
        first. The tool’s tabindex recipe gives the order back to the source.
      </p>
      <fieldset className="lp-trial__phase">
        <legend className="field__label">Show the tab order</legend>
        <div className="segmented lp-segmented">
          {(['before', 'after'] as const).map((p) => (
            <label key={p} className="segmented__option">
              <input
                className="segmented__input"
                type="radio"
                name={`${id}-phase`}
                value={p}
                checked={phase === p}
                onChange={() => {
                  choose(p);
                }}
              />
              <span className="segmented__name">
                {p === 'before' ? 'Before the Exorcism' : 'After the Exorcism'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="lp-trial__body">
        <div className="lp-minipage" aria-hidden="true">
          {REGIONS.map((region) => (
            <div key={region} className={`lp-minipage__region lp-minipage__region--${region}`}>
              {bySource
                .filter((s) => s.region === region)
                .map((s) => {
                  const position = positionOf(s);
                  const here = stop !== undefined && stop.sourceIndex === s.sourceIndex;
                  return (
                    <span
                      key={s.sourceIndex}
                      className={here ? 'lp-minipage__el lp-minipage__el--here' : 'lp-minipage__el'}
                    >
                      <span className="lp-minipage__stop">{String(position + 1)}</span>
                      <span className="lp-minipage__name">{s.name}</span>
                    </span>
                  );
                })}
            </div>
          ))}
        </div>
        <div className="lp-trial__controls">
          <p className="lp-snippet__label">
            {phase === 'before' ? 'Tab order before the Exorcism' : 'Tab order after the Exorcism'}
          </p>
          <ol className="lp-taborder">
            {stops.map((s, index) => (
              <li
                key={s.sourceIndex}
                className="lp-taborder__item"
                aria-current={index === current ? 'step' : undefined}
              >
                {s.name}
                {s.tabindex !== null && (
                  <>
                    {' '}
                    <code>tabindex="{s.tabindex}"</code>
                  </>
                )}
              </li>
            ))}
          </ol>
          <div className="button-row">
            <button
              type="button"
              className="button"
              onClick={() => {
                move(-1);
              }}
            >
              Previous stop
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                move(1);
              }}
            >
              Next stop
            </button>
          </div>
          <p className="lp-trial__live" role="status">
            {stop === undefined
              ? ''
              : `Stop ${String(current + 1)} of ${String(stops.length)}: ${stop.name}, in the ${REGION_NAMES[stop.region]}.`}
          </p>
          <p className="caption">
            The recipe changed {String(trial.changed)} elements. This page keeps no positive
            tabindex itself, so the small page is a drawing of one.
          </p>
        </div>
      </div>
    </article>
  );
}
