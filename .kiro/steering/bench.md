---
inclusion: fileMatch
fileMatchPattern: ["bench/**"]
---

# Benchmark

Rules for everything under `bench/`. Spec: `.kiro/specs/bench-harness/`.

- **Frozen rules are never tuned against any set.** A rule that is wrong goes into `bench/KNOWN-MISSES.md`; the rule file stays as it is. `node packages/engine/bin/hexorcist.js freeze --check` must exit 0.
- **Holdout types are chosen after the freeze**, from labelled field data, and the engine is not changed for them. A low engine score on the holdout set is a result, not a bug.
- **Every number in the README comes from a results file** (`bench/results/*/bench.json`). Do not type a number by hand.
- **Intervals are always shown.** Every precision and recall carries its Wilson 95% interval; a zero denominator is `null` / "n/a", never a made-up value.
- **Component bodies are never committed or modified.** They live in `.hexorcist/bench-src/` (git ignored). Attribution and licence stay in every derived file. Do not commit `bench/out/`.
- **Say what each set shows.** Variants: the patterns are caught, not that the engine generalises. Holdout: patterns the engine never saw. Field: real edits, added by the operator.
- **Spoken text stays approximate.** The benchmark scores findings, not speech.
- Tests use `bench/test-src/` only and never touch the network.
