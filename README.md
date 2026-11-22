# Hexorcist

Hexorcist catches accessibility fixes that pass the checker and still fail a screen reader.

A possessed fix is an edit, often made by an AI coding agent, that makes an automated checker go quiet while a screen reader still announces something wrong or useless. Hexorcist shows what the checker sees next to what a screen reader would say; that second view is approximate, built from the parsed document and not from a screen reader.

<!-- hexorcist:case:start -->
**Real case hx-001**, Hack23/homepage (Apache-2.0), `index_es.html` lines 1099 to 1106.

Pattern: A visible desktop navigation list gets aria-hidden="true" and each of its links gets tabindex="-1".

| What the checker sees | What a screen reader would say (approximate) |
| --- | --- |
| After the change: 8 changed elements, 0 violations, 0 needs review, 0 experimental violations (axe-core 4.10.2, default rules plus experimental, headless Chromium 1280x800) | 13 items in the changed region before the change, 0 after (Chromium accessibility tree (approximate, not a screen reader)) |

Pull request: https://github.com/Hack23/homepage/pull/1090

No real screen reader recording exists for this case yet. The reading numbers are approximate.
<!-- hexorcist:case:end -->

<!-- media: hero -->

## Quick start

Needs Node.js 20.10 or newer. After `npm install` nothing here uses the network.

```sh
# check one file or a folder (add --json for machine output, --lang ko for another language)
node packages/engine/bin/hexorcist.js check fixtures/label-in-name/possessed.html

# check the files git reports as changed
node packages/engine/bin/hexorcist.js check --changed

# a Markdown report for a pull request comment
node packages/engine/bin/hexorcist.js check fixtures/label-in-name/possessed.html --format pr-comment
```

**Hooks** (`.kiro/hooks/`, one JSON file each):

| File | What it does |
| --- | --- |
| `judge-on-save.json` | Judges an HTML file when it is saved and writes `.hexorcist/last-check.json`. |
| `block-commit.json` | Blocks `git commit` while the last check has possessed findings. |
| `receipt-on-stop.json` | Writes a receipt in `.hexorcist/receipts/` when the agent stops. |
| `update-fixture-expectations.json` | Keeps `fixtures/expected.json` in step with the fixtures. |
| `wire-new-rule.json` | Wires a new rule file into the registry, fixtures and locales. |
| `docs-sync.json` | Regenerates `docs/rules.md` and the generated README blocks. |
| `bench-on-rule-change.json` | Re-runs the benchmark when a rule changes. |

**MCP servers.** The workspace agent `.kiro/agents/exorcist.json` registers both. For another client, use this `mcpServers` map:

```json
{
  "mcpServers": {
    "hexorcist-judge": { "command": "node", "args": ["packages/mcp/bin/judge.js"] },
    "hexorcist-records": { "command": "node", "args": ["packages/mcp/bin/records.js"] }
  }
}
```

`hexorcist-judge` checks and explains HTML; `hexorcist-records` serves the field cases of `records/`. Both are read-only.

**Power.** `power/hexorcist/` packages Hexorcist for other coding agents (`plugin.json`, the skill `judge-accessibility-fix`, `mcp.json`). The skill says: judge the changed page before calling a fix done.

**Judge page.** `web/index.html` shows both views, a reader view and a PR comment export; `node web/serve.js` serves it on `127.0.0.1`.

## The agent loop

```mermaid
flowchart LR
  A[Agent edits a page] --> B[File Save hook judges it]
  B -->|possessed finding| C[Agent fixes the markup]
  C --> B
  B -->|clean| D[Commit gate allows the commit]
  D --> E[Stop hook writes a receipt]
```

## Rules

Twelve rules, frozen before the benchmark (`packages/engine/src/rules/FROZEN.txt`).

