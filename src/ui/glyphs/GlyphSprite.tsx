/**
 * The inline SVG sprite for the species glyphs (design-system.md, spec 04 task 6.1).
 * PLACEHOLDER: one shared ghost silhouette so `<use href="#glyph-placeholder">` already works.
 * Task 6.1 replaces it with the ten species symbols. Not part of the Lucide icon family.
 */
export function GlyphSprite() {
  return (
    <svg className="glyph-sprite" width="0" height="0" aria-hidden="true" focusable="false">
      <symbol id="glyph-placeholder" viewBox="0 0 32 32">
        <path
          d="M16 3C10.5 3 7 7.2 7 12.5V28l3-2.5 3 2.5 3-2.5 3 2.5 3-2.5 3 2.5V12.5C25 7.2 21.5 3 16 3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="12.5" cy="13" r="1.5" fill="currentColor" />
        <circle cx="19.5" cy="13" r="1.5" fill="currentColor" />
      </symbol>
    </svg>
  );
}
