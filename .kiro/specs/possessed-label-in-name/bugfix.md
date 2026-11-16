# Bugfix: possessed label in name

## Current behavior
An element has an author-supplied name (`aria-label` or `aria-labelledby`) that does not contain its visible text (WCAG 2.5.3 Label in Name). Automated checkers see "has an accessible name" and pass. A screen reader announces a different name than the text on screen, and voice control users cannot say what they see. Hexorcist does not flag this.

Example: `<button aria-label="Send">Submit</button>` is announced "Send, button".

## Expected behavior
1. WHEN an element with visible text has an `aria-label` or `aria-labelledby` name that does not contain the visible text, THE SYSTEM SHALL report a finding with rule `label-in-name`, wcag `2.5.3`, verdict `possessed`.
2. THE finding SHALL show `checkerSees` (a name is present) and `readerSays` (approximate `<name>, <role>`).
3. Comparison SHALL ignore case, whitespace and punctuation, and SHALL compare whole words: the name contains the visible text when the visible words appear in the name as a contiguous run of whole words (defined in design.md, "Contains").

## Unchanged behavior
1. Names that contain the visible text (visible "Submit", name "Submit order") are not flagged.
2. Icon-only controls without visible text are not flagged.
3. Elements without an author-supplied name (`aria-label` or `aria-labelledby`) are not flagged.
4. Content inside `aria-hidden="true"` is not flagged.
