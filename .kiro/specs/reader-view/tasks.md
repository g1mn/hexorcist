# Tasks: the reader view

- [x] 1. Fixes from the b08 page review: `#case-view` rhythm, count strings in all languages, icon link, result note for experimental rules, agent file (10.1 to 10.5)
- [x] 2. Spec: requirements, design, tasks
- [x] 3. `web/reader-view.js`: model, frame document, marks (1.2 to 1.5, 2.2, 3.1 to 3.3)
- [x] 4. `web/app.js` and `web/index.html`: toggle, frame, rows, keyboard, errors (1.1, 1.6 to 1.8, 2.1, 2.3, 2.4, 4.1 to 4.3, 5.1, 5.2)
- [x] 5. Locale keys for the reader view in `web/i18n/*.json` (3.4, 10.2)
- [x] 6. Tests: `web/test/reader-view.test.js` (1 to 5)
- [x] 7. `diffWords` in `packages/engine/src/diff.js`, word-level lines on the page, tests (6.1 to 6.5)
- [x] 8. Property `property: speech-diff-consistent` in `packages/engine/test/properties.test.js` (8.1, 8.2); no counterexample found
- [x] 9. `packages/engine/src/report.js`, `check --format pr-comment`, locale keys in `packages/engine/locales/*.json`, tests (7.5 to 7.7)
- [x] 10. Copy and download buttons, fallback text area, tests (7.1 to 7.4)
- [x] 11. `power/hexorcist/` and `packages/mcp/test/power.test.js` (9.1 to 9.5)
- [x] 12. Steering `web.md`, `product.md`; `docs --write` (nothing to change)
- [x] 13. Checks: vitest, tsc, fixtures, `web/index.html`, `freeze --check`, `docs --check` (11.1 to 11.3)

Not verified in a real browser in this run: the scroll of the frame through the refresh to a fragment, the overlay rendering, the layout at 390 px and 1440 px, and the `kiro-cli agent validate` of the V3 agent file. The tests cover the markup and the code paths with jsdom and the tokens by static checks.
