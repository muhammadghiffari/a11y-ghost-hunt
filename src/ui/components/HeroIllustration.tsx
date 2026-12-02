/**
 * An original drawing for the first screen: a ghost rising out of a page of HTML and pointing at
 * a haunted line, whose markers echo the impact styles of the Stage (dashed, solid). Decorative,
 * so the whole figure is hidden from assistive technology. Colors come from CSS classes.
 *
 * Three stacked layers share one box: the page (static), the ghost's shadow and the ghost. Only
 * the ghost and its shadow move (spec 04 R6.1, "ghost bob"), and only when motion is allowed.
 */
export function HeroIllustration() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg className="hero-art__page" viewBox="0 0 360 320" focusable="false">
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
        <circle className="hero-art__spark" cx="196" cy="58" r="3" />
        <circle className="hero-art__spark" cx="336" cy="74" r="2.5" />
        <circle className="hero-art__spark" cx="326" cy="236" r="3.5" />
        <circle className="hero-art__spark" cx="178" cy="34" r="2" />
      </svg>
      <span className="hero-art__shadow" />
      <svg className="hero-art__ghost" viewBox="150 36 172 210" focusable="false">
        <path
          className="hero-art__body"
          d="M258 44C290 44 314 70 314 104L314 178C314 196 309 210 302 222Q290 240 278 222Q266 240 254 222Q242 240 230 222Q218 240 206 222C203 214 202 200 202 186L202 160C190 162 178 170 170 180C166 185 158 184 158 178C158 170 176 152 202 146L202 104C202 70 226 44 258 44Z"
        />
        <ellipse className="hero-art__face" cx="238" cy="104" rx="7" ry="10" />
        <ellipse className="hero-art__face" cx="272" cy="104" rx="7" ry="10" />
        <ellipse className="hero-art__face" cx="254" cy="130" rx="5" ry="6.5" />
      </svg>
    </div>
  );
}
