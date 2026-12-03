import { CanvasTexture, SRGBColorSpace, RepeatWrapping, type Texture } from 'three';
import type { Species } from '../../core/types';
import { glyphId } from '../../ui/glyphs/glyphId';
import { seededRandom } from './light';

/**
 * The textures the graveyard draws itself, on 2D canvases: the ground, the mist, the contact
 * shadow, the embers' dot, the spirits' halo, and each species glyph, drawn from the page's own
 * glyph sprite (GlyphSprite.tsx), so the 3D spirits are the same drawings as everywhere else.
 * Seeded, so the ground is the same on every visit. Part of the lazy chunk only.
 */

function canvas(size: number): { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement('canvas');
  el.width = size;
  el.height = size;
  const ctx = el.getContext('2d');
  if (ctx === null) throw new Error('graveyard: no 2D canvas');
  return { el, ctx };
}

function texture(el: HTMLCanvasElement, srgb: boolean): CanvasTexture {
  const t = new CanvasTexture(el);
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}

/** Damp earth: dark blotches and a little moss, after the reference's ground. Tiles. */
export function groundTexture(seed = 13): CanvasTexture {
  const random = seededRandom(seed);
  const { el, ctx } = canvas(512);
  ctx.fillStyle = 'rgb(7 14 21)';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i += 1) {
    const r = 8 + random() * 26;
    ctx.fillStyle = random() > 0.5 ? 'rgb(26 48 56 / 0.22)' : 'rgb(12 24 30 / 0.35)';
    ctx.beginPath();
    ctx.ellipse(random() * 512, random() * 512, r, r * 0.65, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgb(34 62 46 / 0.14)';
  for (let i = 0; i < 160; i += 1) {
    ctx.fillRect(random() * 512, random() * 512, 24 + random() * 40, 3);
  }
  const t = texture(el, true);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
}

/** A soft radial dab: the mist, the shadow under a grave, an ember, a spirit's halo. */
function radial(size: number, stops: readonly (readonly [number, string])[]): CanvasTexture {
  const { el, ctx } = canvas(size);
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return texture(el, true);
}

export function mistTexture(): CanvasTexture {
  return radial(128, [
    [0, 'rgb(72 128 146 / 0.16)'],
    [0.6, 'rgb(24 52 66 / 0.06)'],
    [1, 'rgb(8 18 26 / 0)'],
  ]);
}

export function shadowTexture(): CanvasTexture {
  return radial(128, [
    [0, 'rgb(2 5 9 / 0.85)'],
    [0.55, 'rgb(3 7 12 / 0.45)'],
    [1, 'rgb(3 7 12 / 0)'],
  ]);
}

/** White, so vertex colors tint it. */
export function emberTexture(): CanvasTexture {
  return radial(64, [
    [0, 'rgb(255 255 255 / 1)'],
    [0.32, 'rgb(255 255 255 / 0.75)'],
    [0.7, 'rgb(255 255 255 / 0.18)'],
    [1, 'rgb(255 255 255 / 0)'],
  ]);
}

/** White, so the sprite's color tints it (teal, or lantern orange when selected). */
export function haloTexture(): CanvasTexture {
  return radial(128, [
    [0, 'rgb(255 255 255 / 0.55)'],
    [0.45, 'rgb(255 255 255 / 0.18)'],
    [1, 'rgb(255 255 255 / 0)'],
  ]);
}

const GLYPH_SIZE = 256;

/** The glyph as a standalone SVG document, white, from the page's sprite symbol. */
function glyphSvg(symbol: Element): string {
  const serializer = new XMLSerializer();
  const body = [...symbol.childNodes].map((node) => serializer.serializeToString(node)).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${String(GLYPH_SIZE)}"` +
    ` height="${String(GLYPH_SIZE)}" color="white" style="color: white">${body}</svg>`
  );
}

async function drawGlyph(svg: string): Promise<CanvasTexture> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { el, ctx } = canvas(GLYPH_SIZE);
    // A glow drawn twice under the glyph, then the glyph itself, crisp.
    ctx.shadowColor = 'white';
    ctx.shadowBlur = 18;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(img, 24, 24, GLYPH_SIZE - 48, GLYPH_SIZE - 48);
    ctx.drawImage(img, 24, 24, GLYPH_SIZE - 48, GLYPH_SIZE - 48);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.drawImage(img, 24, 24, GLYPH_SIZE - 48, GLYPH_SIZE - 48);
    return texture(el, true);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A plain wisp for a glyph the sprite does not have (never expected; keeps the scene whole). */
function fallbackGlyph(): CanvasTexture {
  return radial(GLYPH_SIZE, [
    [0, 'rgb(255 255 255 / 0.9)'],
    [0.35, 'rgb(255 255 255 / 0.5)'],
    [1, 'rgb(255 255 255 / 0)'],
  ]);
}

/** One texture per species, from the sprite in this document. */
export async function glyphTextures(
  species: readonly Species[],
  doc: Document,
): Promise<Map<Species, Texture>> {
  const entries = await Promise.all(
    species.map(async (s): Promise<[Species, Texture]> => {
      const symbol = doc.getElementById(glyphId(s));
      if (symbol === null) return [s, fallbackGlyph()];
      try {
        return [s, await drawGlyph(glyphSvg(symbol))];
      } catch {
        return [s, fallbackGlyph()];
      }
    }),
  );
  return new Map(entries);
}
