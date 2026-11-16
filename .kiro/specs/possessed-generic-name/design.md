# Design: generic-name

Rule file: `packages/engine/src/rules/generic-name.js`. Word list: `packages/engine/src/data/generic-names.json` (a JSON array of lowercase strings, so later batches can extend it without touching code).

1. Select every element. Keep those whose role from `getRole` (`roleOf`) is one of `button`, `link`, `menuitem`, `tab`, `switch`, `checkbox`, `radio`. This covers native `button`, `a[href]`, `input` of type `button`/`submit`/`reset`/`image`, native checkboxes and radios, and explicit roles.
2. Skip elements that are, or are inside, `aria-hidden="true"` or `hidden`.
3. Decide whether the name is author-supplied, in accessible name order:
   - `aria-labelledby` with at least one id that resolves: author-supplied.
   - else a non-empty `aria-label`: author-supplied.
   - else `input type="button|submit|reset"`: the name is the `value`, which is visible. Not author-supplied.
   - else `input type="image"`: the name is `alt` or `title`. Author-supplied.
   - else when the element has visible text (`visibleText`): the name comes from content. Not author-supplied, skip.
   - else when the element contains an `img` with a non-empty `alt`, or has a non-empty `title`: author-supplied.
   - else: no author-supplied name, skip.
4. Compute the accessible name with `dom-accessibility-api`.
5. Normalize: lowercase, collapse whitespace, trim, then remove trailing Unicode punctuation (`\p{P}`) and whitespace. If the result is in the list, report.
6. `checkerSees`: `has an accessible name: "<name>"` (key `checkerNamePresent`). `readerSays`: `approximateSpeech(name, role)`, for example `button, button`. Message key `genericName`.
7. wcag is reported as `2.4.4` (the finding also relates to 2.4.6 and 4.1.2; the message names the purpose problem).

Fixtures: `fixtures/generic-name/possessed.html` (icon button with `aria-label="button"`, link with `aria-label="Click here."`, `role="tab"` with `aria-labelledby` pointing to "Tab", image link whose only content is `<img alt="link">`, `input type="image" alt="icon"`, button with `title="More"` and only an svg) and `real.html` (the same markup with specific names).

Interplay: an `<img alt="image">` inside a link is also flagged by `alt-filename-duplicate`. The fixtures avoid that word so each fixture shows one rule.
