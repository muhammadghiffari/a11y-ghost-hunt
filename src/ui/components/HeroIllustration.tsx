/**
 * The first screen's drawing: a page of HTML whose haunted lines carry markers that echo the
 * impact styles of the Stage (dashed, solid), and the painted ghost (public/art/hero-ghost.webp)
 * waving at it from the left. Decorative, so the whole figure is hidden from assistive technology. Colors
 * and the image come from CSS (components.css, art.css).
 *
 * Layers in one box: the page (static) and the spirit, which holds the ghost's shadow and the
 * ghost. The spirit is blended with `screen`, so the image's black background disappears. Only
 * the ghost and its shadow bob (spec 04 R6.1, "ghost bob"), and only when motion is allowed.
 */
export function HeroIllustration() {
  return (
    <div className="hero-art" aria-hidden="true">
      {/* The viewBox is cropped to the page panel (plus its stroke), so CSS places it freely. */}
      <svg className="hero-art__page" viewBox="18 90 236 200" focusable="false">
        <rect className="hero-art__frame" x="20" y="92" width="232" height="196" rx="14" />
        <path className="hero-art__rule" d="M20 120H252" />
        <circle className="hero-art__dot" cx="38" cy="106" r="4" />
        <circle className="hero-art__dot" cx="52" cy="106" r="4" />
        <circle className="hero-art__dot" cx="66" cy="106" r="4" />
        <rect className="hero-art__tag" x="40" y="138" width="44" height="9" rx="4.5" />
        <rect className="hero-art__code" x="92" y="138" width="96" height="9" rx="4.5" />
        <rect className="hero-art__code" x="56" y="158" width="124" height="9" rx="4.5" />
        <rect
          className="hero-art__code hero-art__code--moderate"
          x="56"
          y="178"
          width="72"
          height="9"
          rx="4.5"
        />
        <rect className="hero-art__code" x="136" y="178" width="40" height="9" rx="4.5" />
        <rect className="hero-art__tag" x="40" y="198" width="52" height="9" rx="4.5" />
        <rect className="hero-art__code" x="100" y="198" width="64" height="9" rx="4.5" />
        <rect className="hero-art__code" x="56" y="218" width="40" height="9" rx="4.5" />
        <rect
          className="hero-art__code hero-art__code--critical"
          x="104"
          y="218"
          width="80"
          height="9"
          rx="4.5"
        />
        <rect className="hero-art__code" x="56" y="238" width="112" height="9" rx="4.5" />
        <rect className="hero-art__tag" x="40" y="258" width="60" height="9" rx="4.5" />
        <rect
          className="hero-art__marker hero-art__marker--moderate"
          x="49"
          y="171"
          width="86"
          height="23"
          rx="8"
        />
        <rect
          className="hero-art__marker hero-art__marker--critical"
          x="97"
          y="211"
          width="94"
          height="23"
          rx="8"
        />
      </svg>
      <span className="hero-art__spirit">
        <span className="hero-art__shadow" />
        <span className="hero-art__ghost" />
      </span>
    </div>
  );
}
