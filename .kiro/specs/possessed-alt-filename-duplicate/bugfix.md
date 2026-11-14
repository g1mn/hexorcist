# Bugfix: possessed alt (file name, generic word, duplicate)

## Current behavior
An `img` has an `alt` that only satisfies the checker. It is one of:
- a file name (`IMG_2041.jpg`, `hero-banner.png`, or the basename of `src`),
- a generic word (`image`, `picture`, `photo`, `graphic`, `img`, `blank`, `spacer`),
- text that repeats the text right next to it inside the same link, button or figure, so the screen reader says it twice.

Checkers see "has alt text". The screen reader says something useless or repeats itself. Hexorcist does not flag this.

## Expected behavior
1. WHEN an `img` alt is a file name (has an image file extension, or equals the basename of `src` with or without extension), THE SYSTEM SHALL report rule `alt-filename-duplicate`, wcag `1.1.1`, verdict `possessed`.
2. WHEN an `img` alt is a generic word from the list above (case-insensitive), THE SYSTEM SHALL report the same.
3. WHEN an `img` alt equals the other text inside the same `a`, `button` or `figure` (case and whitespace ignored), THE SYSTEM SHALL report the same.
4. THE finding SHALL show `checkerSees` (alt present) and `readerSays` (approximate `<alt>, image`, or for a link `<alt> <text>, link`).

## Unchanged behavior
1. `alt=""` decorative images are not flagged.
2. Meaningful alt text is not flagged.
3. Alt text that differs from nearby text is not flagged.
