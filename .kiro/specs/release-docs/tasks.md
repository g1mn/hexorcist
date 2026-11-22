# Tasks: release docs

- [x] 1. Spec: requirements, design, tasks
- [x] 2. `docs.js`: case block and Kiro block, `--write`/`--check`, tests in a temporary directory (1.2, 1.3, 1.8, 1.9, 2.1 to 2.4)
- [x] 3. `README.md` rewrite and `docs --write` (1.1 to 1.11)
- [x] 4. `web/brand/tokens.json` and `web/test/brand.test.js` (3.1 to 3.3); no `brand/mark.svg` existed, so no mark is used
- [x] 5. Custom agent fields (`prompt`) and test (4.1 to 4.4)
- [x] 6. `tools/release-check.js`, root script, package metadata, `packages/engine/test/release.test.js` (5.1, 5.2)
- [x] 7. Steering `product.md`, `tech.md`
- [x] 8. Checks: vitest, tsc, release-check (6.1, 6.2)

Not verified: that Kiro loads the changed agent (`kiro-cli agent validate` was not run).
