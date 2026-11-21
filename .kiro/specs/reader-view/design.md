# Design: the reader view, the word-level speech diff, the PR comment export and the power

Requirements: `requirements.md`. Batch b09.

## Files

| File | Role |
| --- | --- |
| `web/reader-view.js` | Builds the reader model: rows, marks and the `srcdoc` string. Parses with `DOMParser`; no jsdom. |
| `web/app.js` | Toggle, frame, rows, marks, word-level lines, copy and download buttons. |
| `packages/engine/src/diff.js` | `diffSpeech` (unchanged result), `diffWords`, `splitWords`, `needsSpace`. |
| `packages/engine/src/report.js` | `VERSION`, `fixKey`, `buildReport`, `formatPrComment`. Pure; shared by the CLI and the page. |
| `packages/engine/src/cli.js` | `check --format pr-comment`. |
| `packages/engine/locales/*.json`, `web/i18n/*.json` | New keys in all ten languages. |
| `power/hexorcist/` | `plugin.json`, `skills/judge-accessibility-fix/SKILL.md`, `mcp.json`. |

None of the frozen files changes (`FROZEN.txt`, `FROZEN-DEPS.txt`); `freeze --check` stays at exit 0. `diff.js`, `report.js`, `cli.js` and `browser.js` are not on the list.

## The reader view

The model is built from the after HTML in this order:

1. Parse with `DOMParser` (no script runs, nothing loads).
2. Remove `base` and `meta[http-equiv]` (a pasted refresh could send the frame to another address).
3. Number every element (`data-hx-id`). Take `speakLines(document)` and match each line to an element: walk the elements of `body` in document order, take the first element whose own first spoken line (`speakLines(element)[0]`, outside `aria-hidden`) equals the line, then prefer the deepest descendant with the same first line. The next line searches after that element. A line without a match has `id: null`. Above 4000 elements no row is matched.
4. For each possessed finding of `hidden-visible-content` or `interactive-tabindex-removed`, find the element by the finding's selector and set `data-hx-skip` to the localized text "skipped by the screen reader (approximate)". For each possessed `label-in-name` finding set `data-hx-name` to "says "<spoken>", shows "<visible>" (approximate)". Marks are also returned as a list.
5. Add to `head`, in this order: the CSP `meta`, `<base target="_blank">`, a `style` element.
6. `render(activeId, scroll)` sets `data-hx-active` on one element and returns `<!doctype html>` plus the serialized document.

The `style` element is static. Attribute selectors draw the hatched overlay (`repeating-linear-gradient` with a dashed outline) and show the labels with `content: attr(...)` on `::before` and `::after`; `[data-hx-active]` draws the outline. There is no animation and no transition, so reduced motion needs no special case.

"The page computes positions itself from the parsed document" means: element identity and the marks come from the parsed document and the engine's selectors, not from layout. The page cannot measure pixels in the frame because an empty `sandbox` gives the frame an opaque origin, and it never injects script to ask. An outline is therefore part of the markup the page writes.

### Frame

`<iframe sandbox="" srcdoc="…" title="…" referrerpolicy="no-referrer">`. The empty `sandbox` blocks scripts, forms, popups, top navigation, plugins and the same origin. The CSP `default-src 'none'; style-src 'unsafe-inline'` blocks images, fonts, frames, connections and stylesheets by address, so the pasted page loads nothing. `<base target="_blank">` makes a clicked link target a popup, which the sandbox blocks. The removal of `meta[http-equiv]` closes the refresh route.

### Rows and keyboard

Rows are `li[tabindex=0]` in a list next to the frame; the marks are a second list of the same kind. Focus and `mouseenter` call `setActive(id)`, which writes a new `srcdoc` with that element outlined. `blur` and `mouseleave` clear it (mouseleave falls back to the focused row). Enter on a row with an element calls `setActive(id, true)`: the new `srcdoc` has a `<meta http-equiv="refresh" content="0; url=#<id>">` that points to a fragment of the frame's own document, so the browser scrolls the frame; no script runs. Because `srcdoc` is written again, the frame returns to the top on every outline change; only Enter moves it to the element. This is a limit of "no code in the frame".

