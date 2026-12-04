import {
  ACESFilmicToneMapping,
  Color,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  WebGLRenderer,
  type Texture,
} from 'three';
import type { Species } from '../../core/types';
import { CUTOUTS, PANORAMA_ART } from '../art';
import { driftFromRect, normalizeYaw, shortestTurn, type Lean } from './layout';
import { stormSchedule } from './light';
import { buildGraveyard, type Graveyard, type GraveyardPalette } from './scene';
import {
  emberTexture,
  glyphTextures,
  groundTexture,
  haloTexture,
  mistTexture,
  shadowTexture,
} from './textures';

/**
 * The 3D graveyard's runtime, loaded by dynamic import() only when GraveyardSection decides the
 * scene may run (gate.ts). It owns the WebGL renderer and the canvas, which it puts inside the
 * host (the focusable slider; the canvas itself is aria-hidden), and it:
 *  - draws only while the stage is on screen, the tab is visible and the scene is not paused,
 *    and draws single frames on demand while paused;
 *  - follows the page scroll with a small camera drift while the stage is in view (the owner's
 *    exception), and never listens to wheel or touch scrolling, so native scroll is untouched;
 *  - lets a pointer drag turn the view and a click choose a spirit, reporting both back;
 *  - only when the visitor has turned the page's Effects on (spec 06 Requirement 12), leans the
 *    camera a few degrees toward a mouse or pen pointer, eased, and only while it draws anyway;
 *  - caps the pixel ratio at 2;
 *  - reports a lost WebGL context, so the section can switch to the illustration;
 *  - frees every geometry, material and texture, and the renderer, on dispose().
 */

export interface MountOptions {
  host: HTMLElement;
  /** Where public/art is served, for example "/a11y-ghost-hunt/art/". */
  artBase: string;
  species: readonly Species[];
  selected: Species;
  yaw: number;
  paused: boolean;
  /** The opt-in pointer lean (Effects on). */
  lean: boolean;
  onPick: (species: Species) => void;
  onTurn: (yaw: number) => void;
  onReady: () => void;
  onLost: () => void;
  onError: () => void;
}

export interface GraveyardHandle {
  setSelected(species: Species): void;
  setYaw(yaw: number): void;
  setPaused(paused: boolean): void;
  setLean(lean: boolean): void;
  dispose(): void;
}

/** Degrees of turn per CSS pixel of horizontal drag. */
const DRAG_DEG_PER_PX = 0.35;
/** A press that moves less than this is a click, not a drag. */
const CLICK_SLOP_PX = 5;
/** How quickly the camera catches up with its yaw and its drift (seconds to about 63%). */
const TURN_LAG = 0.28;
const DRIFT_LAG = 0.5;
const LEAN_LAG = 0.45;
const MAX_PIXEL_RATIO = 2;
/** Storm swells for the first hour; after that the sky stays calm. */
const STORM = stormSchedule(1031, 3600);

function token(name: string, fallback: string): Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const color = new Color();
  try {
    color.setStyle(value === '' ? fallback : value);
  } catch {
    color.setStyle(fallback);
  }
  return color;
}

/** The scene's three lights from the design tokens, so a re-skin reaches the 3D view too. */
function palette(): GraveyardPalette {
  return {
    night: token('--surface-page', 'rgb(5 7 11)'),
    ghost: token('--light-ghost', 'rgb(125 226 240)'),
    candle: token('--light-candle', 'rgb(255 106 26)'),
  };
}

async function loadTextures(
  artBase: string,
  species: readonly Species[],
): Promise<Parameters<typeof buildGraveyard>[0]> {
  const loader = new TextureLoader();
  const load = async (file: string): Promise<Texture> => {
    const t = await loader.loadAsync(`${artBase}${file}`);
    t.colorSpace = SRGBColorSpace;
    return t;
  };
  const panorama =
    PANORAMA_ART.widths[PANORAMA_ART.widths.length - 1]?.file ?? PANORAMA_ART.fallback;
  const [sky, stone, tree, lantern, walker, glyphs] = await Promise.all([
    load(panorama),
    load(CUTOUTS.tombstone.file),
    load(CUTOUTS.tree.file),
    load(CUTOUTS.pumpkin.file),
    load(CUTOUTS.walker.file),
    glyphTextures(species, document),
  ]);
  return {
    sky,
    stone,
    tree,
    lantern,
    walker,
    glyphs,
    ground: groundTexture(),
    mist: mistTexture(),
    shadow: shadowTexture(),
    ember: emberTexture(),
    halo: haloTexture(),
  };
}

