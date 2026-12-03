/**
 * How long the first screen's one-time intro may run (art.css: the headline's rise and the
 * ghost's settle end before this). After it, the intro class is removed for good, so turning
 * motion off and on again never replays it. A Haunt ends it sooner (design pass, known issue 4).
 */
export const INTRO_MS = 1000;
