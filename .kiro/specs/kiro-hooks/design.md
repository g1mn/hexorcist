# Design: Kiro hooks

## The four hooks

| Name | Trigger | Matcher | Command | Timeout |
|---|---|---|---|---|
| `judge-on-save` | `PostFileSave` | `\.(html\|htm)$` | `node packages/engine/bin/hexorcist.js hook judge` | 60 |
| `update-fixture-expectations` | `PostFileCreate` | `fixtures/.+\.html$` | `node packages/engine/bin/hexorcist.js hook expect` | 60 |
| `block-commit` | `PreToolUse` | `shell` | `node packages/engine/bin/hexorcist.js hook gate` | 30 |
| `receipt-on-stop` | `Stop` | none (always) | `node packages/engine/bin/hexorcist.js hook receipt` | 30 |

`judge-on-save` and `update-fixture-expectations` come from b02. `block-commit` and `receipt-on-stop` are new. `shell` is the built-in tool category for shell command tools.

Exit codes as Kiro documents them. Pre Tool Use: any non-zero exit blocks the tool call and stderr goes to the agent. Other triggers: exit 0 adds stdout to the agent's context, a non-zero exit sends stderr to the agent as a hook error.

## Configuration
`hexorcist.config.json` in the root:

```json
{"ignore": ["fixtures/**", "packages/engine/test/**", "node_modules/**"], "extensions": [".html", ".htm"]}
```

Globs: `**` matches any path, `*` matches within one segment, anchored at the root. Paths inside any `node_modules`, `.git` or `.hexorcist` folder are always ignored. A missing or invalid file gives the defaults above. JSX, TSX, Vue and Svelte come later by adding extensions and parsers.

## Payloads accepted
Kiro documents `tool_name` and `tool_input` for tool events. It does not document the field that carries a saved path.

- `hook judge`: any JSON. Every string up to depth 4 that ends in a configured extension is a candidate (absolute, relative or `file://`). An empty or unparseable payload is treated as having no candidate.
- `hook gate`: `{"tool_name": "...", "tool_input": {"command": "git commit -m x"}}`. Every string of `tool_input` up to depth 4 is tested for a `git commit` command (also after `;`, `&&`, `||`, `|`, and with options such as `git -C dir commit`). Anything else, including garbage, allows.
- `hook receipt`: the payload is not read.

## Changed files
`check --changed` runs `git -C <root> rev-parse --is-inside-work-tree`, then `git -C <root> diff --name-only --relative HEAD` and `git -C <root> ls-files --others --exclude-standard`. When HEAD does not exist yet, `git ls-files` lists the tracked files instead. Not a repository gives no files. Arguments are passed as an array, never through a shell.

## State file `.hexorcist/last-check.json`
```json
{
  "checkedAt": "2026-11-16T12:00:00.000Z",
  "files": ["site/checkout.html"],
  "summary": {"files": 1, "findings": 1, "possessed": 1},
  "findings": [{"rule": "label-in-name", "file": "site/checkout.html", "selector": "button", "checkerSees": "...", "readerSays": "Send, button", "verdict": "possessed"}]
}
```
`hook judge` replaces the findings of the files it checked and keeps the findings of other files that still exist, so saving a fixed page does not hide another possessed page. `summary` counts the merged state. Written with stable key order.

## Exit codes
| Mode | 0 | 1 | 2 |
|---|---|---|---|
| `hook judge` | nothing possessed | possessed found | usage error |
| `hook gate` | allow | not used | blocked, or usage error |
| `hook receipt` | always | not used | usage error |
| `hook expect` | no mismatch | mismatch | usage error |

## What the agent sees
- Judge, possessed: stderr with one block per finding (file, selector, rule, message, the two views side by side, fix hint) and a summary line, then the approximate note.
- Gate, blocked: stderr with the reason, the list of possessed findings and the way out ("fix the markup, save it, the check runs again").
- Receipt: one stdout line.

## Receipt `.hexorcist/receipts/<UTC timestamp>.json`
`head` (string or null), `version`, `rules` (array of `{id, sha256}` of `packages/engine/src/rules/<id>.js`), `lastCheck` (summary or null), `approximate: true`. The file name uses the UTC time with `:` and `.` replaced by `-`.

## Sequence
```mermaid
sequenceDiagram
  participant A as Agent
  participant K as Kiro
  participant J as hook judge
  participant G as hook gate
  participant R as hook receipt
  A->>K: save site/checkout.html
  K->>J: PostFileSave payload on STDIN
  J->>J: check, write .hexorcist/last-check.json
  J-->>K: exit 1, stderr with both views and fix hint
  K-->>A: hook error text
  A->>K: git commit
  K->>G: PreToolUse payload
  G-->>K: exit 2, stderr reason
  K-->>A: commit blocked
  A->>K: save fixed site/checkout.html
  K->>J: PostFileSave payload
  J->>J: check, state has no possessed finding
  J-->>K: exit 0
  A->>K: git commit
  K->>G: PreToolUse payload
  G-->>K: exit 0
  K->>K: commit runs
  A->>K: stop
  K->>R: Stop
  R-->>K: receipt line, exit 0
```

## Testing
Every test uses a temporary directory with a fresh `git init` and `--root`. STDIN payloads are JSON files under `packages/engine/test/hooks/payloads/`.