export function mountGraveyard(options: MountOptions): GraveyardHandle {
  const { host } = options;
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-scene__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset['frames'] = '0';
  host.append(canvas);

  let renderer: WebGLRenderer | null = null;
  let world: Graveyard | null = null;
  let disposed = false;
  let lost = false;

  let selected = options.selected;
  let targetYaw = normalizeYaw(options.yaw);
  let yaw = targetYaw;
  let drift = 0;
  let paused = options.paused;
  let leaning = false;
  const leanTarget: Lean = { x: 0, y: 0 };
  const lean: Lean = { x: 0, y: 0 };
  let onScreen = true;
  let time = 0;
  let frames = 0;
  let raf = 0;
  let last = 0;

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  function targetDrift(): number {
    const rect = host.getBoundingClientRect();
    return driftFromRect(rect.top, rect.height, window.innerHeight);
  }

  function resize(): void {
    if (renderer === null || world === null) return;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    world.camera.aspect = width / height;
    world.camera.updateProjectionMatrix();
  }

  function draw(dt: number): void {
    if (renderer === null || world === null || lost) return;
    world.update({ time, dt, yaw, drift, lean, selected, storm: STORM });
    renderer.render(world.scene, world.camera);
    frames += 1;
    // Read by the e2e tests (frames drawn, the scroll drift); cheap, and only on the canvas.
    canvas.dataset['frames'] = String(frames);
    canvas.dataset['drift'] = drift.toFixed(3);
    canvas.dataset['lean'] = lean.x.toFixed(3);
  }

  const running = (): boolean =>
    !disposed && !lost && !paused && onScreen && document.visibilityState === 'visible';

  function tick(now: number): void {
    raf = 0;
    if (!running()) return;
    const dt = last === 0 ? 1 / 60 : Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    yaw = normalizeYaw(yaw + shortestTurn(yaw, targetYaw) * (1 - Math.exp(-dt / TURN_LAG)));
    drift += (targetDrift() - drift) * (1 - Math.exp(-dt / DRIFT_LAG));
    const leanStep = 1 - Math.exp(-dt / LEAN_LAG);
    lean.x += (leanTarget.x - lean.x) * leanStep;
    lean.y += (leanTarget.y - lean.y) * leanStep;
    draw(dt);
    raf = window.requestAnimationFrame(tick);
  }

  function start(): void {
    if (raf === 0 && running()) {
      last = 0;
      raf = window.requestAnimationFrame(tick);
    }
  }

  function stop(): void {
    if (raf !== 0) window.cancelAnimationFrame(raf);
    raf = 0;
  }

  /** While paused: one frame, with the camera already where it is going (no motion). */
  function drawStill(): void {
    if (disposed || lost || world === null) return;
    yaw = targetYaw;
    window.requestAnimationFrame(() => {
      draw(0);
    });
  }

  const onVisibility = (): void => {
    if (document.visibilityState === 'visible') start();
    else stop();
  };
  const visibility = new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    if (onScreen) start();
    else stop();
  });
  const resizer = new ResizeObserver(() => {
    resize();
    if (paused) drawStill();
  });

  // Drag to turn; a press without a drag is a click that may choose a spirit.
  let dragFrom: { x: number; y: number; yaw: number; id: number } | null = null;
  let dragged = false;
  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    dragFrom = { x: e.clientX, y: e.clientY, yaw: targetYaw, id: e.pointerId };
    dragged = false;
    canvas.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (dragFrom === null || e.pointerId !== dragFrom.id) return;
    const dx = e.clientX - dragFrom.x;
    if (!dragged && Math.hypot(dx, e.clientY - dragFrom.y) < CLICK_SLOP_PX) return;
    dragged = true;
    targetYaw = normalizeYaw(dragFrom.yaw - dx * DRAG_DEG_PER_PX);
    if (paused) drawStill();
  };
  const onPointerUp = (e: PointerEvent): void => {
    if (dragFrom === null || e.pointerId !== dragFrom.id) return;
    dragFrom = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (dragged) {
      options.onTurn(Math.round(targetYaw));
      return;
    }
    if (world === null) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, world.camera);
    const hit = world.pick(raycaster);
    if (hit !== null) options.onPick(hit);
  };
  const onPointerCancel = (): void => {
    dragFrom = null;
  };
  // The lean follows a mouse or pen anywhere over the page; touch never leans the camera. It
  // only sets a target: the camera moves toward it in tick(), so nothing is drawn for it while
  // the scene is paused, off screen or in a hidden tab.
  const onLeanMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    leanTarget.x = (e.clientX / w) * 2 - 1;
    leanTarget.y = (e.clientY / h) * 2 - 1;
  };
  function setLeaning(next: boolean): void {
    if (next === leaning) return;
    leaning = next;
    if (leaning) {
      window.addEventListener('pointermove', onLeanMove, { passive: true });
    } else {
      window.removeEventListener('pointermove', onLeanMove);
      leanTarget.x = 0;
      leanTarget.y = 0;
    }
  }
  setLeaning(options.lean);
  const onContextLost = (e: Event): void => {
    e.preventDefault();
    lost = true;
    stop();
    options.onLost();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('webglcontextlost', onContextLost);
  document.addEventListener('visibilitychange', onVisibility);

  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
  } catch {
    renderer = null;
    window.setTimeout(options.onError, 0);
  }

  if (renderer !== null) {
    loadTextures(options.artBase, options.species).then(
      (textures) => {
        if (disposed) {
          const { glyphs, ...images } = textures;
          for (const t of [...Object.values(images), ...glyphs.values()]) t.dispose();
          return;
        }
        world = buildGraveyard(textures, palette(), options.species, 1);
        resize();
        drift = targetDrift();
        draw(0);
        visibility.observe(host);
        resizer.observe(host);
        options.onReady();
        start();
      },
      () => {
        if (!disposed) options.onError();
      },
    );
  }

  return {
    setSelected(species) {
      selected = species;
      if (paused) drawStill();
    },
    setYaw(next) {
      targetYaw = normalizeYaw(next);
      if (paused) drawStill();
    },
    setPaused(next) {
      paused = next;
      if (paused) {
        stop();
        drawStill();
      } else {
        start();
      }
    },
    setLean(next) {
      setLeaning(next);
    },
    dispose() {
      disposed = true;
      setLeaning(false);
      stop();
      visibility.disconnect();
      resizer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      world?.dispose();
      world = null;
      renderer?.dispose();
      renderer = null;
      canvas.remove();
    },
  };
}
