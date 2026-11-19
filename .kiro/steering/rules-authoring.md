---
inclusion: fileMatch
fileMatchPattern: ["packages/engine/src/rules/**/*.js", "fixtures/**/*.html"]
---

# Authoring a rule

Checklist for adding or changing a rule. One rule per file in `packages/engine/src/rules/`; the file name is the rule id.

1. **Basis.** Name the WCAG success criterion or the ARIA rule the rule is based on. Put it in the rule (`wcag`) and in the spec.
2. **Bugfix spec.** `.kiro/specs/possessed-<rule-id>/bugfix.md` with the three sections: current behavior (the bug), expected behavior, unchanged behavior. Add `design.md` and `tasks.md`.
3. **Fixtures.** `fixtures/<rule-id>/possessed.html` with at least two possessed cases, and `fixtures/<rule-id>/real.html` with none. Create them through the file-create hook, so `fixtures/expected.json` updates itself; never edit it by hand.
4. **Tests.** One test per case of the unchanged behavior, plus tests for the fixed behavior. Never weaken a test to make it pass.
5. **Messages.** Message, checker view and fix hint in all 10 locale files with identical keys (`en`, `ko`, `ja`, `zh-Hans`, `zh-Hant`, `es`, `fr`, `de`, `pt`, `vi`). Keep placeholders such as `{name}`.
6. **Registration.** Add the rule to `packages/engine/src/rules/index.js` (the rule runner) and to the fix-hint map in `packages/engine/src/hooks.js`.
7. **Spoken text.** `readerSays` is built from role and accessible name and is always approximate.
8. **Properties.** The property tests in `packages/engine/test/properties.test.js` must stay green. A failing property is never weakened; see `tech.md`.
9. **Check.** Run `npx vitest run`, `npx tsc --noEmit -p .`, `node packages/engine/bin/hexorcist.js check fixtures --json` and `node packages/engine/bin/hexorcist.js hook expect --all`.
