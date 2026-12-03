// Re-encodes the images the owner supplied inside the landing-page reference HTML (round 2 of
// PR #16) as WebP files in public/art. Provenance: docs/ART_ASSETS.md.
//
//   node scripts/reference-art.mjs <path to the reference .html>
//
// The reference keeps its images as base64 data URLs in `window.__A`. Each one used here is
// decoded, scaled with the browser's high-quality resampling and encoded as WebP by Chromium
// (canvas.toBlob), so no image package is needed: Playwright's Chromium is already a dev
// dependency. Alpha is kept for the painted cut-outs. Nothing is generated or downloaded.
//
// Left out on purpose (see docs/ART_ASSETS.md): the blindfolded bust (alty-clay.jpg) and the
// collared bust (tabby-clay.jpg), whose defining feature stands for a disability; the crouching
// figure (clay-crouch.webp), which wears the same iron collar; the lunging head
// (clay-lunge.webp), the reference's jump-scare texture; and the blood-glass overlay, a
// full-screen flash effect.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

/** source key in window.__A -> output file, target size and WebP quality (0 to 1). */
const OUTPUTS = [
  // The hero: the moonlit graveyard with jack-o'-lanterns, in three widths for srcset.
  { key: 'hero-teal-bg.jpg', out: 'moonlit-graveyard-small.webp', width: 640, quality: 0.74 },
  { key: 'hero-teal-bg.jpg', out: 'moonlit-graveyard-medium.webp', width: 960, quality: 0.72 },
  { key: 'hero-teal-bg.jpg', out: 'moonlit-graveyard-large.webp', width: 1376, quality: 0.7 },
  // The graveyard's sky: the 3D scene's panorama and the illustrated fallback's backdrop.
  { key: 'graveyard-pano.jpg', out: 'graveyard-panorama-small.webp', width: 960, quality: 0.7 },
  { key: 'graveyard-pano.jpg', out: 'graveyard-panorama-large.webp', width: 1920, quality: 0.66 },
  // Painted cut-outs with alpha.
  { key: 'tombstone-painted.webp', out: 'tombstone.webp', width: 384, quality: 0.76 },
  { key: 'dead-tree-painted.webp', out: 'dead-tree.webp', width: 384, quality: 0.74 },
  { key: 'pumpkin-lantern-painted.webp', out: 'pumpkin-lantern.webp', width: 320, quality: 0.76 },
  { key: 'clay-walk.webp', out: 'ghoul-walking.webp', width: 300, quality: 0.74 },
  // Two of the sculpted busts, on their own dark ground.
  { key: 'dimmy-clay.jpg', out: 'bust-gaunt.webp', width: 420, quality: 0.72 },
  { key: 'wraith-clay.jpg', out: 'bust-howling.webp', width: 420, quality: 0.72 },
];

const source = process.argv[2];
if (source === undefined) {
  console.error('usage: node scripts/reference-art.mjs <reference.html>');
  process.exit(2);
}

const html = readFileSync(source, 'utf8');
const block = /window\.__A\s*=\s*\{([\s\S]*?)\};/.exec(html)?.[1];
if (block === undefined) {
  console.error('reference-art: no window.__A image table in that file');
  process.exit(1);
}
const images = new Map(
  [...block.matchAll(/"([^"]+)"\s*:\s*"(data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=\s]+)"/g)].map(
    (m) => [m[1], m[2].replace(/\s+/g, '')],
  ),
);

const browser = await chromium.launch();
const page = await browser.newPage();
let total = 0;
for (const job of OUTPUTS) {
  const dataUrl = images.get(job.key);
  if (dataUrl === undefined) throw new Error(`reference-art: ${job.key} is not in the reference`);
  const encoded = await page.evaluate(
    async ({ dataUrl, width, quality }) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const height = Math.round((img.naturalHeight * width) / img.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      // Chromium keeps WebP alpha lossless, and the cut-outs' noisy soft edges made it most of
      // each file. Snapping alpha to 16 levels (and clearing the faintest) keeps the edges soft
      // and lets the lossless alpha compress.
      const pixels = ctx.getImageData(0, 0, width, height);
      let hasAlpha = false;
      for (let i = 3; i < pixels.data.length; i += 4) {
        if (pixels.data[i] < 255) hasAlpha = true;
        const a = pixels.data[i];
        pixels.data[i] = a < 10 ? 0 : Math.min(255, Math.round(a / 17) * 17);
      }
      if (hasAlpha) ctx.putImageData(pixels, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const b of bytes) binary += String.fromCharCode(b);
      return { base64: btoa(binary), width, height, from: `${img.naturalWidth}x${img.naturalHeight}` };
    },
    { dataUrl, width: job.width, quality: job.quality },
  );
  const path = `public/art/${job.out}`;
  writeFileSync(path, Buffer.from(encoded.base64, 'base64'));
  const size = statSync(path).size;
  total += size;
  console.log(
    `${job.out.padEnd(32)} ${String(encoded.width)}x${String(encoded.height)} from ${encoded.from} ${String(size).padStart(7)} B`,
  );
}
await browser.close();
console.log(`${'total'.padEnd(32)} ${String(total).padStart(31)} B`);
