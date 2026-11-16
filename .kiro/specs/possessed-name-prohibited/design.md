# Design: name-prohibited

Rule file: `packages/engine/src/rules/name-prohibited.js`.

1. Select `[aria-label], [aria-labelledby]`. Keep elements where `aria-label` is non-empty after trim, or `aria-labelledby` has at least one id token.
2. Skip elements that are, or are inside, `aria-hidden="true"` or `hidden`.
3. Role: `getRole` from `dom-accessibility-api` (via `effectiveRole` in `a11y.js`).
   - `getRole` 0.7 returns `null` for elements whose implicit role it does not map, including `div`, `span`, `p`, `code`, `em`, `strong`, `del`, `ins`, `sub`, `sup`, `caption`. When `getRole` returns `null`, `effectiveRole` fills in the HTML-AAM implicit role: `div`, `span`, `a` without `href`, `b`, `i`, `u`, `s`, `small`, `bdi`, `bdo`, `data`, `pre`, `q`, `samp` give `generic`; `code` gives `code`; `del` gives `deletion`; `em` gives `emphasis`; `ins` gives `insertion`; `p` gives `paragraph`; `strong` gives `strong`; `sub` gives `subscript`; `sup` gives `superscript`; `caption` gives `caption`.
   - `role="none"` or `role="presentation"` together with `aria-label`: `getRole` applies the presentational conflict rule and returns the implicit role. For a `span` that is `generic`, still unnamed. For a `button` it is `button`, which may be named.
4. If the role is in the prohibited set, report.
5. `checkerSees`: `has <attr>: "<value>"` (key `checkerLabelAttribute`, `attr` is `aria-label` or `aria-labelledby`, value is the attribute value or the referenced text). `readerSays`: `approximateSpeech(visibleText(el), "")`, the content that is read instead. `visibleText` is the element's own text.
6. Message key `nameProhibited` with `attr`, `name` and `role`.

Fixtures: `fixtures/name-prohibited/possessed.html` (`span` with `aria-label="More info"` around "ⓘ", `div` with `aria-labelledby`, `p` with `aria-label`, `strong` with `aria-label`) and `real.html` (`span role="img" aria-label="More info"`, `role="group"` with `aria-labelledby`, visually hidden text inside the `p`, plain `strong`).
