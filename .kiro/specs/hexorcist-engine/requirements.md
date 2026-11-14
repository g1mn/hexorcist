# Requirements: Hexorcist engine

## Introduction
The engine parses HTML, runs rules that detect "possessed" accessibility fixes, and reports each finding with two views: what the checker sees and what a screen reader would approximately say.

## Requirements

### 1. Check files from the command line
**User story:** As a front-end developer, I want to run `hexorcist check <file|dir>`, so that I can review an AI agent's accessibility fixes before committing.

Acceptance criteria:
1.1 WHEN the path is an HTML file, THE SYSTEM SHALL scan that file.
1.2 WHEN the path is a directory, THE SYSTEM SHALL scan every `*.html` file below it in sorted order and print paths relative to the given path.
1.3 WHEN no finding has verdict `possessed`, THE SYSTEM SHALL exit with code 0.
1.4 WHEN at least one finding has verdict `possessed`, THE SYSTEM SHALL exit with code 1.
1.5 WHEN the arguments are invalid or a path cannot be read, THE SYSTEM SHALL print a message to stderr and exit with code 2.

### 2. Machine-readable output
**User story:** As a tool author, I want JSON output, so that hooks and other tools can parse results.

Acceptance criteria:
2.1 WHEN `--json` is given, THE SYSTEM SHALL print exactly one JSON document on stdout and nothing else.
2.2 THE SYSTEM SHALL include `tool`, `version`, `approximate: true`, `files` and `summary` in the document.
2.3 THE SYSTEM SHALL give each finding `rule`, `wcag`, `verdict`, `selector`, `visibleText`, `checkerSees`, `readerSays` and `message`.
2.4 THE SYSTEM SHALL keep JSON keys, rule ids and values of `rule`, `wcag` and `verdict` in English regardless of `--lang`.

### 3. Two views per finding
**User story:** As a developer, I want to see what the checker sees next to what a screen reader would say, so that I understand why the fix is useless.

Acceptance criteria:
3.1 WHEN a finding is printed as text, THE SYSTEM SHALL show the checker view and the reader view side by side and include the word "approximate".
3.2 THE SYSTEM SHALL build `readerSays` from the accessible name and role, in the form `<name>, <role>`.
3.3 THE SYSTEM SHALL NOT present `readerSays` as a recording of a real screen reader.

### 4. Rules
**User story:** As a maintainer, I want one rule per file, so that rules are easy to add and test.

Acceptance criteria:
4.1 THE SYSTEM SHALL run every registered rule on every parsed document.
4.2 THE SYSTEM SHALL provide the rules `label-in-name` and `alt-filename-duplicate`.
4.3 WHEN a rule throws, THE SYSTEM SHALL report an error for that file and exit with code 2.
4.4 THE SYSTEM SHALL parse HTML with scripts disabled and without loading subresources.

### 5. Languages
**User story:** As a developer who does not read English, I want messages in my language.

Acceptance criteria:
5.1 THE SYSTEM SHALL provide locale files for `en`, `ko`, `ja`, `zh-Hans`, `zh-Hant`, `es`, `fr`, `de`, `pt`, `vi` with identical keys.
5.2 WHEN `--lang` names an unknown language, THE SYSTEM SHALL use `en`.
5.3 WHEN `--lang` is not given, THE SYSTEM SHALL use `en`.

### 6. No network
**User story:** As a user, I want my page content to stay on my machine.

Acceptance criteria:
6.1 THE SYSTEM SHALL NOT send page content over any network.
6.2 WHEN a test calls `fetch`, THE TEST SETUP SHALL make it throw.
