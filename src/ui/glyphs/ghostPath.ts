/**
 * The shared ghost silhouette of the species glyphs (design-system.md, "Species glyphs"): a domed
 * head and a hem of three scallops, 17 units wide, in a 32 by 32 viewBox. A plain module with no
 * imports, so the extension's Overlay can draw the same ghost without pulling React into the
 * content script (spec 07 task 3.4). GlyphSprite.tsx draws it for the web app and the side panel.
 */
export const GHOST =
  'M16 3.5C11 3.5 7.5 7.4 7.5 12.4V27.5L10.33 25.25L13.17 27.5L16 25.25L18.83 27.5L21.67 25.25L24.5 27.5V12.4C24.5 7.4 21 3.5 16 3.5Z';
