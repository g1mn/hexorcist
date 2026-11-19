# Tasks: the judge page

- [x] 1. Spec: requirements, design, tasks
- [x] 2. `packages/engine/src/diff.js` (`diffSpeech`) and `packages/engine/src/browser.js` with tests (13.1, 13.2)
- [x] 3. `web/index.html`, `web/style.css` tokens, themes, layout (7, 8, 9)
- [x] 4. `web/i18n/*.json`, ten languages, identical keys (6.4)
- [x] 5. `web/app.js`: first screen, cases, PR address, states (1, 2, 3, 11)
- [x] 6. `web/app.js`: paste mode, results, diff, live region, focus (4, 5)
- [x] 7. Language and theme (6, 7)
- [x] 8. `web/serve.js` (12)
- [x] 9. `web/contrast.js` and tests in `web/test/` (8.4, 8.5, 9.4, 6.4, 1.3)
- [x] 10. Docs command, hook `docs-sync`, tests, generated `docs/rules.md` and README section (14)
- [x] 11. Steering `.kiro/steering/web.md`
- [x] 12. Checks: vitest, tsc, fixtures, web/index.html, freeze, docs

Not verified in a real browser in this run: layout at 390 px, subgrid alignment, the animation and the import map. The tests cover the code paths with jsdom and the tokens by static checks.
