import { useEffect, useRef, type KeyboardEvent } from 'react';
import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { artUrl } from '../art';
import type { SceneFailure } from '../graveyard/gate';
import { facingText, normalizeYaw, yawAfterKey } from '../graveyard/layout';
import type { GraveyardHandle } from '../graveyard/world';

export interface SceneViewProps {
  selected: Species;
  paused: boolean;
  /** The camera's yaw in degrees (the target; the scene eases toward it while it runs). */
  yaw: number;
  onYaw: (yaw: number) => void;
  onPick: (species: Species) => void;
  onReady: () => void;
  onFailure: (failure: SceneFailure) => void;
  /** The page's opt-in Effects are on: the camera leans toward a mouse or pen pointer. */
  lean: boolean;
}

/**
 * The 3D view's host. three.js and the scene are a separate chunk, imported here, so the page
 * never loads them unless GraveyardSection mounts this. The host is the view's keyboard handle:
 * a slider for the camera's direction (arrow keys, Page Up and Page Down, Home and End), named
 * with the spirit it faces. The canvas inside it is aria-hidden; choosing a spirit is the list
 * of buttons beside it, which does everything a click on the canvas does.
 */
export function SceneView(props: SceneViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<GraveyardHandle | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    let cancelled = false;
    import('../graveyard/world').then(
      ({ mountGraveyard }) => {
        const el = host.current;
        if (cancelled || el === null) return;
        const now = latest.current;
        handle.current = mountGraveyard({
          host: el,
          artBase: artUrl(''),
          species: SPECIES,
          selected: now.selected,
          yaw: now.yaw,
          paused: now.paused,
          lean: now.lean,
          onPick: (species) => {
            latest.current.onPick(species);
          },
          onTurn: (yaw) => {
            latest.current.onYaw(yaw);
          },
          onReady: () => {
            latest.current.onReady();
          },
          onLost: () => {
            latest.current.onFailure('context-lost');
          },
          onError: () => {
            latest.current.onFailure('load-error');
          },
        });
      },
      () => {
        if (!cancelled) latest.current.onFailure('load-error');
      },
    );
    return () => {
      cancelled = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  useEffect(() => {
    handle.current?.setSelected(props.selected);
  }, [props.selected]);
  useEffect(() => {
    handle.current?.setYaw(props.yaw);
  }, [props.yaw]);
  useEffect(() => {
    handle.current?.setPaused(props.paused);
  }, [props.paused]);
  useEffect(() => {
    handle.current?.setLean(props.lean);
  }, [props.lean]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = yawAfterKey(event.key, props.yaw);
    if (next === null) return;
    event.preventDefault();
    props.onYaw(next);
  };

  const degrees = Math.round(normalizeYaw(props.yaw)) % 360;
  return (
    <div
      ref={host}
      className="lp-scene"
      role="slider"
      tabIndex={0}
      aria-label="Direction of the 3D view"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={degrees}
      aria-valuetext={`${facingText(props.yaw, SPECIES)}, ${String(degrees)} degrees`}
      aria-describedby="graveyard-help"
      onKeyDown={onKeyDown}
    />
  );
}
