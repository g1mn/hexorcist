# Tasks: MCP servers

- [x] 1. Spec: requirements, design, tasks
- [x] 2. Keep `check_html` unchanged; server lists exactly four tools (1.1, 1.2, 1.3)
- [x] 3. `check` with `html` through `checkHtml`, with `path` inside the root, configured extension, size limit, no state written (2.1-2.6, 6.1, 6.2)
- [x] 4. `explain` from rule metadata and locale keys, spec path, locale keys in all 10 languages (3.1-3.3, 6.4)
- [x] 5. `speak` with `speakLines`, selector, approximate last line (4.1-4.3)
- [x] 6. `records/cases.json`, `records/README.md`, `records/readings/README.md` (5.3, 5.6)
- [x] 7. `hexorcist-records` with `list_cases`, `get_case`, `list_readings`, paths from the script location, `--records <dir>` (5.1-5.6, 6.2, 6.3)
- [x] 8. `.kiro/agents/exorcist.json` and its test; MCP lines of `tech.md` and task 22 of the engine tasks (7.1, 7.2)
- [x] 9. Stdio tests for both servers under `packages/mcp/test/` (1-7)
- [x] 10. `.github/workflows/sr-record.yml` and `tools/sr-record/` recorder, outside the workspaces (8.1)
- [x] 11. `tools/sr-record/to-readings.js` and its test under `packages/mcp/test/` with a sample artifact (8.2, 8.3)
- [ ] 12. Operator: run `sr-record` in CI and convert the artifact into `records/readings/` (8.1-8.3; not run in this batch)
