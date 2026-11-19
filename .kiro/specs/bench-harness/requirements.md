# Requirements: bench harness

Hexorcist claims to catch "possessed" accessibility fixes that ordinary checkers let through. This feature builds the harness that measures the claim: a variant generator, a runner that scores any tool the same way and reports confidence intervals, and a holdout set. Browser-based checkers (axe, Lighthouse) run on other machines; this batch writes the harness, runs the engine side and accepts the other tools' result files.

## User stories

1. As the maintainer, I want possessed and control variants made from real HTML components, so that I can measure how often a tool flags a bad fix and how often it flags a good one.
2. As the maintainer, I want one scoring rule for every tool, so that numbers are comparable.
3. As a reader of the table, I want every rate with a 95% interval and a plain statement of what each set can and cannot show, so that I do not read more into a number than it supports.
4. As the maintainer, I want a holdout set of patterns chosen after the freeze, so that the engine is also measured on patterns it was not written for.
5. As a rule author, I want a quick benchmark check on every rule or data change, so that I see at once when the frozen numbers no longer apply.
6. As a licence holder of the source components, I want attribution on every derived file, so that the licences are respected.

## Acceptance criteria

### 1. Components

1.1 THE harness SHALL read the list of components from `bench/components.json` (or the file given with `--components`) and each body from `<src>/<id>.html`.
1.2 WHEN the sha256 of a body differs from the list, THE generator SHALL refuse to run, name the component and print both hashes, and exit 1 without writing variants.
1.3 THE repository SHALL NOT contain the twenty component bodies. Only the three test components under `bench/test-src/` are committed.
1.4 WHILE a file is derived from a component, THE generator SHALL keep the component's attribution and licence in it.

### 2. Variants

2.1 FOR EVERY component and every one of the twelve frozen rule ids, THE generator SHALL write one possessed and one control variant to `<out>/variants/<component>/<type>.possessed.html` and `<type>.real.html`, and nothing else under `<out>/variants/`.
2.2 THE generator SHALL write the unchanged body to `<out>/originals/<id>.html`.
2.3 WHEN a component has a suitable element, THE generator SHALL choose it with a seeded random choice and record `"strategy": "mutate"`. WHEN it has none, THE generator SHALL inject the element listed for the type at the end of `body` (or at the end of the fragment) and record `"strategy": "inject"`.
2.4 THE possessed and the control variant of one component and type SHALL use the same target element or the same injected element, except for the types whose control edit is defined on another kind of element (`hidden-visible-content`, `interactive-tabindex-removed`, `role-strips-semantics` when no list exists, `lang-mismatch`); the design lists them.
2.5 EVERY output file SHALL start with an HTML comment with the attribution and licence of the component, the source path and commit, and `modified by the Hexorcist bench generator: <type> <possessed|real>`.
2.6 EACH variant SHALL differ from its original only inside its target element, inside the element the type injects, or inside the helper element the type adds next to the target (`broken-idref`), apart from the comment.
2.7 THE same inputs and the same seed SHALL give byte-identical variant files and a byte-identical `manifest.json` when `--generated-at` is given. Without it, only `generatedAt` differs.
2.8 THE generator SHALL write `<out>/manifest.json` with the fields `seed`, `generatedAt` and `items` as set out in the design.
2.9 WHEN `--only <type,...>` is given, THE generator SHALL produce only those types.

### 3. Holdout

3.1 WHEN `--holdout` is given, THE generator SHALL read `bench/holdout/types.json` and, for every listed type, the module `bench/gen/holdout/<type>.js`, and write `<out>/holdout/<component>/<type>.<possessed|real>.html` with `"set": "holdout"`.
3.2 WHEN the list is empty, THE generator SHALL write nothing under `<out>/holdout/`.
3.3 THE holdout types SHALL NOT be rules of the engine and the engine SHALL NOT be changed for them.
3.4 WHEN the table shows the holdout set, THE runner SHALL print `labelBasis` of `bench/holdout/types.json` under the table.

### 4. Scoring

4.1 FOR an item, THE runner SHALL count the new findings as `sum over rules of max(0, count in variant - count in original)`. Selectors are not compared.
4.2 THE runner SHALL treat an item as flagged when it has at least one new finding. Items labelled `possessed` are positives; items labelled `real` are negatives.
4.3 THE runner SHALL report TP, FP, FN, TN per tool and set, precision = TP / (TP + FP) and recall = TP / (TP + FN), each with a Wilson 95% interval (z = 1.959964).
4.4 WHEN a denominator is zero, THE runner SHALL report `null` for the rate and its interval.
4.5 FOR the engine, THE runner SHALL also report `matched`: possessed items whose new findings include the item's own type.
4.6 WHEN a result file has no entry or an `error` for the variant or its original, THE runner SHALL count the item as an error and leave it out of TP, FP, FN, TN.
4.7 THE runner SHALL score the engine and external result files with the same code.

### 5. Runner and table

5.1 `node bench/run --manifest <file> [--engine] [--external <file.json> ...] --results <dir>` SHALL write `<results>/bench.json` and `<results>/items.jsonl` and render `bench/TABLE.md`.
5.2 THE table SHALL have one row per tool, one column group per set, the text "not run" for tools without a result file, and a header that says the spoken text is approximate and which sets were run.
5.3 THE table SHALL show the interval next to every rate.
5.4 `--external` SHALL accept `{ "tool", "version", "ranAt", "results": { "<path relative to out>": { "findings": [{ "rule", "selector" }], "error": null } } }`.

### 6. Quick check and hook

6.1 `node bench/run --quick` SHALL generate from `bench/test-src/` into a temporary folder in the OS temp dir, run the engine only, print one summary line, update only the quick check section of `bench/TABLE.md`, run `hexorcist freeze --check` and print a warning when it fails. It SHALL always exit 0.
6.2 THE hook `bench-on-rule-change` SHALL run `node bench/run --quick` on File Save of a rule file or a data file of the engine.
6.3 WHEN a frozen file has changed, THE warning SHALL say that the benchmark numbers were measured on the frozen rules and that the change invalidates them until the benchmark is run again.

### 7. Honesty

7.1 THE design SHALL state what the variants, the holdout and the field set can and cannot show.
7.2 NO frozen rule or frozen dependency SHALL be changed by this feature. A rule that turns out to be wrong is written down in `bench/KNOWN-MISSES.md`.
7.3 THE tests SHALL NOT use the network.
7.4 Human-facing CLI messages of the runner (summary line, freeze warning) SHALL come from the ten locale files.
