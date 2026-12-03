import { useEffect, useMemo, useRef, useState } from 'react';
import { IMPACTS } from '../../core/constants';
import { Glyph } from '../../ui/glyphs/Glyph';
import { impactName } from '../../ui/state/ledgerText';
import { layoutMarkers } from '../../ui/state/markers';
import { heroAltText, type PreviewModel } from '../previewModel';
import { RECORDED, RECORDED_SCREENSHOT_URL } from '../recorded';
import { RecordedLabel } from './RecordedLabel';

export interface RecordedFigureProps {
  model: PreviewModel;
}

/**
 * The recorded Cursed Bakery audit: the screenshot scaled to the column and the ghost markers at
 * the rects the audit measured (spec 04 layoutMarkers, the app's own layout), labelled as
 * recorded. The numbers are in RecordedResults beside it. Nothing here runs axe-core.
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
        <p className="lp-recorded__legend">
          Marker size and outline show the impact:{' '}
          {IMPACTS.map((impact) => impactName(impact)).join(', ')}, from the largest solid ring to
          the smallest dotted one.
        </p>
      </figcaption>
    </figure>
  );
}
