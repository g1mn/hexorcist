# Tasks: possessed field patterns

## Shared
- [x] S1. `packages/engine/src/rendered.js` and `packages/engine/src/data/hidden-state.json` (design 1, 2)
- [x] S2. Generated rule registry and `wire-new-rule` hook (design intro)
- [x] S3. `packages/engine/src/aria.js`: global ARIA attributes and the presentational-role conflict rule shared by blocks 8 and 9 (design 5.3)
- [x] S4. `selectorOf` gives `html` for the root element and an attribute selector for ids that are not plain identifiers (found by `property: never-throws-well-formed`)

## Block 6: `hidden-visible-content`
- [x] 6a. Fixtures `possessed.html` (visible nav list with `aria-hidden` and `tabindex="-1"` links, a hidden paragraph, a rating without a duplicate) and `real.html` (6.2)
- [x] 6b. Implement `rules/hidden-visible-content.js` (6.2, 6.3, 6.4)
- [x] 6c. Messages, checker view, reader texts and fix hint in all 10 locale files (6.4)
- [x] 6d. Test: every possessed case flagged, real file clean (6.2)
- [x] 6e. Tests: one per unchanged item (6.5, 6.6, 6.7, 6.8, 6.9)
- [x] 6f. Property `property: aria-hidden-visible-content` (6.2, 6.5)

## Block 7: `interactive-tabindex-removed`
- [x] 7a. Fixtures `possessed.html` (the same nav list, a button, an input) and `real.html` (7.2)
- [x] 7b. Implement `rules/interactive-tabindex-removed.js` (7.2, 7.3, 7.4)
- [x] 7c. Messages, checker view, reader text and fix hint in all 10 locale files (7.4)
- [x] 7d. Test: every possessed case flagged, real file clean (7.2, 7.3)
- [x] 7e. Tests: one per unchanged item (7.5, 7.6, 7.7, 7.8, 7.9)

## Block 8: `presentational-image-alt`
- [x] 8a. Fixtures (8.2)
- [x] 8b. Implement the rule (8.2)
- [x] 8c. Locale values in all 10 languages
- [x] 8d. Tests: possessed and real (8.2)
- [x] 8e. Tests: one per unchanged item (8.3 to 8.7)

## Block 9: `role-strips-semantics`
- [x] 9a. Fixtures (9.2, 9.3)
- [x] 9b. Implement the rule with the conflict rule (9.2, 9.3, 9.4)
- [x] 9c. Locale values in all 10 languages
- [x] 9d. Tests: possessed and real (9.2, 9.3)
- [x] 9e. Tests: one per unchanged item (9.5 to 9.10)

## Block 10: `broken-idref`
- [x] 10a. Fixtures (10.2, 10.3)
- [x] 10b. Implement the rule (10.2, 10.3, 10.4)
- [x] 10c. Locale values in all 10 languages
- [x] 10d. Tests: possessed and real (10.2, 10.3)
- [x] 10e. Tests: one per unchanged item (10.5 to 10.8)

## Block 11: `lang-mismatch`
- [x] 11a. `packages/engine/src/data/lang-scripts.json` (design 8)
- [x] 11b. Fixtures (11.2, 11.3)
- [x] 11c. Implement the rule (11.2, 11.3)
- [x] 11d. Locale values in all 10 languages
- [x] 11e. Tests: possessed and real (11.2, 11.3)
- [x] 11f. Tests: one per unchanged item (11.4 to 11.8)

## Block 12: `symbol-only-name`
- [x] 12a. `packages/engine/src/data/symbol-names.json` (design 9)
- [x] 12b. Fixtures (12.2)
- [x] 12c. Implement the rule (12.2, 12.3)
- [x] 12d. Locale values in all 10 languages
- [x] 12e. Tests: possessed and real (12.2)
- [x] 12f. Tests: one per unchanged item (12.4 to 12.8)

## Properties over all twelve rules
- [x] P1. `property: never-throws-well-formed`: grammar of small documents (27 tags, ARIA roles, `aria-*` with id references, `tabindex` -2 to 3, `alt`, `title`, `lang`, duplicate ids, `hidden`, inline `display:none`, depth up to 5); the engine never throws, every finding has a registry rule, verdict `possessed`, a selector that matches an element on re-parse, string views, and the report has `approximate: true`
- [x] P2. `property: non-semantic-invariance`: comments between elements, whitespace between block siblings, reversed attribute order and consistent class renaming (except the hidden-state and visually-hidden classes) do not change the multiset of (rule, element position)
- [x] P3. Regression test for the saved counterexample `packages/engine/test/counterexamples/never-throws-well-formed.json` (S4)
