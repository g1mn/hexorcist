# Design: label-in-name

Rule file: `packages/engine/src/rules/label-in-name.js`.

1. Select elements with `[aria-label], [aria-labelledby]`.
2. Skip elements that are, or are inside, `aria-hidden="true"` or `hidden`. Only check roles whose name normally comes from content: button, link, checkbox, radio, switch, tab, menuitem (and its checkbox/radio variants), option, treeitem.
3. Compute `visibleText` from the element's text content with `aria-hidden` subtrees and `img`/`svg` content excluded (an `img` alt does not count as visible text). Skip when it has no words (see "Contains" below).
4. Compute the accessible name with `dom-accessibility-api`. If the `aria-labelledby` ids resolve to nothing, the author-supplied name is absent: skip.
5. If the name does not contain the visible text (see "Contains"), report a finding.
6. `checkerSees`: `has an accessible name: "<name>"`. `readerSays`: `<name>, <role>`.

## Contains

Implemented by `wordsOf` and `containsWords` in `packages/engine/src/a11y.js`, and checked by property 1 in `packages/engine/test/properties.test.js`.

1. Case: both strings are put through Unicode NFKC and then `toLowerCase()`.
2. Words: a word is a maximal run of letters, marks and digits (`[\p{L}\p{M}\p{N}]+`). Everything else (whitespace, punctuation such as `. , ! ? : ; - ' " &`, symbols) is a separator and is dropped. So `"Submit!"`, `" submit "` and `"SUBMIT"` all give the word list `["submit"]`, and `"e-mail"` gives `["e", "mail"]`.
3. Word boundaries: the name contains the visible text when the visible word list appears in the name word list as a contiguous run of whole words. `"Submit order"` contains `"Submit"`; `"Resubmit"` does not contain `"Submit"`; `"Send the form"` does not contain `"form send"`.
4. Scripts without spaces: words are not segmented inside a run of letters, so a Japanese or Korean run counts as one word. `"保存する"` does not contain `"保存"`; `"保存 する"` does.
5. Visible text that has no words (only symbols or punctuation, such as `→` or `×`) counts as icon-only and is not checked.

Fixtures: `fixtures/label-in-name/possessed.html` (aria-label "Send" on visible "Submit"; aria-labelledby pointing to unrelated text) and `real.html` (same markup, name contains visible text).
