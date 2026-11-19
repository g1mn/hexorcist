# Requirements: MCP servers

## Introduction
Two read-only MCP servers over stdio let an AI agent use Hexorcist while it edits markup. `hexorcist-judge` checks pages, explains rules and gives the approximate spoken text. `hexorcist-records` serves recorded field cases from public pull requests, with the checker numbers that were measured on them and any real screen reader recordings that exist.

Scope note: the rules are frozen (see `packages/engine/src/rules/FROZEN.txt`). The servers reuse the engine and change no rule or listed dependency. The spoken text is always approximate; a real recording is served only from `records/readings/` and never invented.

## Requirements

### 1. Compatibility with b02
**User story:** As a developer who configured `check_html` in b02, I want it to keep working, so that my client does not break.

Acceptance criteria:
1.1 THE SYSTEM SHALL keep the tool `check_html` with input `{ "html": string, "lang"?: string }` and the same result as in b02.
1.2 THE SYSTEM SHALL name the server `hexorcist-judge` and start it with `node packages/mcp/bin/judge.js`.
1.3 THE SYSTEM SHALL list exactly the tools `check_html`, `check`, `explain` and `speak` on `hexorcist-judge`.

### 2. Check a page
**User story:** As an agent, I want to check an HTML string or a file in the repository, so that I see both views before I call a fix done.

Acceptance criteria:
2.1 WHEN `check` receives `html`, THE SYSTEM SHALL return the result of the same `checkHtml` function as `check_html`.
2.2 WHEN `check` receives `path`, THE SYSTEM SHALL resolve it against the repository root, read the file and return the `hexorcist check --json` report for that one file.
2.3 WHEN both or neither of `html` and `path` are given, THE SYSTEM SHALL return an error result.
2.4 WHEN `path` resolves outside the repository root (also through a symbolic link), does not exist, is not a file, or lacks a configured extension, THE SYSTEM SHALL return an error result.
2.5 THE SYSTEM SHALL return the report as text content and as `structuredContent`, with `"approximate": true`.
2.6 THE SYSTEM SHALL NOT write `.hexorcist/` state or any other file.

### 3. Explain a rule
**User story:** As an agent, I want a rule explained, so that I know what the checker sees, what a screen reader would say and how to fix it.

Acceptance criteria:
3.1 WHEN `explain` receives a registered rule id, THE SYSTEM SHALL return the id, its WCAG basis, what a checker sees, what a screen reader would say (labelled approximate), the fix hint and the path of its bugfix spec.
3.2 THE SYSTEM SHALL take the text from rule metadata and the locale files, in the requested language.
3.3 WHEN the rule id is unknown, THE SYSTEM SHALL return an error result that lists the known ids.

### 4. Speak a page
**User story:** As an agent, I want the approximate spoken lines of a page or one element, so that I can compare them with the visible text.

Acceptance criteria:
4.1 WHEN `speak` receives `html`, THE SYSTEM SHALL return the approximate spoken lines of the document, one per line.
4.2 WHEN `selector` is given, THE SYSTEM SHALL return the lines of the first matching element; WHEN it matches nothing or is invalid, THE SYSTEM SHALL return an error result.
4.3 THE SYSTEM SHALL end the text with a line that says the text is approximate, in the requested language.

### 5. Field cases
**User story:** As a reviewer of the benchmark, I want the recorded field cases, so that I can see where checkers stayed quiet on a possessed edit.

Acceptance criteria:
5.1 THE SYSTEM SHALL name the server `hexorcist-records` and start it with `node packages/mcp/bin/records.js`.
5.2 THE SYSTEM SHALL read `records/` relative to the script's own location; WHEN `--records <dir>` is given, THE SYSTEM SHALL read that folder instead (for tests).
5.3 WHEN `list_cases` is called, THE SYSTEM SHALL return `{ "cases": [...] }` with id, PR link, file, lines, pattern, expected rules and checker numbers, filtered by `rule` and cut to `limit` when given.
5.4 WHEN `get_case` receives a known id, THE SYSTEM SHALL return the case in full; WHEN the id is unknown, THE SYSTEM SHALL return an error result.
5.5 WHEN `list_readings` is called, THE SYSTEM SHALL return `{ "readings": [...] }` from `records/readings/*.json`, filtered by `case_id` when given.
5.6 WHEN no reading exists, THE SYSTEM SHALL return an empty list and a note that no real screen reader recording exists yet, and SHALL NOT invent one.

### 6. Limits and safety
**User story:** As a maintainer, I want the servers to be safe to run in any workspace, so that no page content leaves the machine.

Acceptance criteria:
6.1 THE SYSTEM SHALL accept `html` up to 2 MB (UTF-8 bytes) and return an error result for larger input.
6.2 WHEN input is invalid or a tool fails, THE SYSTEM SHALL return a result with `isError: true` and a short message, and SHALL NOT crash.
6.3 THE SYSTEM SHALL use no network, write no file and send no telemetry.
6.4 WHEN `lang` is unknown, THE SYSTEM SHALL return an error result.

### 7. Registration
**User story:** As a Kiro user, I want both servers available to one workspace agent, so that I do not configure them by hand.

Acceptance criteria:
7.1 THE SYSTEM SHALL register both servers in `.kiro/agents/exorcist.json` with `command: "node"`, a relative script path, no `env` and not disabled.
7.2 THE SYSTEM SHALL give the agent the tools `read`, `@hexorcist-judge` and `@hexorcist-records`, and a prompt that runs the judge on every changed page, never calls a fix done while a possessed finding remains, and says the spoken text is approximate.

### 8. Readings from a real screen reader
**User story:** As the operator, I want to record a real screen reader on the recorded cases in CI, so that the approximate reading can be compared with real output later.

Acceptance criteria:
8.1 THE SYSTEM SHALL provide a manually started workflow that records NVDA on the selected cases for `base` and `head`, and uploads the result as an artifact.
8.2 THE SYSTEM SHALL provide `tools/sr-record/to-readings.js`, which uses only Node built-ins and converts artifact files into `records/readings/<case>.<screen reader>.<base|head>.json`.
8.3 WHEN converted readings exist, THE SYSTEM SHALL serve them through `list_readings`.
