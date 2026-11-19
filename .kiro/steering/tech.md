---
inclusion: always
---

# Tech

## Runtime and language
- Node.js 20 or newer.
- Plain ESM JavaScript (`"type": "module"`). No build step. No TypeScript sources.
- Types through JSDoc, checked with `tsc --noEmit` (`allowJs`, `checkJs`). Command: `npm run typecheck`.

## Layout
- npm workspaces. The root `package.json` lists `["packages/engine", "packages/mcp"]`.
- `tools/sr-smoke/` is outside the workspaces, so a local `npm install` does not pull screen reader or browser packages.

## DOM
- `jsdom` with scripts disabled and no subresource loading (the default `resources` setting).
- `dom-accessibility-api` (`computeAccessibleName`, `getRole`) is the fast path.
- A real browser path may come later. It is not part of the current work.

## Tests
- `vitest`. Command: `npm test`.
- Tests never touch the network. A vitest setup file replaces `globalThis.fetch` with a function that throws.

## Rules
- One rule per file under `packages/engine/src/rules/`.
- Each rule has fixtures `fixtures/<rule-id>/possessed.html` and `fixtures/<rule-id>/real.html`.
- Each rule has a spec under `.kiro/specs/`.

## Property-based tests
- `fast-check` (dev dependency), in `packages/engine/test/properties.test.js`.
- Every `fc.assert` uses a fixed `seed` and `numRuns` (`{ seed: 20261113, numRuns: 200 }`), one `fc.assert` per property.
- A failing property is never weakened. The shrunk counterexample goes to `packages/engine/test/counterexamples/<property-name>.json` (input, seed, path, one sentence on the bug), the code is fixed, and a regression test loads the file. The file is kept after the fix.

## Hooks
Four hooks in `.kiro/hooks/`, one JSON file each (`"version": "v1"`). Every command is `node packages/engine/bin/hexorcist.js hook <mode>`. Spec: `.kiro/specs/kiro-hooks/`.
- `judge-on-save.json` (`PostFileSave`, `\.(html|htm)$`, mode `judge`, timeout 60). Reads the hook payload as JSON on STDIN and takes every string up to depth 4 that ends in a configured extension, resolved inside the root; ignored and missing files are dropped. When none is left (no path, empty or unparseable payload), it falls back to `check --changed` (`git -C <root>`: `diff --name-only HEAD` plus untracked files; no repository means no files). It writes `.hexorcist/last-check.json` (`checkedAt`, `files`, `summary`, `findings`), merging with the findings of other files that still exist. Possessed: both views and the fix hint on stderr, exit 1. Otherwise no output, exit 0.
- `update-fixture-expectations.json` (`PostFileCreate`, `fixtures/.+\.html$`, mode `expect`, timeout 60). Updates `fixtures/expected.json` for the fixtures named in the payload, or rescans `fixtures/` with `--all` or when none is named. Sorted keys, two-space indent, stable bytes. A `possessed.html` without a finding or a `real.html` with one gets `"mismatch": true`, is listed on stderr, exit 1. Otherwise one line `expected <path> files=<n> mismatches=0`, exit 0. It does not use the ignore list. Never edit `fixtures/expected.json` by hand.
- `block-commit.json` (`PreToolUse`, matcher `shell`, mode `gate`, timeout 30). Reads `tool_name` and `tool_input`. A shell command that runs `git commit` while the state file has possessed findings: reason and findings on stderr, exit 2 (any non-zero exit blocks). Everything else, and no state file: no output, exit 0. No environment bypass; fix the markup and judge again. Writes nothing.
- `receipt-on-stop.json` (`Stop`, no matcher, mode `receipt`, timeout 30). Writes `.hexorcist/receipts/<UTC timestamp>.json` (`head` or null, `version`, rule ids with sha256 of the rule files, `lastCheck` or null, `approximate: true`), prints `receipt <path> possessed=<n> rules=<m>`, always exit 0.
- Ignore config: `hexorcist.config.json` at the root, `{"ignore": ["fixtures/**", "packages/engine/test/**", "node_modules/**"], "extensions": [".html", ".htm"]}`. `judge`, `gate`, `receipt` and `check --changed` skip ignored paths; `expect` does not. Paths inside `node_modules`, `.git` and `.hexorcist` are always skipped. JSX, TSX, Vue and Svelte come later.
- Exit codes follow Kiro: Pre Tool Use blocks on any non-zero exit and sends stderr to the agent; for other triggers, exit 0 adds stdout to the agent's context and a non-zero exit sends stderr as a hook error. Usage errors exit 2. Hook modes take `--root <dir>` (default: the current directory).
- `.hexorcist/` (state and receipts) is in `.gitignore`. `.kiro/` is never ignored.
- Write a Pre Tool Use hook only after the CLI mode it runs exists and passes its tests: a failing hook blocks every shell command.

## MCP
- Workspace `packages/mcp/` (`hexorcist-mcp`), server `hexorcist-judge` in `packages/mcp/bin/judge.js`, built on `@modelcontextprotocol/sdk` with the stdio transport.
- Tool `check_html` (`{ html, lang? }`): returns the `hexorcist check --json` report (`"approximate": true`) as text and `structuredContent`. The work is in the pure function `checkHtml(html, lang)` in `packages/mcp/src/check-html.js`.
- Read-only, no network, no writes, no telemetry. `html` up to 2 MB; missing or empty `html`, larger input, or an unknown `lang` gives an `isError: true` result.
- Config: `.kiro/settings/mcp.json` runs `node packages/mcp/bin/judge.js`.
