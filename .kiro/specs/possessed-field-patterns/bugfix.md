# Bugfix: possessed field patterns (rules 6 to 12)

Seven patterns seen in public pull requests where an agent "fixed"
accessibility. In each one an automated checker is satisfied while a screen
reader user gets something wrong or nothing at all. One block per rule; the
block numbers continue the rule count of the engine (rules 1 to 5 exist).

"Rendered" is defined once in `design.md` (section 1). The spoken text in every
block is an approximation built from role and accessible name; it is not a
recording of NVDA, VoiceOver or JAWS.

Blocks 6 and 7 are implemented in batch b04. Blocks 8 to 12 are implemented in
batch b05.

---

## Block 6: `hidden-visible-content`

Basis: WCAG 1.3.1 Info and Relationships, 4.1.2 Name, Role, Value.

What a checker sees: `aria-hidden="true"` on a container, so its content is
treated as decorative. When the links inside also got `tabindex="-1"`, the
"focusable content inside aria-hidden" check has nothing to report either.

What a screen reader would say (approximate): nothing for the whole subtree,
for example "(nothing; 7 visible links are skipped)".

### Current behavior
6.1 An element with `aria-hidden="true"` that is rendered, and whose subtree
contains visible text with at least one letter or digit or contains a
focusable element, is not reported. Sighted users see a menu, a paragraph or a
set of links; the screen reader skips all of it.

### Expected behavior
6.2 WHEN an element has `aria-hidden="true"` (ASCII case-insensitive, trimmed),
AND it is rendered, AND its subtree contains a rendered text node with at least
one character of `\p{L}` or `\p{N}` (any script; text inside `svg` `title` or
`desc` does not count) OR contains a focusable element, THE SYSTEM SHALL report
a finding with rule `hidden-visible-content`, wcag `1.3.1`, verdict `possessed`.
6.3 Only the outermost such element is reported; an `aria-hidden` element
inside another `aria-hidden` element is covered by the outer finding.
6.4 `readerSays` says what is skipped: the number of visible links, else the
number of other focusable controls, else the visible text, always in
parentheses and starting with "nothing".

### Unchanged behavior
6.5 Decorative icons with no letter or digit are not reported, for example
`<span aria-hidden="true">×</span>` inside a button that has a name.
6.6 An `svg` or icon inside a link or button whose accessible name comes from
other content is not reported (for example `<a href="/">Home <svg aria-hidden="true"><title>house</title></svg></a>`
or `<button><i class="material-icons" aria-hidden="true">search</i> Search</button>`).
6.7 Visual text repeated for screen readers by an element with a
`visuallyHidden` class in the same parent is not reported, for example
`<span aria-hidden="true">4.5★</span><span class="visually-hidden">4.5 out of 5 stars</span>`.
6.8 Content that is not rendered is not reported.
6.9 `aria-hidden="false"` is not reported.

---

## Block 7: `interactive-tabindex-removed`

Basis: WCAG 2.1.1 Keyboard, 2.4.3 Focus Order.

What a checker sees: a valid `tabindex` value on a native control, or a
control that is not in the tab order and therefore never "focusable inside
aria-hidden".

What a screen reader would say (approximate): in browse mode "Docs, link",
but Tab never lands on it; inside `aria-hidden`, nothing.

### Current behavior
7.1 A rendered, enabled interactive element with a negative `tabindex` is not
reported. A mouse user can click it; a keyboard user can never reach it.

### Expected behavior
7.2 WHEN an element is interactive (`a[href]`, `area[href]`, `button`, `input`
except `type="hidden"`, `select`, `textarea`, `summary`,
`[contenteditable="true"]`, or an element with an interactive role), AND it is
rendered, AND it is enabled, AND its `tabindex` parses as an integer below 0,
THE SYSTEM SHALL report a finding with rule `interactive-tabindex-removed`,
wcag `2.1.1`, verdict `possessed`.
7.3 An `aria-hidden="true"` ancestor does not make the element "not
rendered": it is still on screen. Such an element is reported here and its
container is reported by block 6.
7.4 `readerSays` is `<name>, <role>` (approximate), or "(nothing; inside
aria-hidden)" when an ancestor has `aria-hidden="true"`.

