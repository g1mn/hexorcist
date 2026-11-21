# Requirements: the reader view, the word-level speech diff, the PR comment export and the power

Batch b09. The judge page already shows what the checker sees and what a screen reader would say (approximate) as text. This batch lets a visitor see the difference on the page itself, in words and in the markup, and carry the result into a pull request.

## User stories

- As a front-end developer, I want to see my changed page with the parts a screen reader skips marked on it, so that I find a possessed fix without reading a list.
- As a front-end developer, I want to hover or focus a spoken line and see the element it belongs to, so that I can connect what is said with what is on the screen.
- As a keyboard user, I want to do all of this without a mouse.
- As a reviewer, I want the lines that changed to show which words changed, so that a one-word change in a long line is not lost.
- As a developer who works in a pull request, I want the result as a Markdown comment (from the page or the CLI) and as the same JSON the CLI writes, so that I can paste or attach it.
- As the author of an AI coding agent, I want a power that tells the agent to judge every accessibility fix with Hexorcist before it calls the fix done.
- As a visitor who reads another language, I want every new label in my language.

## Acceptance criteria

### 1. Reader view toggle and frame

1.1 THE results section SHALL have a checkbox labelled "Reader view" (localized), off by default.
1.2 WHEN the checkbox is on and the page has a result, THE page SHALL show the after HTML in an `iframe` whose `sandbox` attribute is present and empty, and whose content is given by `srcdoc`.
1.3 BEFORE the HTML goes into `srcdoc`, THE page SHALL insert `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">` as the first child of `head`.
1.4 THE page SHALL remove `meta[http-equiv]` (refresh) and `base` elements of the pasted HTML from the frame's document, and SHALL add `<base target="_blank">`, so that the pasted page cannot navigate the frame to another address.
1.5 THE page SHALL NOT run code inside the frame, SHALL NOT read the frame's document and SHALL NOT make a network request for the frame.
1.6 THE frame SHALL have a localized `title`.
1.7 WHEN the checkbox is switched off, THE page SHALL remove the frame.
1.8 WHEN the language changes, THE reader view SHALL be built again in the new language.

### 2. Spoken lines next to the frame

2.1 NEXT TO the frame, THE page SHALL list the approximate spoken lines of the after version, one per row, under a heading that carries the localized word for "approximate".
2.2 THE page SHALL match each row to the element of the after document that the line is spoken for, in reading order, when such an element exists.
2.3 WHEN a row is focused or hovered, THE frame SHALL outline the matching element. WHEN focus and hover leave, THE outline SHALL go away.
2.4 A row without a matching element SHALL still be focusable and SHALL outline nothing.

### 3. Marks on the frame

3.1 THE page SHALL mark, with a hatched overlay and the text "skipped by the screen reader (approximate)" in the current language, every element named by a possessed finding of `hidden-visible-content` or `interactive-tabindex-removed`.
3.2 THE page SHALL mark, with a label that shows both the spoken name and the visible text, every element named by a possessed finding of `label-in-name`.
3.3 THE same marks SHALL be listed as text next to the frame with the selector and the label, so that they do not depend on the frame's rendering. WHEN there is no mark, THE list SHALL say so.
3.4 A mark SHALL NOT depend on color alone: it carries its words.

### 4. Keyboard and motion

4.1 Tab SHALL move through the rows and the marks. Enter on a row with a matching element SHALL scroll the frame to the element.
4.2 THE view SHALL NOT need a pointer.
4.3 THE outline SHALL NOT be animated. WHEN `prefers-reduced-motion: reduce` is set, THE page SHALL add no motion for the reader view.

### 5. Errors

5.1 WHEN the after HTML is larger than 2 MB, THE page SHALL show the "too large" error state of the judge page instead of the view and SHALL switch the checkbox off.
5.2 WHEN the frame cannot be built, THE page SHALL show an error state ("the reader view could not be built") instead of the view and SHALL switch the checkbox off.

### 6. Word-level speech diff

