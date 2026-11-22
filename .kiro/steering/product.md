---
inclusion: always
---

# Hexorcist

Hexorcist catches "possessed" accessibility fixes: edits, often made by AI
coding agents, that make automated checkers pass while a screen reader still
announces something wrong or useless.

Examples:
- An `aria-label` that does not contain the visible text (WCAG 2.5.3 Label in Name).
- An `alt` that is a file name, a generic word, or a repeat of the text next to it.

## Positioning

Hexorcist catches accessibility fixes that pass an automated checker and still fail a screen reader. It shows what the checker sees next to what a screen reader would say (approximate), so a possessed fix is visible before it is committed. It is for people who review accessibility fixes made by coding agents.

## Purpose

Find fixes that satisfy a checker but fail a real person using a screen reader,
and show the developer why, before the change is committed.

## Users

- Front-end developers who let an AI agent fix accessibility issues.
- Screen reader users benefit in the end, because the fixes that ship are real.

## Core idea

Every finding shows two views side by side:
- **What the checker sees**: for example "has an accessible name".
- **What a screen reader would say**: for example "Close dialog, button".

The screen reader view is an approximation built from role and accessible
name. It is always labelled as approximate.

## Key features

Now:
- Rule engine with a CLI: `hexorcist check <file|dir> [--json] [--lang <code>]`.
- Twelve rules, frozen for the benchmark. Each row: what the checker sees, against what a screen reader would say (approximate).

| Rule id | WCAG | Checker sees / reader says |
| --- | --- | --- |
| `label-in-name` | 2.5.3 | has an accessible name / says a name that lacks the visible text |
| `alt-filename-duplicate` | 1.1.1 | has `alt` / says a file name, a generic word or the text twice |
| `generic-name` | 2.4.4 | has a name / says only "button" or "click here" |
| `name-prohibited` | 4.1.2 | has `aria-label` / ignores it on a role that cannot be named |
| `interactive-not-focusable` | 2.1.1 | has a widget role / announces it, but Tab never lands on it |
| `hidden-visible-content` | 1.3.1 | `aria-hidden="true"` hides decoration / skips visible text and links |
| `interactive-tabindex-removed` | 2.1.1 | valid `tabindex` / control is out of the tab order |
| `presentational-image-alt` | 1.1.1 | `img` has `alt` / says nothing, the role drops the `alt` |
| `role-strips-semantics` | 1.3.1 | valid role / loses heading, list, table or landmark meaning |
| `broken-idref` | 1.3.1 | has `aria-labelledby`, `label[for]` / gets no name from a missing id |
| `lang-mismatch` | 3.1.1, 3.1.2 | well-formed `lang` / reads the text with the wrong voice |
| `symbol-only-name` | 4.1.2 | non-empty name / says a symbol name or only the role |

Later:
- Kiro hooks that run the check on save and block a commit while the last check failed.
- Property-based tests.
- MCP server.
- Web page.

## Power for agents

`power/hexorcist/` packages Hexorcist for other coding agents as a power (`plugin.json`, the skill `judge-accessibility-fix`, and an `mcp.json` that starts `hexorcist-judge`). It is for agents that fix accessibility issues: before the agent says a fix is done, it judges the changed page and never calls the fix done while a possessed finding remains. Spoken text stays approximate.

## Out of scope

- Claiming WCAG conformance.
- Replacing testing with real assistive technology (NVDA, VoiceOver, JAWS).
- Sending page content to any network service. Page content never leaves the machine.
