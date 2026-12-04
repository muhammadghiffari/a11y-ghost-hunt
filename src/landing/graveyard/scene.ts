import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  Sprite,
  SpriteMaterial,
  type Material,
  type Object3D,
  type Raycaster,
  type Texture,
} from 'three';
import type { Species } from '../../core/types';
import {
  RING_RADIUS,
  SPIRIT_HEIGHT,
  SPIRIT_STEP_DEG,
  STONE_HEIGHT,
  cameraPose,
  gravePosition,
  type Lean,
} from './layout';
import { approach, cloudLight, lanternLevel, seededRandom, spiritGlow } from './light';

/**
 * The graveyard scene, rewritten from the reference's initContinuous3DWorld for this page: the
 * painted panorama as a sky, a damp ground, ten graves on a ring with the ten species' spirits
 * over them, dead trees, pumpkin lanterns, low mist, embers, a few bats, and one figure walking
 * slowly in the far mist. There is no chase, no lunge and nothing that rushes at the camera:
 * the reference's scare states are not here. Every light level comes from light.ts, so nothing
 * changes faster than a full swing per 800 ms.
 *
 * No renderer and no DOM: the scene is built from textures handed in, so tests can build it
 * in Node and check that dispose() frees every geometry, material and texture it owns.
 */

export interface GraveyardTextures {
  sky: Texture;
  stone: Texture;
  tree: Texture;
  lantern: Texture;
  walker: Texture;
  ground: Texture;
  mist: Texture;
  shadow: Texture;
  ember: Texture;
  halo: Texture;
  glyphs: ReadonlyMap<Species, Texture>;
}

/** The three lights of the brand: the night, the ghosts' teal, the lantern's flame. */
export interface GraveyardPalette {
  night: Color;
  ghost: Color;
  candle: Color;
}

export interface FrameState {
  /** Seconds of scene time; it stands still while the scene is paused. */
  time: number;
  /** Seconds since the last frame (0 for a frame drawn while paused). */
  dt: number;
  /** The camera's yaw in degrees, already smoothed. */
  yaw: number;
  /** The scroll drift, 0 to 1, already smoothed. */
  drift: number;
  /** The opt-in pointer lean, already smoothed; absent means none. */
  lean?: Lean;
  selected: Species;
  /** Cloud swell start times (light.ts stormSchedule). */
  storm: readonly number[];
}

export interface Spirit {
  species: Species;
  sprite: Sprite;
  halo: Sprite;
  stone: Mesh;
}

export interface Graveyard {
  scene: Scene;
  camera: PerspectiveCamera;
  spirits: readonly Spirit[];
  /** What moves through the scene on its own: the walking figure and the bats. */
  wanderers: readonly Object3D[];
  update(frame: FrameState): void;
  /** The species whose spirit or grave the ray hits first, if any. */
  pick(raycaster: Raycaster): Species | null;
  dispose(): void;
}

const WHITE = new Color(1, 1, 1);
const TREE_COUNT = 10;
const LANTERN_COUNT = 5;
const MIST_COUNT = 7;
const EMBER_COUNT = 220;
const BAT_COUNT = 6;
const MIST_HEIGHT = 0.6;
const SPIRIT_SCALE = 1.3;
const SELECTED_SCALE = 1.6;

/** Turns a flat cut-out about its vertical axis to face the camera (it stays upright). */
function faceCamera(object: Object3D, camera: PerspectiveCamera): void {
  object.rotation.y = Math.atan2(
    camera.position.x - object.position.x,
    camera.position.z - object.position.z,
  );
}

const rad = (deg: number): number => (deg * Math.PI) / 180;

