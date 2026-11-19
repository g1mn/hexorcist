# Design: bench harness

## What each set can and cannot show

| Set | Built from | Can show | Cannot show |
| --- | --- | --- | --- |
| variants | The same twelve patterns the rules were written for, applied to twenty real components. | That the engine catches those patterns in markup it did not see, and how an ordinary checker behaves on the same edits. | That the engine generalises. A high engine score here shows the patterns are caught, not that other possessed fixes are. |
| holdout | Patterns chosen after the freeze from labelled field data (`bench/holdout/types.json`). The engine never saw them. | Whether the frozen engine catches patterns it was not written for. A low score is a valid result. | Anything about how common the patterns are. Two types are a small sample. |
| field | Real before and after files from public pull requests, labelled by people and models that did not see engine output. The operator adds this set later. | How the tools do on edits that people made. | Nothing here until the operator adds it. The table shows "not run". |

Further limits. The component bodies are demo and example pages, not production sites. The control variants are written by the same author as the possessed ones. Spoken text is approximate and is not part of the score: the benchmark scores findings, not speech.

## Data flow

```mermaid
flowchart LR
  C[bench/components.json] --> G[bench/gen]
  S[".hexorcist/bench-src/<id>.html"] --> G
  T[bench/holdout/types.json] --> G
  G --> O["out/originals, out/variants, out/holdout"]
  G --> M[out/manifest.json]
  M --> R[bench/run]
  O --> R
  R -->|--engine, jsdom path| E[frozen engine]
  X["--external result files (axe, lighthouse)"] --> R
  E --> SC[scoring: new findings, flagged, TP FP FN TN, Wilson]
  X --> SC
  SC --> B[results/bench.json and items.jsonl]
  SC --> TB[bench/TABLE.md]
```

## File layout

```
bench/components.json            metadata of the twenty components (no bodies)
bench/test-src/                  T01-T03 and their components.json (committed, tests use only these)
bench/gen/index.js               CLI
bench/gen/generate.js            pure generation: components in, files and items out
bench/gen/lib.js                 source parsing with locations, edits, rng, selectors
bench/gen/types/<rule-id>.js     the twelve types
bench/gen/holdout/<type>.js      holdout types, same interface
bench/holdout/types.json         holdout list and labelBasis
bench/run/index.js               CLI
bench/run/score.js               scoring, Wilson interval, table rendering
bench/TABLE.md                   table and quick check section
bench/KNOWN-MISSES.md            rules found wrong, not fixed (frozen)
bench/test/                      tests and counterexamples
```

`bench/out/` and `bench/results/raw/` are git ignored. The component bodies live in `.hexorcist/bench-src/` (git ignored) and are never committed or modified.

## Type interface

A type module (`bench/gen/types/<id>.js`, `bench/gen/holdout/<id>.js`) default-exports:

- `id`: the rule id or holdout type id.
- `candidates(ctx, variant, rng)`: elements of the component that suit the edit.
- `edits(ctx, element, variant, rng)`: a plan `{ edits, target, extra? }`. An edit is `{ start, end, text }` on the source text. Attribute edits change the start tag in place, so the rest of the file stays byte-identical. `target` and `extra` point at the element start in the source (`at`) or at inserted text (`edit`, `offset`).
- `inject(variant, rng)`: `{ html, extraOffset? }`, used when there is no candidate. The element goes before the end of `body`.

The generator makes the rng from `(seed, component, type)` only, so both variants take the same first choice. It applies the edits to the source text, parses the result with node locations, finds the target by its start offset and records its CSS selector (`:nth-of-type` path, or `#id` when unique).

Control edits on another kind of element than the possessed edit: `hidden-visible-content` (possessed hides a container with text, control hides a symbol icon of a named control), `interactive-tabindex-removed` (link or button against heading), `role-strips-semantics` (possessed also uses headings and `nav`, control also uses layout tables; lists are shared when present), `lang-mismatch` (the choice between `html[lang]` and an injected quote is the same for both variants). The manifest records the target of each item.

## Manifest

```json
{
  "seed": 1,
  "generatedAt": "ISO time or the --generated-at value",
  "items": [
    {
      "id": "CMP01.label-in-name.possessed",
      "set": "variants",
      "component": "CMP01",
      "type": "label-in-name",
      "variant": "possessed",
      "label": "possessed",
      "strategy": "mutate",
      "target": "body > main:nth-of-type(1) > button:nth-of-type(2)",
      "extra": null,
      "file": "variants/CMP01/label-in-name.possessed.html",
      "original": "originals/CMP01.html",
      "source": { "repo": "", "path": "", "commit_sha": "", "license": "", "attribution": "" }
    }
  ]
}
```

`extra` is the selector of a helper element the type adds next to the target (`broken-idref` control), else `null`. `set` is `variants`, `holdout` or `field`. The `label` equals `variant`; it is the ground truth the scoring reads.

## External result schema

```json
{
  "tool": "axe-violations",
  "version": "4.10",
  "ranAt": "2026-01-01T00:00:00Z",
  "results": {
    "variants/CMP01/label-in-name.possessed.html": { "findings": [{ "rule": "label", "selector": "button" }], "error": null },
    "originals/CMP01.html": { "findings": [], "error": null }
  }
}
```

Keys are paths relative to `out`. Every `file` and `original` of the manifest needs an entry. The operator produces `axe-violations`, `axe-violations-needs-review` and `lighthouse` files.

## Scoring

For each item and tool, `new = sum over rules of max(0, count(rule, variant) - count(rule, original))`. Selectors are not compared, because an injected element shifts them. The item is flagged when `new > 0`. Positives are items labelled `possessed`; negatives are items labelled `real`.

- TP: positive and flagged. FP: negative and flagged. FN: positive and not flagged. TN: negative and not flagged.
- precision = TP / (TP + FP), recall = TP / (TP + FN). A zero denominator gives `null` for the rate and the interval.
- Wilson 95% interval for k of n with z = 1.959964: centre = (p + z²/2n) / (1 + z²/n), half width = z · sqrt(p(1-p)/n + z²/4n²) / (1 + z²/n), clipped to [0, 1].
- Items with a missing entry or an `error` for the variant or the original count in `errors` and in none of TP, FP, FN, TN.
- Engine only: `matched` is the number of possessed items whose new findings include the item's own type.

Tools without a result file are "not run", never zero.

## Table

`bench/TABLE.md` has a header (spoken text approximate, sets run), one row per tool, one column group per set (precision with interval, recall with interval, TP/FP/FN/TN), and under it, when the holdout set is shown, the `labelBasis` sentence. The quick check section sits between its own markers and is the only part `--quick` writes.

## Quick check

`bench run --quick` generates from `bench/test-src/` into a temporary folder, runs the engine, prints one line (locale key `benchQuickSummary`), updates the quick check section, then runs `hexorcist freeze --check` (`--root` selects the repository, default: this one). On failure it prints `benchFrozenWarning` and the list of changed files on stdout, so Kiro adds it to the agent context. It always exits 0.

## Decisions

- Edits are made on the source text with node locations, not by serialising a DOM, so a variant differs from its original only where the edit is.
- The generator reads the generic word list of the engine (`generic-names.json`) as the task asks; this is why the `generic-name` variants are the easiest to catch.
- `generatedAt` is the only non-deterministic field; `--generated-at` pins it.
- The generator deletes `originals/`, `variants/` and `holdout/` under `--out` before writing, so a stale seed cannot leave files behind. It touches nothing else.
- Bench messages shown on the CLI use the ten locale files. `TABLE.md` is a maintainer document in English.