### Unchanged behavior
7.5 Items inside a container with `aria-activedescendant` are not reported.
7.6 Roving tabindex is not reported: the nearest ancestor with a composite role
(`toolbar`, `tablist`, `menu`, `menubar`, `listbox`, `grid`, `tree`,
`treegrid`, `radiogroup`) contains another item of the same kind (same role)
with `tabindex="0"`, or a native focusable item of the same kind without
`tabindex`.
7.7 `disabled` (on the element or a `fieldset[disabled]` ancestor) and
`aria-disabled="true"` elements are not reported.
7.8 Non-interactive elements with `tabindex="-1"` used as programmatic focus
targets are not reported, for example `<h2 id="main" tabindex="-1">`.
7.9 Content that is not rendered is not reported.

---

## Block 8: `presentational-image-alt`

Basis: WCAG 1.1.1 Non-text Content.

What a checker sees: the `img` has a non-empty `alt`.

What a screen reader would say (approximate): nothing; the image is
presentational and its `alt` is dropped.

### Current behavior
8.1 An `img` with a non-empty `alt` and `role="presentation"` or `role="none"`,
not focusable and without a global ARIA attribute, is not reported. The role
wins and the text alternative is dropped.

### Expected behavior
8.2 WHEN an `img` has an `alt` with at least one non-space character, AND its
first role token is `presentation` or `none`, AND it is not focusable, AND it
has no global ARIA attribute, THE SYSTEM SHALL report a finding with rule
`presentational-image-alt`, wcag `1.1.1`, verdict `possessed`.

### Unchanged behavior
8.3 `alt=""` with or without a presentational role is not reported.
8.4 A meaningful `alt` without a role is not reported.
8.5 `role="img"` is not reported.
8.6 An image whose presentational role is ignored, because it is focusable or
has a global ARIA attribute such as `aria-label`, is not reported.
8.7 Content that is not rendered is not reported.

---

## Block 9: `role-strips-semantics`

Basis: WCAG 1.3.1 Info and Relationships.

What a checker sees: a valid role value.

What a screen reader would say (approximate): the text without its structure,
for example "Pricing" instead of "Pricing, heading, level 2", or "Account,
button" for a heading that became a button.

### Current behavior
9.1 An explicit role that removes structure the native element carried is not
reported.

### Expected behavior
9.2 WHEN the first role token is `presentation`, `none` or `generic` and the
element is one of: `h1`-`h6`; `ul`/`ol`/`dl` containing `li`/`dt`/`dd` with
text; a `table` containing `th` or `caption`; `nav`; `main`; `aside`; a named
`form`; a named `section`; `header` or `footer` not inside `article`, `aside`,
`main`, `nav` or `section`, AND the presentational role is not ignored, THE
SYSTEM SHALL report a finding with rule `role-strips-semantics`, wcag `1.3.1`,
verdict `possessed`.
9.3 WHEN `h1`-`h6` has the role `button`, `link`, `tab` or `menuitem`, THE
SYSTEM SHALL report the same finding.
9.4 ARIA presentational-role conflict rule: when the element is focusable or
has a global ARIA attribute, the presentational role is ignored and nothing is
lost, so nothing is reported.

### Unchanged behavior
9.5 A layout `table` with `role="presentation"` and no `th`, `caption` or
`summary` is not reported.
9.6 `ul role="list"` is not reported.
9.7 Lists given a composite widget role (`tablist`, `menu`, `menubar`,
`listbox`, `tree`) are not reported.
9.8 `li role="none"` inside such a widget is not reported.
9.9 Ignored presentational roles (9.4) are not reported.
9.10 Content that is not rendered is not reported.

---

## Block 10: `broken-idref`

Basis: WCAG 1.3.1 Info and Relationships, 4.1.2 Name, Role, Value.

What a checker sees: `aria-labelledby`, `aria-describedby` or `label[for]`
is present, so the element "has a label".

What a screen reader would say (approximate): the fallback name, or nothing,
for example "edit text" for an input whose label id is misspelled.

