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
- `.kiro/hooks/judge-on-save.json` (File Save, `\.(html|htm)$`): `node packages/engine/bin/hexorcist.js hook judge`. Reads the hook payload as JSON on STDIN, takes every string up to depth 4 that ends in `.html`/`.htm`, keeps existing files inside the root, and checks them. Possessed: both views and the fix hint on stderr, exit 1. Otherwise no output, exit 0 (also for an empty or unparseable payload).
- `.kiro/hooks/update-fixture-expectations.json` (File Create, `fixtures/.+\.html$`): `node packages/engine/bin/hexorcist.js hook expect`. Updates `fixtures/expected.json` for the fixtures named in the payload, or rescans `fixtures/` with `--all` or when none is named. Sorted keys, two-space indent, stable bytes. A `possessed.html` without a finding or a `real.html` with one gets `"mismatch": true`, is listed on stderr, exit 1. Otherwise one line `expected <path> files=<n> mismatches=0`, exit 0.
- `hook judge` ignores `fixtures/`, `packages/engine/test/` and `node_modules/`, which hold possessed markup on purpose.
- Both modes take `--root <dir>` (default: the current directory). Usage errors exit 2. Never edit `fixtures/expected.json` by hand.

## MCP
- Workspace `packages/mcp/` (`hexorcist-mcp`), server `hexorcist-judge` in `packages/mcp/bin/judge.js`, built on `@modelcontextprotocol/sdk` with the stdio transport.
- Tool `check_html` (`{ html, lang? }`): returns the `hexorcist check --json` report (`"approximate": true`) as text and `structuredContent`. The work is in the pure function `checkHtml(html, lang)` in `packages/mcp/src/check-html.js`.
- Read-only, no network, no writes, no telemetry. `html` up to 2 MB; missing or empty `html`, larger input, or an unknown `lang` gives an `isError: true` result.
- Config: `.kiro/settings/mcp.json` runs `node packages/mcp/bin/judge.js`.
