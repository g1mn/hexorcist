# Design: release docs

## README structure

Name and tagline, case block, `<!-- media: hero -->`, quick start, mermaid loop, rules block, Built with Kiro block, limits, license and credits. Hand-written text sits outside the markers; numbers appear only inside generated blocks.

## Generated blocks (`packages/engine/src/docs.js`)

`renderReadme` replaces the text between each marker pair that exists. A new README (none present) gets all three blocks. An existing README without a pair is left alone for that pair, except the rules block, which keeps its older behaviour of appending a `## Rules` section.

| Block | Source |
| --- | --- |
| case | `records/cases.json`, case `hx-001`: `pattern`, `checker.changed_elements`, `changed_violations`, `changed_needs_review`, `changed_experimental_violations`, `approx_reading.changed_region_items_before/after`, `pr`, `real_reading` |
| kiro: steering | `.kiro/steering/*.md`, front matter `inclusion` (and `fileMatchPattern`) |
| kiro: specs | `.kiro/specs/*`: a folder with `requirements.md` is a feature, otherwise a folder with `bugfix.md` is a bugfix |
| kiro: hooks | `.kiro/hooks/*.json`, `hooks[].name` and `trigger` |
| kiro: MCP | `registerTool('<name>'` in `packages/mcp/src/server.js` (hexorcist-judge) and `records-server.js` (hexorcist-records), read as text |
| kiro: properties | `it('property: ...'` titles in `packages/engine/test/properties.test.js` |
| kiro: power, agent | `power/hexorcist/plugin.json`, `.kiro/agents/exorcist.json` |
| kiro: commits | `git log --format=%s` through `spawnSync('git', [...])`, counting subjects starting with `b0` or `b1`; any failure gives "not available" |

The commit number changes on every commit, so `--check` masks the digits on that one line (2.3). Output is sorted and has no timestamps.

## Brand tokens

`web/brand/tokens.json`: `name`, `tagline`, `colors.dark`, `colors.light`, `type`, `space`. Values are copied from `:root` and `[data-theme="light"]` by hand once; `web/test/brand.test.js` reads both files through `tokensOf` and fails on any difference. `brand/mark.svg` is optional: when it exists, the header, favicon and README use it; this run found no such folder, so no mark is used.

## Custom agent

Fields changed in `.kiro/agents/exorcist.json`: `prompt` and `description`. `mcpServers`, `tools`, `allowedTools`, `permissions` stay. Note: the file carries a `kiroUpgrade` fingerprint written by kiro-cli; it was not recomputed here.

## Release check

`tools/release-check.js` (Node built-ins only) runs each step with `spawnSync` (no shell), prints `pass <name>` or `FAIL <name>`, and exits 1 when any step failed. Steps: vitest, typecheck, check fixtures, check web page, freeze, docs, i18n gaps (`docs --check` prints gaps; a separate step uses `i18nGaps`), power test. Run it before a release or a commit that touches rules, locales, docs or the page.
