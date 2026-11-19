# Tasks: bench harness

- [x] 1. Spec: requirements, design, tasks
- [x] 2. `bench/components.json`, `bench/test-src/` (T01-T03 and components.json), `.gitignore` (1.1-1.4)
- [x] 3. Generator library: source parsing with locations, edits, rng, selectors (2.3, 2.6, 2.7)
- [x] 4. The twelve types and `bench/gen/generate.js` (2.1-2.5, 2.8, 2.9)
- [x] 5. `bench/gen/index.js` CLI with sha256 check, manifest, `--only`, `--holdout`, `--generated-at` (1.2, 2.2, 2.7-2.9, 3.1, 3.2)
- [x] 6. Tests for the generator (1.2, 2.1-2.9)
- [x] 7. Scoring, Wilson interval and table rendering (4.1-4.7, 5.2, 5.3)
- [x] 8. `bench/run/index.js` with `--engine`, `--external`, `--results`, `bench.json`, `items.jsonl`, `TABLE.md` (5.1, 5.4)
- [x] 9. Tests for the runner: hand-made result files, flag-all and flag-nothing tools, Wilson values, null, "not run" (4.1-4.7, 5.2, 5.3)
- [x] 10. Holdout: `bench/holdout/types.json`, two modules, `labelBasis` under the table, tests (3.1-3.4)
- [x] 11. `property: variant-only-touches-target` (2.5, 2.6, 2.7)
- [x] 12. `--quick`, locale keys in 10 languages, `bench-on-rule-change` hook and its test (6.1-6.3, 7.4)
- [x] 13. Steering `.kiro/steering/bench.md`, vitest include, tsconfig include (7.1-7.3)
- [x] 14. Real run on the twenty components, commit `bench/results/engine-variants/bench.json`, `bench/results/engine-holdout/bench.json` and `bench/TABLE.md` (5.1)
- [ ] 15. Operator: run axe-violations, axe-violations-needs-review and lighthouse on `bench/out/` elsewhere and pass the result files with `--external` (5.4; not run in this batch)
- [ ] 16. Operator: add the field set (real before and after files from public pull requests) (design: field)
