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
- Rules: `label-in-name`, `alt-filename-duplicate`.

Later:
- Kiro hooks that run the check on save and block a commit while the last check failed.
- Property-based tests.
- MCP server.
- Web page.

## Out of scope

- Claiming WCAG conformance.
- Replacing testing with real assistive technology (NVDA, VoiceOver, JAWS).
- Sending page content to any network service. Page content never leaves the machine.
