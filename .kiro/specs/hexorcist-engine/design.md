# Design: Hexorcist engine

## Modules (`packages/engine/src/`)
- `parse.js`: `parseHtml(html)` returns a jsdom `Document`. Scripts disabled (`runScripts` unset), default `resources` (no subresource loading).
- `a11y.js`: `accessibleName(el)` and `roleOf(el)` using `dom-accessibility-api`; `visibleText(el)`; `isHidden(el)`; `selectorOf(el)`.
- `speech.js`: `approximateSpeech(name, role)` returns `"<name>, <role>"`.
- `rules/label-in-name.js`, `rules/alt-filename-duplicate.js`: each exports `{ id, wcag, run(doc) }`, where `run` returns raw findings.
- `rules/index.js`: list of rules.
- `runner.js`: `checkHtml(html, { t })` runs all rules and fills `message` from the locale.
- `files.js`: collect `*.html` files (sorted).
- `i18n.js`: `loadLocale(lang)`, `format(template, params)`; fallback `en`.
- `cli.js` and `bin/hexorcist.js`: argument parsing, output, exit codes.
- `locales/<lang>.json`: messages.

## Data flow
Path, then file list, then read file, then `parseHtml`, then each rule, then findings, then localized messages, then report (JSON or text), then exit code.

## JSON report schema
```json
{
  "tool": "hexorcist",
  "version": "0.1.0",
  "approximate": true,
  "files": [
    { "file": "rel/path.html",
      "findings": [
        { "rule": "label-in-name", "wcag": "2.5.3", "verdict": "possessed",
          "selector": "button#x", "visibleText": "Submit",
          "checkerSees": "accessible name \"Send\" (present)",
          "readerSays": "Send, button", "message": "..." } ] } ],
  "summary": { "files": 1, "findings": 1, "possessed": 1 }
}
```
`readerSays` is approximate. `verdict` is currently always `possessed`.

## Exit codes
0 nothing possessed; 1 at least one possessed finding; 2 usage, read or internal rule error.

## Error handling
Usage and read errors go to stderr with a localized message and exit code 2. With `--json`, stdout stays empty on exit 2. A throwing rule is caught per file and reported the same way.

## Sequence: `hexorcist check`
```mermaid
sequenceDiagram
  participant U as User
  participant C as cli.js
  participant F as files.js
  participant P as parse.js
  participant R as runner.js
  participant X as rules
  U->>C: check path [--json] [--lang]
  C->>F: collect html files
  F-->>C: sorted list
  loop each file
    C->>P: parseHtml(content)
    P-->>C: Document
    C->>R: checkHtml
    R->>X: run(doc)
    X-->>R: findings
    R-->>C: localized findings
  end
  C-->>U: report (JSON or text)
  C-->>U: exit 0, 1 or 2
```

## Testing strategy
Vitest. Rule tests run each rule against `possessed.html` (every case flagged) and `real.html` (nothing flagged). One test per "Unchanged behavior" item. CLI tests spawn `node bin/hexorcist.js` and check JSON and exit codes. Locale tests compare key sets. A setup file makes `fetch` throw.