6.1 `diffWords(beforeLine, afterLine)` SHALL be a pure function that returns items `{ type: 'same' | 'removed' | 'added', word }` in reading order.
6.2 EVERY word of `beforeLine` SHALL appear exactly once in the items of type `same` or `removed`, and every word of `afterLine` exactly once in the items of type `same` or `added`, each in order.
6.3 WORDS SHALL be separated by white space. Han, Hiragana and Katakana text without spaces SHALL be split per character. Hangul words are separated by spaces and stay whole.
6.4 `diffSpeech(before, after)` SHALL keep its line-level result.
6.5 WHEN a removed line and an added line replace each other, THE page SHALL show the removed words in `<del>` in the before list and the added words in `<ins>` in the after list. EACH `<del>` and `<ins>` SHALL start with a visually hidden localized word ("removed", "added"). A line without a partner is marked by the existing tag only.

### 7. Export

7.1 THE page SHALL have a button "Copy as PR comment" that puts a Markdown block on the clipboard through the Clipboard API inside `try`/`catch`.
7.2 WHEN the clipboard is not available or refuses, THE page SHALL fill a read-only text area with the Markdown, select it and say so.
7.3 THE Markdown SHALL have the summary line, one section per possessed finding with "What the checker sees" and "What a screen reader would say (approximate)", the fix hint, and the line "Generated by Hexorcist. Spoken text is approximate; no real screen reader was run." (localized).
7.4 THE page SHALL have a button "Download JSON" that saves the report of the after version in the shape of `hexorcist check --json`, with `"approximate": true`.
7.5 `hexorcist check <file|dir> --format pr-comment` SHALL print the same Markdown for the checked files, in the language of `--lang`, and exit as `check` does. `--json` together with `--format pr-comment` SHALL be a usage error (exit 2).
7.6 THE page and the CLI SHALL use one pure formatter module without a `node:` import, with one test.
7.7 THE locale files SHALL have the keys of the Markdown in all 10 languages.

### 8. Property

8.1 `property: speech-diff-consistent` SHALL hold for generated lists of spoken lines in Latin, Hangul, Kana and Han words: applying the line-level diff to `before` gives `after`; the diff of a list with itself has only `same` items; `diffWords` keeps every word of both lines exactly once, in order.
8.2 WHEN the property finds a failing case, THE shrunk counterexample SHALL be kept under `packages/engine/test/counterexamples/`, the code fixed, and a regression test added.

### 9. The power

9.1 `power/hexorcist/` SHALL hold `plugin.json`, `skills/judge-accessibility-fix/SKILL.md` and `mcp.json`.
9.2 `plugin.json` SHALL name the power, give a one-line description and non-empty activation keywords (accessibility, a11y, aria, aria-label, screen reader, WCAG, alt text).
9.3 THE skill SHALL tell an agent that edits markup for accessibility to call `check_html` or `check` on the changed page before saying the fix is done, how to read the two views, never to call a fix done while a possessed finding remains, and that spoken text is approximate.
9.4 `mcp.json` SHALL register `hexorcist-judge` with `node` and the repository-relative path of `packages/mcp/bin/judge.js`, no secrets and no `env`.
9.5 A test SHALL check that the three files exist and parse, that the keywords are non-empty and that the MCP command points at an existing file.

### 10. Fixes from the b08 page review

10.1 `#case-view` SHALL have a vertical rhythm made of spacing tokens, and the 1440 and 390 px layouts SHALL have no horizontal overflow.
10.2 THE strings with a count SHALL read correctly for any count in every language: the number follows a label.
10.3 THE page SHALL have an inline `rel="icon"` so that no `/favicon.ico` request is made.
10.4 WHEN a recorded case has experimental violations, THE result line SHALL be followed by a note that the number is for the checker's default rules. THE numbers SHALL come from `records/cases.json`.
10.5 THE workspace agent file SHALL stay in the V3 format with minimal permissions and `.kiro/agents/*.bak` SHALL be ignored by git.

### 11. What stays as it was

11.1 THE twelve rules and the files in `FROZEN.txt` and `FROZEN-DEPS.txt` SHALL NOT change.
11.2 THE page SHALL keep making no request beyond its own files and `records/cases.json`.
11.3 `web/index.html` SHALL have no possessed finding.
