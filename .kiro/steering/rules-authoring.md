---
inclusion: fileMatch
fileMatchPattern: ["packages/engine/src/rules/**/*.js", "fixtures/**/*.html"]
---

# Authoring a rule

Checklist for adding or changing a rule. One rule per file in `packages/engine/src/rules/`; the file name is the rule id.

1. **Basis.** Name the WCAG success criterion or the ARIA rule the rule is based on. Put it in the rule (`wcag`) and in the spec.
2. **Bugfix spec.** `.kiro/specs/possessed-<rule-id>/bugfix.md` with the three sections: current behavior (the bug), expected behavior, unchanged behavior. Add `design.md` and `tasks.md`. One bugfix spec may cover several related rules (for example `.kiro/specs/possessed-field-patterns/`): one numbered block per rule, each with its own three sections, basis, checker view and approximate speech; tasks reference the block numbers.
3. **Wiring.** Create the rule file; the File Create hook `wire-new-rule` runs `hexorcist hook wire`. It regenerates `packages/engine/src/rules/index.js` (never edit it by hand), creates fixture stubs, adds empty locale keys and prints a checklist. Without the hook, run `node packages/engine/bin/hexorcist.js wire` for the registry. The fix hint key is `fix<PascalCaseId>`; nothing else needs registering.
4. **Fixtures.** Replace the stubs: `fixtures/<rule-id>/possessed.html` with at least two different possessed cases, and `fixtures/<rule-id>/real.html` with the same markup fixed and no finding. `fixtures/expected.json` is updated by the fixture hook or `hook expect --all`; never edit it by hand.
5. **Tests.** One test per item of the unchanged behavior, plus tests for the fixed behavior. Never weaken a test to make it pass.
6. **Messages.** Message, checker view, reader text and fix hint in all 10 locale files with identical keys (`en`, `ko`, `ja`, `zh-Hans`, `zh-Hant`, `es`, `fr`, `de`, `pt`, `vi`). Keep placeholders such as `{name}`. A new rule is not done until its locale values are translated in all 10 languages: the locale test fails on every empty value the wire hook added.
7. **Spoken text.** `readerSays` is built from role and accessible name (or a locale `readerKey` for what is skipped) and is always approximate.
8. **Rendered.** Use `packages/engine/src/rendered.js` to decide whether content is on screen; `aria-hidden` does not make content "not rendered".
9. **Properties.** Each property-based test is one `it('property: <kebab-name>', ...)` with exactly one `fc.assert` and a fixed `seed` and `numRuns`. The properties in `packages/engine/test/properties.test.js` must stay green. A failing property is never weakened; see `tech.md`.
10. **Check.** Run `npx vitest run`, `npx tsc --noEmit -p .`, `node packages/engine/bin/hexorcist.js check fixtures --json` and `node packages/engine/bin/hexorcist.js hook expect --all`.