<!-- hexorcist:rules:start -->
| Rule | Basis | What the checker sees | What a screen reader would say (approximate) | Bugfix spec |
| --- | --- | --- | --- | --- |
| `alt-filename-duplicate` | WCAG 1.1.1 | has an alt attribute | says a file name, a generic word or the nearby text twice | [possessed-alt-filename-duplicate/bugfix.md](.kiro/specs/possessed-alt-filename-duplicate/bugfix.md) |
| `broken-idref` | WCAG 1.3.1 | has aria-labelledby or label[for] | gets no name, because the referenced id does not exist | [possessed-field-patterns/bugfix.md (block-10-broken-idref)](.kiro/specs/possessed-field-patterns/bugfix.md#block-10-broken-idref) |
| `generic-name` | WCAG 2.4.4 | has a name | says only "button", "link" or "click here" | [possessed-generic-name/bugfix.md](.kiro/specs/possessed-generic-name/bugfix.md) |
| `hidden-visible-content` | WCAG 1.3.1 | aria-hidden="true" hides decoration | skips visible text and links | [possessed-field-patterns/bugfix.md (block-6-hidden-visible-content)](.kiro/specs/possessed-field-patterns/bugfix.md#block-6-hidden-visible-content) |
| `interactive-not-focusable` | WCAG 2.1.1 | has a widget role | announces the control, but Tab never lands on it | [possessed-interactive-not-focusable/bugfix.md](.kiro/specs/possessed-interactive-not-focusable/bugfix.md) |
| `interactive-tabindex-removed` | WCAG 2.1.1 | valid tabindex | the control is out of the tab order | [possessed-field-patterns/bugfix.md (block-7-interactive-tabindex-removed)](.kiro/specs/possessed-field-patterns/bugfix.md#block-7-interactive-tabindex-removed) |
| `label-in-name` | WCAG 2.5.3 | has an accessible name | says a name that lacks the visible text | [possessed-label-in-name/bugfix.md](.kiro/specs/possessed-label-in-name/bugfix.md) |
| `lang-mismatch` | WCAG 3.1.1 | well-formed lang | reads the text with the wrong voice | [possessed-field-patterns/bugfix.md (block-11-lang-mismatch)](.kiro/specs/possessed-field-patterns/bugfix.md#block-11-lang-mismatch) |
| `name-prohibited` | WCAG 4.1.2 | has aria-label | ignores the label on a role that cannot be named | [possessed-name-prohibited/bugfix.md](.kiro/specs/possessed-name-prohibited/bugfix.md) |
| `presentational-image-alt` | WCAG 1.1.1 | the img has alt | says nothing, because the role drops the alt | [possessed-field-patterns/bugfix.md (block-8-presentational-image-alt)](.kiro/specs/possessed-field-patterns/bugfix.md#block-8-presentational-image-alt) |
| `role-strips-semantics` | WCAG 1.3.1 | valid role | loses the heading, list, table or landmark meaning | [possessed-field-patterns/bugfix.md (block-9-role-strips-semantics)](.kiro/specs/possessed-field-patterns/bugfix.md#block-9-role-strips-semantics) |
| `symbol-only-name` | WCAG 4.1.2 | non-empty name | says a symbol name or only the role | [possessed-field-patterns/bugfix.md (block-12-symbol-only-name)](.kiro/specs/possessed-field-patterns/bugfix.md#block-12-symbol-only-name) |
<!-- hexorcist:rules:end -->

## Built with Kiro

<!-- hexorcist:kiro:start -->
**Steering** (`.kiro/steering/`)

- `bench.md`: fileMatch ["bench/**"]
- `policy.md`: always
- `product.md`: always
- `rules-authoring.md`: fileMatch ["packages/engine/src/rules/**/*.js", "fixtures/**/*.html"]
- `tech.md`: always
- `web.md`: fileMatch ["web/**"]

**Specs** (`.kiro/specs/`): 7 feature, 6 bugfix

- Feature: `bench-harness`, `hexorcist-engine`, `judge-page`, `kiro-hooks`, `mcp-servers`, `reader-view`, `release-docs`
- Bugfix: `possessed-alt-filename-duplicate`, `possessed-field-patterns`, `possessed-generic-name`, `possessed-interactive-not-focusable`, `possessed-label-in-name`, `possessed-name-prohibited`

**Hooks** (`.kiro/hooks/`)

- `bench-on-rule-change`: PostFileSave
- `block-commit`: PreToolUse
- `docs-sync`: PostFileSave
- `judge-on-save`: PostFileSave
- `receipt-on-stop`: Stop
- `update-fixture-expectations`: PostFileCreate
- `wire-new-rule`: PostFileCreate

**MCP servers** (`packages/mcp/`)

- `hexorcist-judge`: `check_html`, `check`, `explain`, `speak`
- `hexorcist-records`: `list_cases`, `get_case`, `list_readings`

**Property tests** (`packages/engine/test/properties.test.js`): 7

- `property: label-in-name-both-directions`
- `property: no-false-alarms-order-independent`
- `property: aria-hidden-visible-content`
- `property: never-throws-well-formed`
- `property: non-semantic-invariance`
- `property: diff-speech-rebuilds-both-lists`
- `property: speech-diff-consistent`

**Power**: `power/hexorcist/` (hexorcist, skill `judge-accessibility-fix`)

**Custom agent**: `.kiro/agents/exorcist.json` (exorcist; MCP servers `hexorcist-judge`, `hexorcist-records`)

**Batch commits** (message starts with `b0` or `b1`, counted when this block was generated): 48
<!-- hexorcist:kiro:end -->

## Limits

- Spoken text is approximate. It is built from the parsed document (role and accessible name), not from a screen reader.
- Static HTML only. JSX and other templates come later.
- Stylesheets are not seen, so hidden-state classes are a documented approximation (`packages/engine/src/data/hidden-state.json`).
- The field cases are few and come from public pull requests.
- No real screen reader recording exists until `records/readings/` has files.
- Hexorcist does not claim WCAG conformance and does not replace testing with NVDA, VoiceOver or JAWS.

## License and credits

- Hexorcist is released under the MIT license, see [LICENSE](LICENSE).
- Benchmark component attributions: [bench/components.json](bench/components.json).
- Recorded field cases (links only, no code copied): see [records/cases.json](records/cases.json) and the pull requests it lists, for example https://github.com/Hack23/homepage/pull/1090, https://github.com/Hack23/homepage/pull/1242 and https://github.com/HyperionGray/opsechat/pull/133.
