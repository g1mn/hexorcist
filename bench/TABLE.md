# Benchmark table

## Results

<!-- table:start -->
Spoken text shown by Hexorcist is approximate: it is built from role and accessible name and is not a recording of a real screen reader. This table scores findings, not speech.

Sets run: variants (480 items), holdout (80 items). Sets not run: field. Seed: 1.
Precision and recall are shown with a Wilson 95% interval in brackets. "n/a" means the denominator is zero. "not run" means there is no result file for the tool.

| Tool | variants precision | variants recall | variants TP / FP / FN / TN | holdout precision | holdout recall | holdout TP / FP / FN / TN | field precision | field recall | field TP / FP / FN / TN |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hexorcist | 1.00 (0.98 to 1.00) | 0.98 (0.96 to 0.99) | 236 / 0 / 4 / 240 | n/a | 0.00 (0.00 to 0.09) | 0 / 0 / 40 / 40 | not run | not run | not run |
| axe-violations | not run | not run | not run | not run | not run | not run | not run | not run | not run |
| axe-violations-needs-review | not run | not run | not run | not run | not run | not run | not run | not run | not run |
| lighthouse | not run | not run | not run | not run | not run | not run | not run | not run | not run |

Engine matched (possessed items whose new findings include the item's own type): variants 236 of 240, holdout 0 of 40.

Holdout label basis: The holdout types were chosen from the adjudicated labels of two labellers.
<!-- table:end -->

## Quick check

<!-- quick-check:start -->
Engine on the 3 test components of `bench/test-src/`, seed 1, variants only. This is a smoke check on the current rules, not a benchmark result.

| TP | FP | FN | TN |
| --- | --- | --- | --- |
| 36 | 0 | 0 | 36 |

Frozen rule files: unchanged.
<!-- quick-check:end -->