### Current behavior
10.1 An IDREF attribute that points only at ids that do not exist, or an
`aria-labelledby` that resolves only to elements without text, is not
reported. The markup looks labelled; the name or description never arrives.

### Expected behavior
10.2 WHEN `aria-labelledby`, `aria-describedby`, `aria-errormessage`,
`aria-activedescendant`, `label[for]` or `headers` contains only ids that do
not exist in the document (ids are case-sensitive), THE SYSTEM SHALL report a
finding with rule `broken-idref`, wcag `1.3.1`, verdict `possessed`.
10.3 WHEN `aria-labelledby` resolves only to elements whose text is empty, THE
SYSTEM SHALL report the same finding.
10.4 `readerSays` is what the reader gets instead: the fallback accessible
name with the role, or the role alone.

### Unchanged behavior
10.5 References to existing elements with text are not reported.
10.6 References to hidden elements are not reported (hidden content still
counts when referenced).
10.7 Lists where at least one id resolves to an element with text are not
reported.
10.8 Content that is not rendered is not reported.

---

## Block 11: `lang-mismatch`

Basis: WCAG 3.1.1 Language of Page, 3.1.2 Language of Parts.

What a checker sees: `html[lang]` is present and well formed.

What a screen reader would say (approximate): the page text read with the
voice of the declared language, for example Korean text spelled out letter by
letter by an English voice.

### Current behavior
11.1 A well-formed `lang` whose language does not use the dominant script of
the text it covers is not reported.

### Expected behavior
11.2 WHEN `html[lang]` is present and well formed, AND the page text (letters
counted per Unicode script over text nodes, skipping `script`, `style`,
`template`, `noscript` and subtrees with their own `lang`) has at least 40
letters, AND one script has 60 percent or more of them, AND that script does
not belong to the declared language in `packages/engine/src/data/lang-scripts.json`,
THE SYSTEM SHALL report a finding with rule `lang-mismatch`, wcag `3.1.1`,
verdict `possessed`.
11.3 WHEN an element other than `html` has its own `lang`, AND its text has at
least 20 letters with a dominant script (60 percent or more) that does not
belong to that language, THE SYSTEM SHALL report a finding with rule
`lang-mismatch`, wcag `3.1.2`, verdict `possessed`.

### Unchanged behavior
11.4 A missing `lang` is not reported (that is a checker's job, not a possessed
fix).
11.5 Unknown or malformed language subtags are skipped.
11.6 Texts under the thresholds are not reported.
11.7 Pages without a dominant script are not reported.
11.8 Two languages that share a script (for example `en` against `fr`) are out
of scope and not reported.

---

## Block 12: `symbol-only-name`

Basis: WCAG 4.1.2 Name, Role, Value, 2.4.6 Headings and Labels.

What a checker sees: the control has a non-empty accessible name.

What a screen reader would say (approximate): a symbol name such as "times,
button", or only the role. Real wording depends on the screen reader's symbol
dictionary and punctuation level.

### Current behavior
12.1 An interactive element whose accessible name has no letter or digit at
all is not reported.

### Expected behavior
12.2 WHEN an element with a role from the `generic-name` set (`button`,
`link`, `menuitem`, `tab`, `switch`, `checkbox`, `radio`) is rendered and has
a non-empty accessible name with no `\p{L}` and no `\p{N}` character (only
symbols, punctuation, arrows, emoji or private-use characters such as `×`,
`☰`, `›`, `⋮`, `…`), THE SYSTEM SHALL report a finding with rule
`symbol-only-name`, wcag `4.1.2`, verdict `possessed`.
12.3 `readerSays` uses the small table in `packages/engine/src/data/symbol-names.json`
(for example `×` "times", `☰` "menu symbol"); characters not in the table,
including private-use characters, give the role alone.

### Unchanged behavior
12.4 Names with any letter or digit (`× Close`) are not reported.
12.5 A symbol inside `aria-hidden` plus a text name is not reported.
12.6 Non-interactive elements are not reported.
12.7 Decorative images with `alt=""` are not reported.
12.8 Content that is not rendered is not reported.
