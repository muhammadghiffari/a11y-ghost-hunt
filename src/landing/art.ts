// The landing page's images in public/art (provenance: docs/ART_ASSETS.md). Same origin, under
// Vite's base, so they work under any VITE_BASE. Every one is decorative: empty alt or hidden.

export function artUrl(file: string, base: string = import.meta.env.BASE_URL): string {
  return `${base}art/${file}`;
}

/** The hero's moonlit graveyard in three widths, for srcset (1376 x 768 at full size). */
export const HERO_ART = {
  widths: [
    { file: 'moonlit-graveyard-small.webp', width: 640 },
    { file: 'moonlit-graveyard-medium.webp', width: 960 },
    { file: 'moonlit-graveyard-large.webp', width: 1376 },
  ],
  fallback: 'moonlit-graveyard-medium.webp',
  width: 1376,
  height: 768,
} as const;

/** The graveyard's sky: the 3D scene's panorama and the illustration's backdrop (1920 x 540). */
export const PANORAMA_ART = {
  widths: [
    { file: 'graveyard-panorama-small.webp', width: 960 },
    { file: 'graveyard-panorama-large.webp', width: 1920 },
  ],
  fallback: 'graveyard-panorama-small.webp',
  width: 1920,
  height: 540,
} as const;

/** The painted cut-outs (alpha), with their pixel sizes for width and height attributes. */
export const CUTOUTS = {
  tombstone: { file: 'tombstone.webp', width: 384, height: 512 },
  tree: { file: 'dead-tree.webp', width: 384, height: 512 },
  pumpkin: { file: 'pumpkin-lantern.webp', width: 320, height: 320 },
  walker: { file: 'ghoul-walking.webp', width: 300, height: 400 },
  bustGaunt: { file: 'bust-gaunt.webp', width: 420, height: 420 },
  bustHowling: { file: 'bust-howling.webp', width: 420, height: 420 },
} as const;

/** "a.webp 640w, b.webp 960w" for an <img srcset>. */
export function srcSet(
  widths: readonly { file: string; width: number }[],
  base: string = import.meta.env.BASE_URL,
): string {
  return widths.map((w) => `${artUrl(w.file, base)} ${String(w.width)}w`).join(', ');
}
