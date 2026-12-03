import { useEffect, useMemo, useRef, useState } from 'react';
import { IMPACTS } from '../../core/constants';
import { Glyph } from '../../ui/glyphs/Glyph';
import { impactName } from '../../ui/state/ledgerText';
import { layoutMarkers } from '../../ui/state/markers';
import { ghostCount, heroAltText, type PreviewModel } from '../previewModel';
import { RECORDED, RECORDED_SCREENSHOT_URL } from '../recorded';
import { RecordedLabel } from './RecordedLabel';

export interface RecordedFigureProps {
  model: PreviewModel;
}

/** "color-contrast::.note" -> ".note": the ghost's own target, for people (spec 03 R7.1). */
function targetOf(ghostId: string): string {
  const at = ghostId.indexOf('::');
  return at < 0 ? ghostId : ghostId.slice(at + 2);
}

/**
 * The recorded Cursed Bakery audit: the screenshot scaled to the column, the ghost markers at the
 * rects the audit measured (spec 04 layoutMarkers, the app's own layout), and the numbers, each
 * labelled as recorded. Nothing here runs axe-core.
 */
export function RecordedFigure({ model }: RecordedFigureProps) {
  const frame = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (el === null) return;
    const measure = (): void => {
      setWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const scale = width / model.screenshot.width;
  const layout = useMemo(
    () =>
      width === 0
        ? null
        : layoutMarkers(model.ghosts, {
            scale,
            stageWidth: width,
            stageHeight: Math.round(model.screenshot.height * scale),
          }),
    [model, scale, width],
  );

  const remaining = useMemo(() => {
    const byRule = new Map<string, number>();
    for (const ghost of RECORDED.after.ghosts) {
      byRule.set(ghost.ruleId, (byRule.get(ghost.ruleId) ?? 0) + 1);
    }
    return [...byRule.entries()];
  }, []);

  return (
    <figure className="lp-recorded">
      <div className="lp-recorded__frame" ref={frame}>
        <img
          className="lp-recorded__image"
          src={RECORDED_SCREENSHOT_URL}
          width={model.screenshot.width}
          height={model.screenshot.height}
          alt={heroAltText(RECORDED)}
          loading="lazy"
          decoding="async"
        />
        {layout !== null && (
          <div className="lp-recorded__markers" aria-hidden="true">
            {layout.markers.map((marker) => (
              <span
                key={marker.ghostId}
                className={`lp-marker lp-marker--${marker.impact}`}
                style={{
                  left: marker.x - marker.size / 2,
                  top: marker.y - marker.size / 2,
                  width: marker.size,
                  height: marker.size,
                  borderWidth: marker.borderPx,
                  borderStyle: marker.borderStyle,
                }}
              >
                <Glyph species={marker.species} />
              </span>
            ))}
          </div>
        )}
      </div>
      <figcaption className="lp-recorded__caption">
        <p>
          <RecordedLabel /> from a real audit of the Cursed Bakery demo at{' '}
          {String(RECORDED.recorded.width)} px, with axe-core {RECORDED.recorded.axeVersion}.
        </p>
        <dl className="lp-facts">
          <div className="lp-facts__item">
            <dt>Before</dt>
            <dd>
              {ghostCount(model.ghosts.length)}, Haunting Level {String(model.levelBefore)} of 100 (
              {model.labelBefore}), {String(model.shadows)}{' '}
              {model.shadows === 1 ? 'Shadow' : 'Shadows'}
            </dd>
          </div>
          <div className="lp-facts__item">
            <dt>After the safe fixes</dt>
            <dd>
              {ghostCount(model.ghostsAfter)}, Haunting Level {String(model.levelAfter)} (
              {model.labelAfter}): {String(model.summary.fixed)} fixed,{' '}
              {String(model.summary.remaining)} remaining, {String(model.summary.new)} new
            </dd>
          </div>
        </dl>
        <p className="lp-recorded__legend">
          Marker size and outline show the impact:{' '}
          {IMPACTS.map((impact) => impactName(impact)).join(', ')}, from the largest solid ring to
          the smallest dotted one.
        </p>
      </figcaption>
      <details className="lp-details">
        <summary>What the safe fixes changed ({String(model.changes.length)} changes)</summary>
        <ol className="lp-changes">
          {model.changes.map((change) => (
            <li key={`${change.ghostId}-${change.kind}`}>
              <code>{targetOf(change.ghostId)}</code>:{' '}
              {change.kind === 'attr' ? (
                <>
                  <code>{change.name}</code> set to <code>{change.after ?? '(removed)'}</code>
                </>
              ) : (
                <>
                  title set to <code>{change.after}</code>
                </>
              )}
            </li>
          ))}
        </ol>
        <p>
          What is left needs a person:{' '}
          {remaining.map(([rule, count]) => `${String(count)} ${rule}`).join(', ')}.
        </p>
      </details>
    </figure>
  );
}
