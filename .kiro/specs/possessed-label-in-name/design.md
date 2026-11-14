# Design: label-in-name

Rule file: `packages/engine/src/rules/label-in-name.js`.

1. Select elements with `[aria-label], [aria-labelledby]`.
2. Skip elements that are, or are inside, `aria-hidden="true"` or `hidden`. Only check roles whose name normally comes from content: button, link, checkbox, radio, switch, tab, menuitem (and its checkbox/radio variants), option, treeitem.
3. Compute `visibleText` from the element's text content with `aria-hidden` subtrees and `img`/`svg` content excluded (an `img` alt does not count as visible text). Normalize: lowercase, collapse whitespace, trim. Skip when empty.
4. Compute the accessible name with `dom-accessibility-api`. Normalize the same way. If the `aria-labelledby` ids resolve to nothing, the author-supplied name is absent: skip.
5. If the normalized name does not contain the normalized visible text, report a finding.
6. `checkerSees`: `has an accessible name: "<name>"`. `readerSays`: `<name>, <role>`.

Fixtures: `fixtures/label-in-name/possessed.html` (aria-label "Send" on visible "Submit"; aria-labelledby pointing to unrelated text) and `real.html` (same markup, name contains visible text).
