# Credits and third-party notices

A11y Ghost Hunt is MIT-licensed (see LICENSE). It ships the following third-party material.

## Fonts (SIL Open Font License 1.1)

Self-hosted from the same origin, Latin subset only.

- **Barlow Condensed** (display, weights 700 and 800, static files): Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow). From `@fontsource/barlow-condensed` 5.3.0 (license `OFL-1.1` in the npm metadata; the package has no install script).
- **Geist** (variable `wght` file): Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font). From `@fontsource-variable/geist` 5.3.0.
- **Geist Mono** (variable `wght` file): Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font). From `@fontsource-variable/geist-mono` 5.3.0.

These Font Software files are licensed under the SIL Open Font License, Version 1.1. The license text is in each package's `LICENSE` file under `node_modules/@fontsource/barlow-condensed/` and `node_modules/@fontsource-variable/<family>/`, and at https://openfontlicense.org. The fonts are not sold on their own, and their names are not used to endorse this project.

Newsreader (Copyright 2020 The Newsreader Project Authors, OFL 1.1) was the display face until brand v2 (2026-12-03). It is no longer built into the app or the landing page.

## Accessibility engine (MPL 2.0)

**axe-core** 4.14.1, Copyright (c) 2015 - 2026 Deque Systems, Inc. (https://github.com/dequelabs/axe-core). Bundled unchanged into the tool and the CLI, never into the landing page. Licensed under the Mozilla Public License 2.0; the license header is kept in the bundled file and the full text is at https://www.mozilla.org/MPL/2.0/.

## Icons (ISC, with some MIT icons from Feather)

**Lucide** (`lucide-react` 1.84.0), imported one icon at a time. Some Lucide icons derive from the Feather project (MIT). The full upstream license file follows.

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Agent skills (reference material for Kiro, not shipped in the app)

Vendored unchanged under `.kiro/skills/`, Markdown and license files only. Each folder has a `SOURCE.md` with the commit and notes, and a copy of its repository's license file. None of this is bundled into the app or the landing page.

- **modern-web-guidance** (`.kiro/skills/modern-web-guidance/`): from https://github.com/GoogleChrome/modern-web-guidance, `skills/modern-web-guidance/`, commit `9eb7c2884b645e85d6da1731fcaa96f5146f01a6`. Apache License 2.0; the full text is in `.kiro/skills/modern-web-guidance/LICENSE`.
- **motion-design** (`.kiro/skills/motion-design/`): from https://github.com/LottieFiles/motion-design-skill, `skills/motion-design/`, commit `d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb`. MIT License, Copyright (c) 2025 LottieFiles.
- **gsap-core**, **gsap-timeline**, **gsap-performance** (`.kiro/skills/gsap-*/`): from https://github.com/greensock/gsap-skills, `skills/gsap-core/`, `skills/gsap-timeline/`, `skills/gsap-performance/`, commit `aed9cfd3277740755f6bfc1155c7aa645403b760`. MIT License, Copyright (c) 2026 GreenSock. The license covers the skill text; the `gsap` library itself is not used by this project.
- **cast** (`.kiro/skills/cast/`): from https://github.com/AThevon/genjutsu, `skills/cast/`, commit `a22540b623590505879d6489dd03d7f3072bce05`. MIT License, Copyright (c) 2026 Adrien Thevon.
- **frontend-design** (`.kiro/skills/frontend-design/`): from https://github.com/anthropics/skills, `skills/frontend-design/`, commit `6e83444ffacecd38b93d1be8381967de84a427f6`. Apache License 2.0; the full text is in `.kiro/skills/frontend-design/LICENSE.txt`, the skill folder's own license file. The repository has no NOTICE file.

The MIT-licensed folders carry their license text in their own `LICENSE` file, as the MIT License requires.
