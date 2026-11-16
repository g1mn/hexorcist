# Bugfix: possessed generic name

## Current behavior
An interactive element gets an author-supplied accessible name that is only a generic word, such as `aria-label="button"` on an icon button or `aria-label="click here"` on a link. Automated checkers see "has an accessible name" and pass. A screen reader says "button, button" or "click here, link", which does not tell the user what the control does. Hexorcist does not flag this.

Example: `<button aria-label="button"><svg></svg></button>` is announced "button, button".

Basis: WCAG 2.4.4 Link Purpose (In Context), 2.4.6 Headings and Labels, 4.1.2 Name, Role, Value.

## Expected behavior
1. WHEN an interactive element has an author-supplied accessible name that, after normalization, is one of the words in `packages/engine/src/data/generic-names.json`, THE SYSTEM SHALL report a finding with rule `generic-name`, wcag `2.4.4`, verdict `possessed`.
2. Interactive elements are: native `button`, `a[href]`, `input` of type `button`, `submit`, `reset` or `image`, and any element whose role is `button`, `link`, `menuitem`, `tab`, `switch`, `checkbox` or `radio`.
3. An author-supplied name comes from `aria-labelledby`, `aria-label`, `title`, or the `alt` of an image that is the element's only content (for `input type="image"`, its own `alt`).
4. The generic list is: `button`, `link`, `icon`, `image`, `img`, `click`, `click here`, `here`, `more`, `read more`, `learn more`, `details`, `info`, `menu item`, `tab`, `untitled`, `label`, `x`.
5. Matching SHALL ignore case, surrounding whitespace, repeated inner whitespace and trailing punctuation.
6. THE finding SHALL show `checkerSees` (a name is present) and `readerSays` (approximate `<name>, <role>`).

## Unchanged behavior
1. Generic words that come from the element's visible content (a visible "Read more" link) are not flagged.
2. Author-supplied names that are specific (`aria-label="Close dialog"`) are not flagged.
3. Non-interactive elements with a generic `aria-label` are not flagged by this rule.
