import fc from 'fast-check';
import {
  Color,
  Mesh,
  Points,
  Raycaster,
  Sprite,
  Texture,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../../src/core/constants';
import type { Species } from '../../../src/core/types';
import { spiritYaw } from '../../../src/landing/graveyard/layout';
import {
  buildGraveyard,
  type FrameState,
  type GraveyardTextures,
} from '../../../src/landing/graveyard/scene';
import { numRuns } from '../../numRuns';

// The 3D scene without a renderer (three.js runs in Node): it is built from the textures handed
// in, it frees everything it owns on dispose, a click on a spirit picks that species, and
// nothing in it comes near the camera (no lunge, no chase).

function textures(): GraveyardTextures {
  const t = (): Texture => new Texture();
  return {
    sky: t(),
    stone: t(),
    tree: t(),
    lantern: t(),
    walker: t(),
    ground: t(),
    mist: t(),
    shadow: t(),
    ember: t(),
    halo: t(),
    glyphs: new Map<Species, Texture>(SPECIES.map((s) => [s, t()])),
  };
}

const PALETTE = {
  night: new Color(0.02, 0.03, 0.04),
  ghost: new Color(0.49, 0.89, 0.94),
  candle: new Color(1, 0.42, 0.1),
};

function frame(partial: Partial<FrameState>): FrameState {
  return { time: 0, dt: 0, yaw: 0, drift: 0.5, selected: 'Faded', storm: [], ...partial };
}

function owned(root: Object3D): {
  geometries: Set<BufferGeometry>;
  materials: Set<Material>;
  maps: Set<Texture>;
} {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const maps = new Set<Texture>();
  root.traverse((object) => {
    // three.js gives every Sprite one shared quad of its own module; it is not the scene's.
    if (object instanceof Mesh || object instanceof Points) {
      geometries.add(object.geometry as BufferGeometry);
    }
    if (object instanceof Mesh || object instanceof Sprite || object instanceof Points) {
      const material = object.material as Material | Material[];
      for (const m of Array.isArray(material) ? material : [material]) {
        materials.add(m);
        const map = (m as Material & { map?: Texture | null }).map;
        if (map instanceof Texture) maps.add(map);
      }
    }
  });
  return { geometries, materials, maps };
}

describe('buildGraveyard', () => {
  it('puts the ten species on their graves, in SPECIES order, each with its own glyph', () => {
    const given = textures();
    const world = buildGraveyard(given, PALETTE, SPECIES, 1.6);
    expect(world.spirits.map((s) => s.species)).toEqual([...SPECIES]);
    for (const spirit of world.spirits) {
      expect(spirit.sprite.material.map).toBe(given.glyphs.get(spirit.species));
      expect(spirit.sprite.position.y).toBeGreaterThan(spirit.stone.position.y);
    }
    world.dispose();
  });

  it('frees every geometry, material and texture it owns, once, on dispose', () => {
    const given = textures();
    const world = buildGraveyard(given, PALETTE, SPECIES, 1.6);
    const { geometries, materials, maps } = owned(world.scene);
    const all = [
      ...geometries,
      ...materials,
      ...maps,
      given.sky,
      given.stone,
      given.tree,
      given.lantern,
      given.walker,
      given.ground,
      given.mist,
      given.shadow,
      given.ember,
      given.halo,
      ...given.glyphs.values(),
    ];
    const freed = new Map<object, number>();
    for (const item of new Set(all)) {
      freed.set(item, 0);
      item.addEventListener('dispose', () => {
        freed.set(item, (freed.get(item) ?? 0) + 1);
      });
    }
    expect(geometries.size).toBeGreaterThan(5);
    expect(materials.size).toBeGreaterThan(10);
    world.dispose();
    const counts = [...freed.values()];
    expect(counts.every((n) => n === 1)).toBe(true);
    expect(world.scene.children).toHaveLength(0);
  });

  it('a click on the spirit in front picks that species', () => {
    const world = buildGraveyard(textures(), PALETTE, SPECIES, 1.6);
    for (const [i, species] of SPECIES.entries()) {
      world.update(frame({ yaw: spiritYaw(i), selected: species }));
      world.camera.updateMatrixWorld();
      const spirit = world.spirits[i];
      if (spirit === undefined) throw new Error('missing spirit');
      const at = new Vector3().copy(spirit.sprite.position).project(world.camera);
      const raycaster = new Raycaster();
      raycaster.setFromCamera(new Vector2(at.x, at.y), world.camera);
      expect(world.pick(raycaster), species).toBe(species);
    }
    world.dispose();
  });

  it('lights the selected spirit in lantern orange and leaves the others in teal', () => {
    const world = buildGraveyard(textures(), PALETTE, SPECIES, 1.6);
    for (let i = 0; i < 120; i += 1) {
      world.update(frame({ time: i / 60, dt: 1 / 60, selected: 'Hex', yaw: spiritYaw(5) }));
    }
    for (const spirit of world.spirits) {
      const want = spirit.species === 'Hex' ? PALETTE.candle : PALETTE.ghost;
      const got = spirit.sprite.material.color;
      for (const channel of ['r', 'g', 'b'] as const) {
        expect(got[channel], `${spirit.species} ${channel}`).toBeCloseTo(want[channel], 9);
      }
    }
    world.dispose();
  });

  it('nothing comes near the camera: the walker and the bats keep their distance', () => {
    const world = buildGraveyard(textures(), PALETTE, SPECIES, 1.6);
    expect(world.wanderers.length).toBeGreaterThan(1);
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 3600, noNaN: true }),
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (time, yaw, drift) => {
          world.update(frame({ time, dt: 1 / 60, yaw, drift }));
          for (const object of world.wanderers) {
            expect(object.position.distanceTo(world.camera.position)).toBeGreaterThan(7);
          }
        },
      ),
      { numRuns: numRuns(300) },
    );
    world.dispose();
  });
});
