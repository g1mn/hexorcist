# Bugfix: possessed name prohibited

## Current behavior
An `aria-label` or `aria-labelledby` is put on an element whose role cannot be named, for example `<span class="info" aria-label="More info">ⓘ</span>`. The markup looks labelled and a checker that only looks for a name attribute is satisfied. Screen readers usually ignore names on these roles, so the user hears "ⓘ" or nothing, and the meaning never reaches them. Hexorcist does not flag this.

Basis: WCAG 4.1.2 Name, Role, Value, and 1.1.1 Non-text Content when the element only contains a symbol or icon.

## Expected behavior
1. WHEN an element has a non-empty `aria-label` or `aria-labelledby` and its role is one of the WAI-ARIA 1.2 roles which cannot be named (`caption`, `code`, `deletion`, `emphasis`, `generic`, `insertion`, `none`, `paragraph`, `presentation`, `strong`, `subscript`, `superscript`), THE SYSTEM SHALL report a finding with rule `name-prohibited`, wcag `4.1.2`, verdict `possessed`.
2. The role SHALL come from `getRole` in `dom-accessibility-api`, implicit roles included.
3. THE finding SHALL show `checkerSees` (the label attribute and its value) and `readerSays` (approximate: the element's text content, because the name is ignored).

## Unchanged behavior
1. The same attribute on roles that allow naming (`button`, `link`, `img`, `navigation`, `region`, `dialog`, `group` and others) is not flagged.
2. A `span` with `role="img"` and an `aria-label` is not flagged.
3. Visually hidden text inside the element (no label attribute) is not flagged.
