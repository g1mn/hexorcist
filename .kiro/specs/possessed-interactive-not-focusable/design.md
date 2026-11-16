# Design: interactive-not-focusable

Rule file: `packages/engine/src/rules/interactive-not-focusable.js`.

1. Select `[role]`. The explicit role is the first whitespace-separated token of the attribute, lowercased. Keep `button`, `link`, `checkbox`, `radio`, `switch`, `tab`, `menuitem`.
2. Skip elements that are, or are inside, `aria-hidden="true"` or `hidden`.
3. Skip natively focusable elements: `a[href]`, `area[href]`, `button`, `select`, `textarea`, `input` other than `type="hidden"`, `iframe`, `summary`, `audio[controls]`, `video[controls]`, and elements with `contenteditable` other than `"false"`.
4. Skip when `tabindex` parses as an integer of 0 or more.
5. Skip when the element has `disabled` or `aria-disabled="true"`.
6. Skip when an ancestor has an `aria-activedescendant` attribute (that container keeps focus and points at the active item).
7. Roving tabindex: the container is the closest ancestor with role `tablist`, `menu`, `menubar`, `radiogroup`, `toolbar`, `listbox`, `grid`, `tree` or `group`, or else the parent element. Skip when another element in that container with the same explicit role has a `tabindex` of 0 or more.
8. `checkerSees`: `has role "<role>"` (key `checkerRolePresent`). `readerSays`: `approximateSpeech(name, role)`; when the name is empty, just the role. Message key `interactiveNotFocusable`.

Fixtures: `fixtures/interactive-not-focusable/possessed.html` (`div role="button"` without tabindex, `span role="link"` with `tabindex="-1"`, a tablist where no tab has `tabindex="0"`, `div role="checkbox"`) and `real.html` (the same with `tabindex="0"`, native `a[href]`, roving tabindex on the tablist, native `input type="checkbox"`).
