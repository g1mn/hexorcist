# Requirements: Kiro hooks

## Introduction
Four Kiro hooks close the loop between an AI agent and Hexorcist. The agent saves a page, the hook judges it and sends the two views back, a commit is blocked while the last judgement found a possessed fix, and a receipt is written when the agent stops.

Scope note: only `.html` and `.htm` files are checked for now. JSX, TSX, Vue and Svelte come in a later batch (the list lives in `hexorcist.config.json`, key `extensions`).

## Requirements

### 1. Judge a saved file
**User story:** As a developer who lets an agent fix accessibility issues, I want every saved page judged at once, so that the agent sees at once when its fix is possessed.

Acceptance criteria:
1.1 WHEN `hook judge` receives a JSON payload on STDIN, THE SYSTEM SHALL collect every string up to depth 4 that ends in a configured extension, resolve it inside the root, and drop ignored and missing files.
1.2 WHEN at least one file is left, THE SYSTEM SHALL check exactly those files.
1.3 WHEN no file is left, or the payload is empty, has no path or cannot be parsed, THE SYSTEM SHALL check the files found by `check --changed`.
1.4 WHEN the root is not a git repository, THE SYSTEM SHALL find no changed files and exit 0 with no output.
1.5 WHEN a finding has verdict `possessed`, THE SYSTEM SHALL print one block per finding on stderr with "What the checker sees", "What a screen reader would say (approximate)" and a fix hint, and exit 1.
1.6 WHEN nothing is possessed, THE SYSTEM SHALL print nothing and exit 0.
1.7 WHEN a path is ignored by the configuration, THE SYSTEM SHALL skip it.

### 2. Changed files
**User story:** As a developer, I want to check only what I changed, so that I do not scan the whole repository.

Acceptance criteria:
2.1 WHEN `check --changed` runs, THE SYSTEM SHALL check the web files reported by `git diff --name-only HEAD` plus the untracked files, run with `git -C <root>`.
2.2 THE SYSTEM SHALL skip files that are ignored by the configuration or that have another extension.
2.3 THE SYSTEM SHALL use no network.
2.4 WHEN `--json` is given, THE SYSTEM SHALL print the same report as `check --json`.
2.5 WHEN the root is not a git repository, THE SYSTEM SHALL check no file and report zero files.

### 3. Configuration
**User story:** As a maintainer, I want one file that says which paths hold possessed markup on purpose, so that hooks do not report fixtures and tests.

Acceptance criteria:
3.1 THE SYSTEM SHALL read `hexorcist.config.json` in the root with `ignore` (glob list) and `extensions` (list).
3.2 WHEN the file is missing or invalid, THE SYSTEM SHALL use the defaults `["fixtures/**", "packages/engine/test/**", "node_modules/**"]` and `[".html", ".htm"]`.
3.3 THE SYSTEM SHALL apply the ignore list in `hook judge`, `hook gate`, `hook receipt` and `check --changed`.
3.4 THE SYSTEM SHALL NOT apply the ignore list in `hook expect`.

### 4. State file
**User story:** As a developer, I want the last judgement remembered, so that later hooks can act on it.

Acceptance criteria:
4.1 WHEN `hook judge` has checked files, THE SYSTEM SHALL write `.hexorcist/last-check.json` with `checkedAt`, `files`, `summary` and `findings` (`rule`, `file`, `selector`, `checkerSees`, `readerSays`, `verdict`).
4.2 WHEN a file is checked again, THE SYSTEM SHALL replace its earlier findings and keep the findings of other files that still exist.
4.3 THE SYSTEM SHALL keep `.hexorcist/` out of git.

### 5. Block a commit
**User story:** As a developer, I want a commit blocked while the last check found a possessed fix, so that the fix is not committed.

Acceptance criteria:
5.1 WHEN `hook gate` reads a payload whose `tool_input` holds a shell command that runs `git commit`, and the state file has possessed findings, THE SYSTEM SHALL print the reason and the findings on stderr and exit 2.
5.2 WHEN the command is any other command, THE SYSTEM SHALL exit 0 with no output.
5.3 WHEN there is no state file, or it cannot be read, THE SYSTEM SHALL allow the call.
5.4 THE SYSTEM SHALL offer no environment variable or option that skips the gate. The way out is to fix the markup and judge again.
5.5 THE SYSTEM SHALL NOT write any file in `hook gate`.

### 6. Receipt
**User story:** As a reviewer, I want a record of what was checked when the agent stopped, so that I can see which rules ran.

Acceptance criteria:
6.1 WHEN `hook receipt` runs, THE SYSTEM SHALL write `.hexorcist/receipts/<UTC timestamp>.json` with `head` (git HEAD or null), `version`, `rules` (id and sha256 of each rule file), `lastCheck` (the summary or null) and `approximate: true`.
6.2 THE SYSTEM SHALL print `receipt <path> possessed=<n> rules=<m>` on stdout.
6.3 THE SYSTEM SHALL exit 0 in every case, also without a state file or a git repository.

### 7. Hook files
**User story:** As a user of Kiro, I want the hooks registered in `.kiro/hooks/`, so that they run without setup.

Acceptance criteria:
7.1 THE SYSTEM SHALL provide `judge-on-save`, `update-fixture-expectations`, `block-commit` and `receipt-on-stop`, one JSON file each, with `"version": "v1"`.
7.2 THE SYSTEM SHALL use the triggers `PostFileSave`, `PostFileCreate`, `PreToolUse` and `Stop`.
7.3 THE SYSTEM SHALL write `block-commit.json` and `receipt-on-stop.json` only after `hook gate` and `hook receipt` exist.

### 8. Privacy and language
Acceptance criteria:
8.1 THE SYSTEM SHALL use no network and send no page content anywhere.
8.2 THE SYSTEM SHALL take messages of the hook modes from the 10 locale files with identical keys.
8.3 THE SYSTEM SHALL label spoken text as approximate.
