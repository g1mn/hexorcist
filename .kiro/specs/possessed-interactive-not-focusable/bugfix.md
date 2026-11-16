# Bugfix: possessed interactive not focusable

## Current behavior
An element gets an interactive role through the `role` attribute, for example `<div role="button" onclick="save()">Save</div>`, but it cannot receive keyboard focus. A checker sees a role and is satisfied. A screen reader announces "Save, button", and a keyboard user can never reach or press it. Hexorcist does not flag this.

Basis: WCAG 2.1.1 Keyboard and 4.1.2 Name, Role, Value.

## Expected behavior
1. WHEN an element's `role` attribute (first token) is `button`, `link`, `checkbox`, `radio`, `switch`, `tab` or `menuitem`, AND the element is not natively focusable, AND it has no `tabindex` of `0` or more, THE SYSTEM SHALL report a finding with rule `interactive-not-focusable`, wcag `2.1.1`, verdict `possessed`.
2. THE finding SHALL show `checkerSees` (the role is present) and `readerSays` (approximate `<name>, <role>`).

## Unchanged behavior
1. Native `button`, `a[href]` and form controls are not flagged, whatever their role attribute.
2. Elements with `tabindex="0"` (or any value of 0 or more) are not flagged.
3. Items inside a container that manages focus with `aria-activedescendant` are not flagged.
4. In a roving tabindex group, items are not flagged when another item with the same role in the same container has `tabindex="0"`.
5. Elements with `disabled` or `aria-disabled="true"` are not flagged.
