# Hexorcist

Hexorcist catches possessed accessibility fixes: edits that make automated checkers pass while a screen reader still announces something wrong or useless. The spoken text it shows is approximate.

## Rules

<!-- hexorcist:rules:start -->
| Rule | Basis | What the checker sees | What a screen reader would say (approximate) | Bugfix spec |
| --- | --- | --- | --- | --- |
| `alt-filename-duplicate` | WCAG 1.1.1 | has an alt attribute | says a file name, a generic word or the nearby text twice | [possessed-alt-filename-duplicate/bugfix.md](.kiro/specs/possessed-alt-filename-duplicate/bugfix.md) |
| `broken-idref` | WCAG 1.3.1 | has aria-labelledby or label[for] | gets no name, because the referenced id does not exist | [possessed-field-patterns/bugfix.md (block-10-broken-idref)](.kiro/specs/possessed-field-patterns/bugfix.md#block-10-broken-idref) |
| `generic-name` | WCAG 2.4.4 | has a name | says only "button", "link" or "click here" | [possessed-generic-name/bugfix.md](.kiro/specs/possessed-generic-name/bugfix.md) |
| `hidden-visible-content` | WCAG 1.3.1 | aria-hidden="true" hides decoration | skips visible text and links | [possessed-field-patterns/bugfix.md (block-6-hidden-visible-content)](.kiro/specs/possessed-field-patterns/bugfix.md#block-6-hidden-visible-content) |
| `interactive-not-focusable` | WCAG 2.1.1 | has a widget role | announces the control, but Tab never lands on it | [possessed-interactive-not-focusable/bugfix.md](.kiro/specs/possessed-interactive-not-focusable/bugfix.md) |
| `interactive-tabindex-removed` | WCAG 2.1.1 | valid tabindex | the control is out of the tab order | [possessed-field-patterns/bugfix.md (block-7-interactive-tabindex-removed)](.kiro/specs/possessed-field-patterns/bugfix.md#block-7-interactive-tabindex-removed) |
| `label-in-name` | WCAG 2.5.3 | has an accessible name | says a name that lacks the visible text | [possessed-label-in-name/bugfix.md](.kiro/specs/possessed-label-in-name/bugfix.md) |
| `lang-mismatch` | WCAG 3.1.1 | well-formed lang | reads the text with the wrong voice | [possessed-field-patterns/bugfix.md (block-11-lang-mismatch)](.kiro/specs/possessed-field-patterns/bugfix.md#block-11-lang-mismatch) |
| `name-prohibited` | WCAG 4.1.2 | has aria-label | ignores the label on a role that cannot be named | [possessed-name-prohibited/bugfix.md](.kiro/specs/possessed-name-prohibited/bugfix.md) |
| `presentational-image-alt` | WCAG 1.1.1 | the img has alt | says nothing, because the role drops the alt | [possessed-field-patterns/bugfix.md (block-8-presentational-image-alt)](.kiro/specs/possessed-field-patterns/bugfix.md#block-8-presentational-image-alt) |
| `role-strips-semantics` | WCAG 1.3.1 | valid role | loses the heading, list, table or landmark meaning | [possessed-field-patterns/bugfix.md (block-9-role-strips-semantics)](.kiro/specs/possessed-field-patterns/bugfix.md#block-9-role-strips-semantics) |
| `symbol-only-name` | WCAG 4.1.2 | non-empty name | says a symbol name or only the role | [possessed-field-patterns/bugfix.md (block-12-symbol-only-name)](.kiro/specs/possessed-field-patterns/bugfix.md#block-12-symbol-only-name) |
<!-- hexorcist:rules:end -->
