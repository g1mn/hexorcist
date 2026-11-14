# Design: alt-filename-duplicate

Rule file: `packages/engine/src/rules/alt-filename-duplicate.js`.

1. Select `img[alt]`. Skip images inside `aria-hidden="true"`. Skip when `alt.trim()` is empty (decorative).
2. Normalize alt: lowercase, collapse whitespace, trim.
3. Reason `filename`: alt matches `\.(jpe?g|png|gif|webp|svg|avif|bmp|ico|tiff?)$`, or equals the basename of `src` (with or without extension).
4. Reason `generic`: alt is in `image, picture, photo, graphic, img, blank, spacer`.
5. Reason `duplicate`: the closest `a, button, figure` ancestor has other text (its text content minus the img's own contribution, and for `figure` the `figcaption` text) equal to the alt after normalization.
6. `checkerSees`: `alt text is present: "<alt>"`. `readerSays`: for `duplicate` in a link, `<alt> <text>, link`; otherwise `<alt>, image`.
7. Message key depends on reason: `altFilename`, `altGeneric`, `altDuplicate`.

Fixtures: `possessed.html` (filename, src basename, generic word, duplicate in link) and `real.html` (meaningful alt, `alt=""`, alt differing from nearby text).
