# Sources of the detailed fix guides

This file records where the data behind the guides in `src/exorcism/guidanceDetail.ts` came from, and what was and was not checked (spec 03, Requirement 4.4, task 11.7). `tests/exorcism/guidanceDetail.test.ts` fails when a guide links a URL that is not listed here.

## The WCAG 2.2 table (`src/core/wcag22.ts`)

- **Source named:** the W3C Recommendation, https://www.w3.org/TR/WCAG22/.
- **Fetched:** no. The branch `feat/fix-guides` ran on 2026-12-04 in a cloud sandbox whose rule allowed network access to package registries and the Playwright browser download only, so the W3C page was not read. The table was written from the structure of the Recommendation.
- **Checked offline instead (by test):** 86 criteria, unique and in document order; 31 at level A, 24 at AA and 31 at AAA; the nine criteria new in 2.2 present; 4.1.1 Parsing absent and listed as obsolete; every WCAG tag of the installed axe-core 4.14.1 known to the table; the names the landing page already cites (`src/landing/wcagNames.ts`) equal; every Understanding slug follows the criterion name.
- **Not checked:** the exact W3C wording of each name and each level against the Recommendation. A person with web access should compare the table with the Recommendation's list of success criteria and record the date here.

## Source URLs

**None of these URLs was fetched or checked for a 200 answer.** The same sandbox rule applies. Tests check only their form: https, a host on the allowlist (`www.w3.org`, `dequeuniversity.com`, `developer.mozilla.org`), and the URL shape of their kind. The axe links are also equal to the `helpUrl` that axe-core 4.14.1 itself gives each rule, without its query string. MDN links use the older `/en-US/docs/Web/HTML/Element/...` style paths, which MDN may now redirect.

To verify: request each URL, follow redirects, and record the final status and the date in the last column. Replace any URL that does not end in a 200 answer in the guide, not here.

