import { Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { ICON_PROPS } from '../../ui/iconProps';
import { FALLBACK_NOTES, canPlay, sceneDecision, type SceneFailure } from '../graveyard/gate';
import { SPIRIT_STEP_DEG, normalizeYaw, spiritYaw } from '../graveyard/layout';
import type { SpeciesExample } from '../speciesExamples';
import { useSceneEnvironment } from '../state/useSceneEnvironment';
import { criterionText } from '../wcagNames';
import { GraveyardIllustration } from './GraveyardIllustration';
import { SceneView } from './SceneView';
import { SectionHead } from './SectionHead';
import { SpiritCard } from './SpiritCard';
import { SpiritList } from './SpiritList';

export interface GraveyardSectionProps {
  examples: readonly SpeciesExample[];
  selected: Species;
  onSelect: (species: Species) => void;
  /** The OS setting or the page's Reduce motion toggle. */
  reducedMotion: boolean;
  /** The page's opt-in Effects are on (never while motion is reduced). */
  effects?: boolean;
}

const CARD_ID = 'spirit-card';

/**
 * Section 2, the reference's "sanctuary": ten spirits, one per species, each over its grave.
 *
 * The stage is the 3D graveyard when it may run (gate.ts: near the viewport, WebGL, at least
 * 768 px wide, motion allowed, no Save-Data, not paused before it loaded), and the illustrated
 * graveyard otherwise; a line under it says why, in plain words. Beside the stage, the ten
 * buttons choose a spirit (and turn the camera to it) and the card says what it is; they work
 * the same with or without the 3D view. A polite status line repeats each choice.
 */
export function GraveyardSection(props: GraveyardSectionProps) {
  const section = useRef<HTMLElement>(null);
  const env = useSceneEnvironment(section, props.reducedMotion);
  const [paused, setPaused] = useState(false);
  const [failure, setFailure] = useState<SceneFailure | null>(null);
  const [ready, setReady] = useState(false);
  const [yaw, setYaw] = useState(() => spiritYaw(SPECIES.indexOf(props.selected)));
  const mounted = useRef(false);
  const decision = sceneDecision(env, { paused, mounted: mounted.current, failure });
  const scene = decision.kind === 'scene';
  useEffect(() => {
    mounted.current = scene;
    if (!scene) setReady(false);
  }, [scene]);

  // Every choice, from the list, the canvas or the cast, turns the camera to that spirit.
  const example = props.examples.find((e) => e.species === props.selected) ?? props.examples[0];
  const [announcement, setAnnouncement] = useState('');
  const first = useRef(true);
  useEffect(() => {
    setYaw(spiritYaw(SPECIES.indexOf(props.selected)));
    if (first.current) {
      first.current = false;
      return;
    }
    if (example !== undefined) {
      setAnnouncement(`${example.species}: ${criterionText(example.criterion)}.`);
    }
  }, [props.selected, example]);

  const turn = useCallback((steps: number) => {
    setYaw((y) => normalizeYaw(y + steps * SPIRIT_STEP_DEG));
  }, []);
  const onFailure = useCallback((f: SceneFailure) => {
    setFailure(f);
  }, []);
  const onReady = useCallback(() => {
    setReady(true);
  }, []);

  const reason = decision.kind === 'fallback' ? decision.reason : null;
  const note = reason === null ? '' : FALLBACK_NOTES[reason];

  return (
    <section
      ref={section}
      id="graveyard"
      className="lp-section lp-graveyard"
      aria-labelledby="graveyard-title"
    >
      <SectionHead id="graveyard-title" eyebrow="The graveyard" title="Walk among the spirits">
        <p className="lp-lead">
          Ten spirits haunt this graveyard, one for each species of ghost. Choose one to read its
          card: the WCAG criterion, what is wrong, and the fix.
        </p>
        <p>
          The Banished snippets are not written by hand: this page runs the tool’s own recipes on
          the Haunted snippets as it loads. Where there is no recipe, the card shows the Ledger’s
          guidance.
        </p>
      </SectionHead>
      <div className="lp-graveyard__layout">
        <div
          className="lp-graveyard__stage"
          data-scene={scene ? (ready ? 'running' : 'loading') : 'fallback'}
          data-reason={reason ?? undefined}
          data-paused={scene && paused ? 'true' : undefined}
        >
          <GraveyardIllustration selected={props.selected} lantern={props.effects === true} />
          {scene && (
            <SceneView
              selected={props.selected}
              paused={paused}
              yaw={yaw}
              onYaw={setYaw}
              onPick={props.onSelect}
              onReady={onReady}
              onFailure={onFailure}
              lean={props.effects === true}
            />
          )}
        </div>
        <div className="lp-graveyard__pick">
          {(scene || (reason !== null && canPlay(reason))) && (
            <div className="lp-graveyard__controls" role="group" aria-label="3D view">
              <button
                type="button"
                className="button"
                onClick={() => {
                  setPaused((p) => !p);
                }}
              >
                {paused ? <Play {...ICON_PROPS} /> : <Pause {...ICON_PROPS} />}
                <span>{paused ? 'Play' : 'Pause'}</span>
              </button>
              {scene && (
                <>
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      turn(-1);
                    }}
                  >
                    <RotateCcw {...ICON_PROPS} />
                    <span>Turn left</span>
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      turn(1);
                    }}
                  >
                    <RotateCw {...ICON_PROPS} />
                    <span>Turn right</span>
                  </button>
                </>
              )}
            </div>
          )}
          {scene && (
            <p id="graveyard-help" className="caption lp-graveyard__help">
              Drag the view, use the arrow keys on it, or the turn buttons. Clicking a spirit in the
              view does the same as its button below.
            </p>
          )}
          <p className="caption lp-graveyard__note" role="status">
            {note}
          </p>
          <SpiritList selected={props.selected} cardId={CARD_ID} onSelect={props.onSelect} />
          <p className="visually-hidden" role="status">
            {announcement}
          </p>
        </div>
        {example !== undefined && <SpiritCard id={CARD_ID} example={example} />}
      </div>
    </section>
  );
}
