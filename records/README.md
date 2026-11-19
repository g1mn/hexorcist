# Records

Field cases for the benchmark: public pull requests where an accessibility edit left checkers quiet.

`cases.json` holds links, line numbers, measured numbers and labels only. No code is copied from the recorded projects. To look at the markup, follow the pull request link and the `base_sha` and `head_sha` commits.

- `checker` numbers were measured by the operator with axe-core (see `measured_with`).
- `approx_reading` numbers come from the Chromium accessibility tree. They are approximate and are not a screen reader recording.
- `real_reading` stays `null` until a real screen reader recording exists in `readings/`.
- `label` stays `null` until a person labels the case.

`readings/` holds real screen reader output only; see `readings/README.md`.

The MCP server `hexorcist-records` (`packages/mcp/bin/records.js`) serves these files read-only.