export function buildGraveyard(
  textures: GraveyardTextures,
  palette: GraveyardPalette,
  species: readonly Species[],
  aspect: number,
): Graveyard {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const ownedTextures = new Set<Texture>([
    textures.sky,
    textures.stone,
    textures.tree,
    textures.lantern,
    textures.walker,
    textures.ground,
    textures.mist,
    textures.shadow,
    textures.ember,
    textures.halo,
    ...textures.glyphs.values(),
  ]);
  const geometry = <G extends BufferGeometry>(g: G): G => {
    geometries.add(g);
    return g;
  };
  const material = <M extends Material>(m: M): M => {
    materials.add(m);
    return m;
  };
  const random = seededRandom(7);

  const scene = new Scene();
  scene.background = palette.night.clone();
  scene.fog = new FogExp2(palette.night.clone().lerp(palette.ghost, 0.06), 0.034);

  const camera = new PerspectiveCamera(50, aspect, 0.1, 140);

  // Moonlight and the lantern in the middle; the cloud swell and the lantern's breath move them.
  const ambient = new AmbientLight(palette.night.clone().lerp(palette.ghost, 0.55), 0.55);
  const moon = new DirectionalLight(palette.ghost.clone().lerp(WHITE, 0.4), 1.1);
  moon.position.set(12, 22, -30);
  const lantern = new PointLight(palette.candle, 30, 18, 1.6);
  lantern.position.set(0, 1.4, 0);
  scene.add(ambient, moon, lantern);

  // The painted panorama all round; its horizon sits on the ground.
  textures.sky.wrapS = RepeatWrapping;
  textures.sky.repeat.set(2, 1);
  const skyTint = palette.ghost.clone().lerp(WHITE, 0.72);
  const skyMaterial = material(
    new MeshBasicMaterial({ map: textures.sky, side: BackSide, fog: false, color: skyTint }),
  );
  const sky = new Mesh(geometry(new CylinderGeometry(54, 54, 44, 64, 1, true)), skyMaterial);
  sky.position.y = 6;
  scene.add(sky);

  const ground = new Mesh(
    geometry(new CircleGeometry(48, 64)),
    material(new MeshStandardMaterial({ map: textures.ground, roughness: 0.95, metalness: 0.04 })),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const billboards: Object3D[] = [];

  // Ten graves on the ring, each with its spirit and its halo.
  const stoneGeometry = geometry(new PlaneGeometry(1.55, STONE_HEIGHT));
  const stoneMaterial = material(
    new MeshBasicMaterial({
      map: textures.stone,
      transparent: true,
      alphaTest: 0.1,
      color: palette.ghost.clone().lerp(WHITE, 0.78),
    }),
  );
  const shadowGeometry = geometry(new PlaneGeometry(2.3, 1.3));
  const shadowMaterial = material(
    new MeshBasicMaterial({ map: textures.shadow, transparent: true, depthWrite: false }),
  );
  const spirits: Spirit[] = species.map((s, index) => {
    const [x, , z] = gravePosition(index);
    const stone = new Mesh(stoneGeometry, stoneMaterial);
    stone.position.set(x, STONE_HEIGHT / 2, z);
    stone.userData['species'] = s;
    const shadow = new Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, 0.02, z);
    const glyph = textures.glyphs.get(s);
    const sprite = new Sprite(
      material(
        new SpriteMaterial({
          ...(glyph === undefined ? {} : { map: glyph }),
          color: palette.ghost.clone(),
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    sprite.scale.setScalar(SPIRIT_SCALE);
    sprite.position.set(x, SPIRIT_HEIGHT, z);
    sprite.userData['species'] = s;
    const halo = new Sprite(
      material(
        new SpriteMaterial({
          map: textures.halo,
          color: palette.ghost.clone(),
          transparent: true,
          opacity: 0.35,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    halo.scale.setScalar(2.8);
    halo.position.set(x * 0.99, SPIRIT_HEIGHT, z * 0.99);
    scene.add(stone, shadow, halo, sprite);
    billboards.push(stone);
    return { species: s, sprite, halo, stone };
  });

  // Dead trees outside the ring and pumpkin lanterns between the graves.
  const treeMaterial = material(
    new MeshBasicMaterial({
      map: textures.tree,
      transparent: true,
      alphaTest: 0.08,
      color: palette.ghost.clone().lerp(WHITE, 0.55),
    }),
  );
  for (let i = 0; i < TREE_COUNT; i += 1) {
    const height = 7 + random() * 3;
    const tree = new Mesh(geometry(new PlaneGeometry(height * 0.75, height)), treeMaterial);
    const a = rad(i * (360 / TREE_COUNT) + SPIRIT_STEP_DEG / 2 + (random() - 0.5) * 14);
    const r = 15 + random() * 5;
    tree.position.set(r * Math.sin(a), height * 0.48, r * Math.cos(a));
    scene.add(tree);
    billboards.push(tree);
  }
  const lanternGeometry = geometry(new PlaneGeometry(1.35, 1.35));
  const lanternMaterial = material(
    new MeshBasicMaterial({
      map: textures.lantern,
      transparent: true,
      alphaTest: 0.08,
      color: palette.candle.clone().lerp(WHITE, 0.82),
    }),
  );
  for (let i = 0; i < LANTERN_COUNT; i += 1) {
    const a = rad(i * (360 / LANTERN_COUNT) + SPIRIT_STEP_DEG / 2);
    const r = RING_RADIUS + 2.4;
    const prop = new Mesh(lanternGeometry, lanternMaterial);
    prop.position.set(r * Math.sin(a), 0.62, r * Math.cos(a));
    scene.add(prop);
    billboards.push(prop);
  }

  // Low mist that drifts sideways, slowly.
  const mistGeometry = geometry(new PlaneGeometry(8, 1.8));
  const mistMaterial = material(
    new MeshBasicMaterial({
      map: textures.mist,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  const mists = Array.from({ length: MIST_COUNT }, (_, i) => {
    const mist = new Mesh(mistGeometry, mistMaterial);
    const a = rad(i * (360 / MIST_COUNT) + random() * 20);
    const r = 5 + random() * 8;
    mist.position.set(r * Math.sin(a), MIST_HEIGHT, r * Math.cos(a));
    scene.add(mist);
    billboards.push(mist);
    return { mist, a, r, phase: random() * Math.PI * 2 };
  });

  // Embers and teal wisps that rise and start again at the ground.
  const emberPositions = new Float32Array(EMBER_COUNT * 3);
  const emberColors = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 2 + random() * 12;
    emberPositions[i * 3] = r * Math.sin(a);
    emberPositions[i * 3 + 1] = 0.3 + random() * 7;
    emberPositions[i * 3 + 2] = r * Math.cos(a);
    const c = i % 2 === 0 ? palette.candle : palette.ghost;
    emberColors[i * 3] = c.r;
    emberColors[i * 3 + 1] = c.g;
    emberColors[i * 3 + 2] = c.b;
  }
  const emberGeometry = geometry(new BufferGeometry());
  const emberPosition = new BufferAttribute(emberPositions, 3);
  emberGeometry.setAttribute('position', emberPosition);
  emberGeometry.setAttribute('color', new BufferAttribute(emberColors, 3));
  const embers = new Points(
    emberGeometry,
    material(
      new PointsMaterial({
        size: 0.16,
        map: textures.ember,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  scene.add(embers);

  // A few bats circling high above, never within 9 units of the camera.
  const wingGeometry = geometry(new PlaneGeometry(0.55, 0.22));
  const wingMaterial = material(
    new MeshBasicMaterial({ color: palette.night.clone(), side: DoubleSide }),
  );
  const bats = Array.from({ length: BAT_COUNT }, (_, i) => {
    const bat = new Group();
    const left = new Mesh(wingGeometry, wingMaterial);
    left.position.x = -0.28;
    const right = new Mesh(wingGeometry, wingMaterial);
    right.position.x = 0.28;
    bat.add(left, right);
    scene.add(bat);
    return {
      bat,
      left,
      right,
      radius: 22 + (i % 3) * 3,
      height: 10 + (i % 4) * 1.2,
      speed: 0.12 + (i % 3) * 0.04,
      phase: i * 1.1,
    };
  });

  // One figure walking slowly to and fro in the far mist, always beyond the ring.
  const walkerHeight = 2.55;
  const walkerMaterial = material(
    new MeshStandardMaterial({
      map: textures.walker,
      color: palette.ghost.clone().lerp(palette.night, 0.35),
      transparent: true,
      alphaTest: 0.14,
      roughness: 0.9,
      metalness: 0.02,
      side: DoubleSide,
    }),
  );
  const walker = new Mesh(
    geometry(new PlaneGeometry(walkerHeight * 0.75, walkerHeight)),
    walkerMaterial,
  );
  scene.add(walker);

  const levels = new Map<Species, number>(species.map((s, i) => [s, i === 0 ? 1 : 0]));
  const colorScratch = new Color();
  let lastTime = 0;

  function update(frame: FrameState): void {
    const { time, dt } = frame;
    const pose = cameraPose(frame.yaw, frame.drift, frame.lean);
    camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);

    const cloud = cloudLight(time, frame.storm);
    moon.intensity = 1.1 + 0.6 * cloud;
    ambient.intensity = 0.55 + 0.12 * cloud;
    skyMaterial.color.copy(skyTint).multiplyScalar(0.8 + 0.2 * cloud);
    lantern.intensity = 30 * (0.85 + 0.15 * lanternLevel(time));

    for (const [index, spirit] of spirits.entries()) {
      const target = spirit.species === frame.selected ? 1 : 0;
      const before = levels.get(spirit.species) ?? 0;
      // While paused (dt 0) a choice shows at once: it answers a click, it is not ambient light.
      const level = dt === 0 ? target : approach(before, target, dt);
      levels.set(spirit.species, level);
      const phase = index * 0.9;
      const bob = 0.12 * Math.sin((2 * Math.PI * time) / 5.5 + phase);
      spirit.sprite.position.y = SPIRIT_HEIGHT + bob;
      spirit.halo.position.y = SPIRIT_HEIGHT + bob;
      spirit.sprite.scale.setScalar(SPIRIT_SCALE + (SELECTED_SCALE - SPIRIT_SCALE) * level);
      colorScratch.copy(palette.ghost).lerp(palette.candle, level);
      spirit.sprite.material.color.copy(colorScratch);
      spirit.halo.material.color.copy(colorScratch);
      spirit.halo.material.opacity = 0.25 + 0.1 * spiritGlow(time, phase) + 0.4 * level;
    }

    for (const { mist, a, r, phase } of mists) {
      const sway = 0.8 * Math.sin(time / 18 + phase);
      mist.position.set(
        r * Math.sin(a) + sway * Math.cos(a),
        MIST_HEIGHT,
        r * Math.cos(a) - sway * Math.sin(a),
      );
    }

    if (dt > 0) {
      const rise = 0.18 * (time - lastTime);
      for (let i = 0; i < EMBER_COUNT; i += 1) {
        let y = (emberPositions[i * 3 + 1] ?? 0) + rise;
        if (y > 7.3) y -= 7;
        emberPositions[i * 3 + 1] = y;
      }
      emberPosition.needsUpdate = true;
    }
    lastTime = time;

    for (const b of bats) {
      const angle = time * b.speed + b.phase;
      b.bat.position.set(
        Math.cos(angle) * b.radius,
        b.height + Math.sin(time * 0.8 + b.phase) * 0.5,
        Math.sin(angle) * b.radius,
      );
      b.bat.rotation.y = -angle;
      const flap = Math.sin(time * 6 + b.phase) * 0.6;
      b.left.rotation.z = flap;
      b.right.rotation.z = -flap;
    }

    // Opposite the camera, at radius 11, pacing 28 degrees either way over about 100 s.
    const pace = time * 0.062;
    const walkAngle = rad(frame.yaw + 180 + 28 * Math.sin(pace));
    walker.position.set(
      11 * Math.sin(walkAngle),
      walkerHeight * 0.48 + Math.abs(Math.sin(time * 3.2)) * 0.04,
      11 * Math.cos(walkAngle),
    );
    walker.scale.x = Math.cos(pace) >= 0 ? 1 : -1;

    for (const object of billboards) faceCamera(object, camera);
    faceCamera(walker, camera);
  }

  function pick(raycaster: Raycaster): Species | null {
    raycaster.camera = camera;
    scene.updateMatrixWorld();
    const targets = spirits.flatMap((s) => [s.sprite, s.stone]);
    const hit = raycaster.intersectObjects(targets, false)[0];
    const value: unknown = hit?.object.userData['species'];
    return species.find((s) => s === value) ?? null;
  }

  function dispose(): void {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of ownedTextures) t.dispose();
    geometries.clear();
    materials.clear();
    ownedTextures.clear();
    scene.clear();
  }

  update({ time: 0, dt: 0, yaw: 0, drift: 0, selected: species[0] ?? 'Faded', storm: [] });
  const wanderers = [walker, ...bats.map((b) => b.bat)];
  return { scene, camera, spirits, wanderers, update, pick, dispose };
}
