---
inclusion: auto
name: axe-rules-cheatsheet
description: Mapping of axe-core rule ids to WCAG criteria, ghost species and exorcism recipe modes (auto, assisted, manual) with fix notes. Use when editing species mapping, exorcism recipes, demo pages or ledger guidance text.
---
# axe rule cheatsheet

Exorcism modes: **auto** = deterministic and safe, no input needed. **assisted** = needs a human-provided value (we never invent content). **manual** = explanation only.

| axe rule id | WCAG SC | Species | Mode | Fix |
|---|---|---|---|---|
| color-contrast | 1.4.3 | Faded | auto | Set inline `color` to the nearest same-hue color meeting axe's `expectedContrastRatio` (4.5:1 normal text, 3:1 large text). Needs axe `fgColor`/`bgColor` data; otherwise manual. |
| link-in-text-block | 1.4.1 | Faded | auto | Add `text-decoration: underline` to the link. |
| meta-viewport | 1.4.4 | Shackle | auto | Remove `user-scalable` and `maximum-scale` from the viewport `content`. |
| tabindex | best practice | Poltergeist | auto | Remove positive `tabindex` from natively focusable elements, else set `0`. |
| scrollable-region-focusable | 2.1.1 | Poltergeist | auto | Add `tabindex="0"` to the scrollable element. |
| html-has-lang | 3.1.1 | Babel | assisted | Set `lang` on `<html>` from a user-chosen code (default `en`). |
| document-title | 2.4.2 | Nameless | assisted | Add or fill `<title>` with user text (prefill from first `h1`). |
| image-alt | 1.1.1 | Nameless | assisted | User picks "Decorative" (`alt=""`) or types alt text. |
| button-name, link-name, select-name | 4.1.2 (link-name also 2.4.4) | Nameless | assisted | User text goes into `aria-label`. A visible label is better; `aria-label` is the smallest safe change. |
| label | 1.3.1, 4.1.2 | Nameless | assisted | User text into `aria-label`, prefilled from `placeholder` or `name`. |
| input-image-alt, role-img-alt, svg-img-alt, object-alt, area-alt, aria-*-name, frame-title | 1.1.1 / 4.1.2 | Nameless | manual | Explain; point to the axe rule page. |
| heading-order, empty-heading, page-has-heading-one | best practice / 1.3.1 | Lost | manual | Explain heading structure. |
| landmark-one-main, landmark-unique, landmark-no-duplicate-main, region, bypass, list, listitem, definition-list, dlitem | 1.3.1 / 2.4.1 | Lost | manual | Explain landmark and list structure. |
| nested-interactive, focus-order-semantics, aria-hidden-focus | 4.1.2 / 2.1.1 | Poltergeist | manual | Explain. |
| aria-* (allowed-attr, required-attr, roles, valid-attr, ...) | 4.1.2 | Hex | manual | Explain; link to ARIA authoring guidance. |
| target-size | 2.5.8 | Imp | manual | Minimum 24x24 CSS px target (or spacing). |
| html-lang-valid, html-xml-lang-mismatch, valid-lang | 3.1.1 / 3.1.2 | Babel | manual | Explain valid BCP 47 codes. |
| duplicate-id, duplicate-id-active, duplicate-id-aria | 4.1.1 (obsolete in WCAG 2.2) | Doppelganger | manual | IDs must be unique. |
| meta-viewport-large | 1.4.4 | Shackle | manual | Allow scaling up to at least 500%. |
| anything else | n/a | Wisp | manual | Show axe `help` and `helpUrl`. |

Notes
- Species are looked up by exact rule id first; any other id starting with `aria-` is Hex; everything else is Wisp.
- Never apply a recipe when the axe target is not a single selector that resolves to exactly one element.
- Recipes change attributes only (plus adding `<title>`). They never delete or reorder elements or change visible text.
