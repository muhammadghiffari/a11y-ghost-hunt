import { useEffect, useState, type RefObject } from 'react';
import { SCENE_MIN_WIDTH, type SceneEnvironment } from '../graveyard/gate';

/** How far ahead of the viewport the scene starts to load: about one tall screen. */
const NEAR_MARGIN = '900px 0px';

/** The Network Information API's one field used here; not in every browser, not in lib.dom. */
interface SaveDataConnection {
  saveData?: boolean;
  addEventListener?: (type: 'change', listener: () => void) => void;
  removeEventListener?: (type: 'change', listener: () => void) => void;
}

function connection(): SaveDataConnection | undefined {
  return (navigator as Navigator & { connection?: SaveDataConnection }).connection;
}

function media(query: string): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
}

/** True when the browser asks pages to save data (the header or the media feature). */
export function saveDataOn(): boolean {
  return (
    connection()?.saveData === true || media('(prefers-reduced-data: reduce)')?.matches === true
  );
}

/**
 * Whether this browser can draw the scene: a WebGL 2 context (three.js r187 needs WebGL 2). The
 * probe context is released at once.
 */
export function probeWebgl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl === null) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * What the graveyard's gate needs to know (gate.ts), kept current: the section near the
 * viewport (latched), WebGL (probed once, when near), the width, reduced motion (passed in: the
 * OS setting or the page's toggle) and Save-Data.
 */
export function useSceneEnvironment(
  target: RefObject<Element>,
  reducedMotion: boolean,
): SceneEnvironment {
  const [near, setNear] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [wide, setWide] = useState(
    () => media(`(min-width: ${String(SCENE_MIN_WIDTH)}px)`)?.matches ?? false,
  );
  const [saveData, setSaveData] = useState(saveDataOn);

  useEffect(() => {
    const el = target.current;
    if (el === null || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: NEAR_MARGIN },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [target]);

  useEffect(() => {
    if (near && webgl === null) setWebgl(probeWebgl());
  }, [near, webgl]);

  useEffect(() => {
    const query = media(`(min-width: ${String(SCENE_MIN_WIDTH)}px)`);
    const data = media('(prefers-reduced-data: reduce)');
    const net = connection();
    const onWidth = (): void => {
      setWide(query?.matches ?? false);
    };
    const onData = (): void => {
      setSaveData(saveDataOn());
    };
    query?.addEventListener('change', onWidth);
    data?.addEventListener('change', onData);
    net?.addEventListener?.('change', onData);
    return () => {
      query?.removeEventListener('change', onWidth);
      data?.removeEventListener('change', onData);
      net?.removeEventListener?.('change', onData);
    };
  }, []);

  return { near, webgl, wide, reducedMotion, saveData };
}