| URL | Kind | Used by | Status |
|---|---|---|---|
| https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | w3c-understanding | color-contrast | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html | w3c-understanding | list; listitem; definition-list; dlitem | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/keyboard-no-exception.html | w3c-understanding | scrollable-region-focusable | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html | w3c-understanding | scrollable-region-focusable | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html | w3c-understanding | html-has-lang; html-lang-valid, valid-lang; html-xml-lang-mismatch | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/language-of-parts.html | w3c-understanding | html-lang-valid, valid-lang | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html | w3c-understanding | link-name; area-alt | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html | w3c-understanding | button-name; link-name; label; select-name; input-image-alt; frame-title; aria-*-name; nested-interactive; aria-hidden-focus; area-alt; aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html | w3c-understanding | image-alt; input-image-alt; aria-*-name; role-img-alt; svg-img-alt; object-alt | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html | w3c-understanding | document-title | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html | w3c-understanding | meta-viewport; meta-viewport-large | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | w3c-understanding | target-size | not verified |
| https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html | w3c-understanding | link-in-text-block | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA11 | w3c-technique | landmark-one-main; region; landmark-unique | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA14 | w3c-technique | button-name | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA16 | w3c-technique | aria-*-name | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA6 | w3c-technique | aria-*-name; role-img-alt | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA8 | w3c-technique | link-name | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/failures/F44 | w3c-technique | tabindex | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/failures/F65 | w3c-technique | image-alt; area-alt | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/failures/F68 | w3c-technique | button-name; label | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/failures/F73 | w3c-technique | link-in-text-block | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/failures/F89 | w3c-technique | link-name | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/general/G18 | w3c-technique | color-contrast | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/general/G183 | w3c-technique | link-in-text-block | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/general/G88 | w3c-technique | document-title | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H25 | w3c-technique | document-title | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H30 | w3c-technique | link-name | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H36 | w3c-technique | input-image-alt | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H37 | w3c-technique | image-alt | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H40 | w3c-technique | definition-list; dlitem | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H42 | w3c-technique | heading-order; empty-heading; page-has-heading-one | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H44 | w3c-technique | label; select-name | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H48 | w3c-technique | list; listitem | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H57 | w3c-technique | html-has-lang; html-lang-valid, valid-lang; html-xml-lang-mismatch | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H58 | w3c-technique | html-lang-valid, valid-lang | not verified |
| https://www.w3.org/WAI/WCAG22/Techniques/html/H64 | w3c-technique | frame-title | not verified |
| https://www.w3.org/WAI/ARIA/apg/patterns/button/ | apg | button-name | not verified |
| https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/ | apg | landmark-one-main; region; landmark-unique; landmark-no-duplicate-main | not verified |
| https://www.w3.org/WAI/ARIA/apg/practices/names-and-descriptions/ | apg | aria-*-name | not verified |
| https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/ | apg | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes | mdn | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-hidden | mdn | aria-hidden-focus | not verified |
| https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles | mdn | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/img_role | mdn | role-img-alt | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/a | mdn | link-name | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/area | mdn | area-alt | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button | mdn | button-name; nested-interactive | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dl | mdn | definition-list; dlitem | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements | mdn | heading-order; empty-heading; page-has-heading-one | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/iframe | mdn | frame-title | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/img | mdn | image-alt | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/image | mdn | input-image-alt | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/label | mdn | label | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/li | mdn | listitem | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/main | mdn | landmark-one-main; landmark-no-duplicate-main | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/object | mdn | object-alt | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/select | mdn | select-name | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/title | mdn | document-title | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Element/ul | mdn | list | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/lang | mdn | html-has-lang; html-lang-valid, valid-lang | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/tabindex | mdn | tabindex; scrollable-region-focusable | not verified |
| https://developer.mozilla.org/en-US/docs/Web/HTML/Viewport_meta_tag | mdn | meta-viewport; meta-viewport-large | not verified |
| https://developer.mozilla.org/en-US/docs/Web/SVG/Element/title | mdn | svg-img-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/area-alt | axe | area-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-allowed-attr | axe | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-command-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-dialog-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-hidden-focus | axe | aria-hidden-focus | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-input-field-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-meter-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-progressbar-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-required-attr | axe | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-roles | axe | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-tab-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-toggle-field-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-tooltip-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-treeitem-name | axe | aria-*-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/aria-valid-attr | axe | aria-allowed-attr, aria-required-attr, aria-roles, aria-valid-attr | not verified |
| https://dequeuniversity.com/rules/axe/4.14/button-name | axe | button-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/color-contrast | axe | color-contrast | not verified |
| https://dequeuniversity.com/rules/axe/4.14/definition-list | axe | definition-list | not verified |
| https://dequeuniversity.com/rules/axe/4.14/dlitem | axe | dlitem | not verified |
| https://dequeuniversity.com/rules/axe/4.14/document-title | axe | document-title | not verified |
| https://dequeuniversity.com/rules/axe/4.14/empty-heading | axe | empty-heading | not verified |
| https://dequeuniversity.com/rules/axe/4.14/frame-title | axe | frame-title | not verified |
| https://dequeuniversity.com/rules/axe/4.14/heading-order | axe | heading-order | not verified |
| https://dequeuniversity.com/rules/axe/4.14/html-has-lang | axe | html-has-lang | not verified |
| https://dequeuniversity.com/rules/axe/4.14/html-lang-valid | axe | html-lang-valid, valid-lang | not verified |
| https://dequeuniversity.com/rules/axe/4.14/html-xml-lang-mismatch | axe | html-xml-lang-mismatch | not verified |
| https://dequeuniversity.com/rules/axe/4.14/image-alt | axe | image-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/input-image-alt | axe | input-image-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/label | axe | label | not verified |
| https://dequeuniversity.com/rules/axe/4.14/landmark-no-duplicate-main | axe | landmark-no-duplicate-main | not verified |
| https://dequeuniversity.com/rules/axe/4.14/landmark-one-main | axe | landmark-one-main | not verified |
| https://dequeuniversity.com/rules/axe/4.14/landmark-unique | axe | landmark-unique | not verified |
| https://dequeuniversity.com/rules/axe/4.14/link-in-text-block | axe | link-in-text-block | not verified |
| https://dequeuniversity.com/rules/axe/4.14/link-name | axe | link-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/list | axe | list | not verified |
| https://dequeuniversity.com/rules/axe/4.14/listitem | axe | listitem | not verified |
| https://dequeuniversity.com/rules/axe/4.14/meta-viewport | axe | meta-viewport | not verified |
| https://dequeuniversity.com/rules/axe/4.14/meta-viewport-large | axe | meta-viewport-large | not verified |
| https://dequeuniversity.com/rules/axe/4.14/nested-interactive | axe | nested-interactive | not verified |
| https://dequeuniversity.com/rules/axe/4.14/object-alt | axe | object-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/page-has-heading-one | axe | page-has-heading-one | not verified |
| https://dequeuniversity.com/rules/axe/4.14/region | axe | region | not verified |
| https://dequeuniversity.com/rules/axe/4.14/role-img-alt | axe | role-img-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/scrollable-region-focusable | axe | scrollable-region-focusable | not verified |
| https://dequeuniversity.com/rules/axe/4.14/select-name | axe | select-name | not verified |
| https://dequeuniversity.com/rules/axe/4.14/svg-img-alt | axe | svg-img-alt | not verified |
| https://dequeuniversity.com/rules/axe/4.14/tabindex | axe | tabindex | not verified |
| https://dequeuniversity.com/rules/axe/4.14/target-size | axe | target-size | not verified |
| https://dequeuniversity.com/rules/axe/4.14/valid-lang | axe | html-lang-valid, valid-lang | not verified |