Not verified in a real browser in this run: the scroll through the refresh to a fragment of a `srcdoc` document, and the rendering of the overlay. Tests cover the markup (jsdom).

### Errors

A pasted document above 2 MB or an exception while building the model switches the checkbox off, hides the view and shows the paste error state of b08 (`#paste-error`, with a retry button) with the text `errTooLarge` or `errReaderView`.

## The word-level diff

`splitWords(line)` splits on white space; inside a chunk every Han, Hiragana or Katakana character becomes a word, other runs stay together (Hangul words are separated by spaces and stay whole). `diffWords(a, b)` runs the same longest-common-subsequence routine as `diffSpeech` on the two word lists, so `same` + `removed` is exactly `a`'s words and `same` + `added` is exactly `b`'s words, in order. `needsSpace(left, right)` is false next to a CJK character.

On the page, in a run of changed lines, the k-th removed line is paired with the k-th added line. The before list shows the pair's `same` and `removed` words (removed ones in `<del>`), the after list the `same` and `added` words (added ones in `<ins>`). A group of neighbouring changed words shares one element. Each starts with `<span class="visually-hidden">removed: </span>` or `added: ` (localized), so meaning is not by strike-through or underline alone. Lines without a partner keep the existing tag.

## The export

`buildReport(files)` is the report of `check --json`. The page builds it for one file named `after.html` from the after findings (without the page-only `fix` field). `formatPrComment(report, t)` returns:

```
### Hexorcist report

<summary line>

#### `rule` (WCAG n): `file` `selector`

<message>

- Visible text: `…`
- **What the checker sees:** …
- **What a screen reader would say (approximate):** …
- **Fix:** …

_Generated by Hexorcist. Spoken text is approximate; no real screen reader was run._
```

Without a possessed finding the sections are replaced by the "nothing possessed" line. The CLI prints it for `--format pr-comment`; the page uses the same function with the translator of the current language. Copy: `navigator.clipboard.writeText` inside `try`/`catch`; on any failure a read-only `textarea` is filled, shown and selected. Download: a `Blob` URL (or a `data:` URL when `createObjectURL` is missing) on an `a[download]`.

## The power

`power/hexorcist/` is a plugin in the Agent Plugins format: `plugin.json` (name, description, keywords), one skill and an `mcp.json` that starts `node packages/mcp/bin/judge.js`. It is meant for coding agents that fix accessibility issues in other repositories where Hexorcist is checked out or installed. It is not under `.kiro/`.

## What the page still never does

- It does not run code inside the frame, read the frame, or send a request for it.
- It does not send pasted HTML, a report or a comment anywhere. Copy and download stay on the machine.
- It does not present spoken text as a real NVDA or VoiceOver recording; every spoken list, mark and Markdown block carries the word "approximate".
- It does not claim WCAG conformance.
- It does not load a live pull request.

## Sequence

```mermaid
sequenceDiagram
  actor V as Visitor
  participant P as Page (app.js)
  participant M as reader-view.js
  participant F as Frame (sandbox="")
  participant C as Clipboard

  V->>P: Judge (before, after)
  P->>P: judgePair: findings, approximate lines, diff
  V->>P: turns on "Reader view"
  P->>M: buildReaderModel(after HTML, findings)
  M->>M: DOMParser, no scripts run
  M->>M: match lines to elements, mark skipped and renamed
  M->>M: insert CSP meta as first child of head
  M-->>P: rows, marks, srcdoc
  P->>F: srcdoc (no scripts, no network)
  V->>P: Tab to a row (focus or hover)
  P->>M: render(id)
  M-->>P: srcdoc with the element outlined
  P->>F: srcdoc
  V->>P: Enter
  P->>F: srcdoc with refresh to the fragment (frame scrolls)
  V->>P: Copy as PR comment
  P->>P: formatPrComment(report, t)
  P->>C: writeText (try); on failure fill a read-only text area
  C-->>V: Markdown for the PR comment
```
