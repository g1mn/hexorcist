# Tasks: possessed field patterns

## Shared
- [x] S1. `packages/engine/src/rendered.js` and `packages/engine/src/data/hidden-state.json` (design 1, 2)
- [x] S2. Generated rule registry and `wire-new-rule` hook (design intro)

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
- [ ] 8a. Fixtures (8.2)
- [ ] 8b. Implement the rule (8.2)
- [ ] 8c. Locale values in all 10 languages
- [ ] 8d. Tests: possessed and real (8.2)
- [ ] 8e. Tests: one per unchanged item (8.3 to 8.7)

## Block 9: `role-strips-semantics`
- [ ] 9a. Fixtures (9.2, 9.3)
- [ ] 9b. Implement the rule with the conflict rule (9.2, 9.3, 9.4)
- [ ] 9c. Locale values in all 10 languages
- [ ] 9d. Tests: possessed and real (9.2, 9.3)
- [ ] 9e. Tests: one per unchanged item (9.5 to 9.10)

## Block 10: `broken-idref`
- [ ] 10a. Fixtures (10.2, 10.3)
- [ ] 10b. Implement the rule (10.2, 10.3, 10.4)
- [ ] 10c. Locale values in all 10 languages
- [ ] 10d. Tests: possessed and real (10.2, 10.3)
- [ ] 10e. Tests: one per unchanged item (10.5 to 10.8)

## Block 11: `lang-mismatch`
- [ ] 11a. `packages/engine/src/data/lang-scripts.json` (design 8)
- [ ] 11b. Fixtures (11.2, 11.3)
- [ ] 11c. Implement the rule (11.2, 11.3)
- [ ] 11d. Locale values in all 10 languages
- [ ] 11e. Tests: possessed and real (11.2, 11.3)
- [ ] 11f. Tests: one per unchanged item (11.4 to 11.8)

## Block 12: `symbol-only-name`
- [ ] 12a. `packages/engine/src/data/symbol-names.json` (design 9)
- [ ] 12b. Fixtures (12.2)
- [ ] 12c. Implement the rule (12.2, 12.3)
- [ ] 12d. Locale values in all 10 languages
- [ ] 12e. Tests: possessed and real (12.2)
- [ ] 12f. Tests: one per unchanged item (12.4 to 12.8)
