# Requirements: the judge page (`web/`) and the docs sync hook

Batch b08. The public page shows a real pull request that checkers passed, what the checker saw and what a screen reader would say (approximate), and lets a visitor paste HTML before and after a change to get the same two views.

## User stories

- As a visitor, I want to see one real pull request on the first screen, with the checker result and the approximate reading side by side, so that I understand the problem in a few seconds.
- As a front-end developer, I want to paste the HTML before and after a change, so that I see whether the change is a possessed fix and which spoken lines it removed or added.
- As a visitor who reads Korean, Japanese, Chinese, Spanish, French, German, Portuguese or Vietnamese, I want the page in my language.
- As a screen reader user, I want the page itself to be accessible, so that the tool is not another possessed fix.
- As a maintainer, I want the rule documentation and the locale gaps to be kept in sync by a hook, so that the README table never drifts from the rules.

## Acceptance criteria

### 1. First screen

1.1 WHEN the page loads, THE page SHALL load `records/cases.json` and show the first case (`hx-001`) as a card with the pull request link, the file and its line range, the pattern in one sentence, the date of the measurement and the checker numbers exactly as recorded.
1.2 THE first screen SHALL show, top to bottom: one result line built from the case data, two big numbers side by side (new checker violations; items a screen reader reads before and after, approximate), then the two views.
1.3 THE numbers and the result line SHALL be computed from `records/cases.json`. THE html and the i18n files SHALL NOT contain a recorded number.
1.4 THE checker view SHALL show "changed elements: V violations, R needs review" and the page totals (rules, nodes, ids) as recorded. WHEN the case recorded experimental violations, THE view SHALL show them.
1.5 THE reader view SHALL show the approximate reading count before and after, and the number of changed names when recorded.
1.6 WHEN `real_reading` of the case is null, THE card SHALL show a visible note that no real screen reader recording exists yet.
1.7 THE headings "What the checker sees" and "What a screen reader would say (approximate)" SHALL be visible next to each other and the two columns SHALL have the same width and line up row by row.

### 2. Cases

2.1 A selector labelled "Recorded case" SHALL list every case of `records/cases.json` and switching it SHALL replace the card, the result line, the numbers and the two views.
2.2 WHEN the case has `expected_rules`, THE reader view SHALL carry the mark and the word "possessed", and THE checker view SHALL carry the word "clean" when the recorded violations and needs-review numbers are both zero. Meaning SHALL NOT depend on color alone.

### 3. Pull request address

3.1 WHEN the visitor enters an address that matches the `pr` of a recorded case (ignoring a trailing slash, query and fragment), THE page SHALL open that case.
3.2 WHEN the address matches no case, THE page SHALL show a message that live pull request loading is not in this version and ask for pasted HTML. THE page SHALL NOT request the address.
3.3 WHEN the address is empty, THE page SHALL ask for an address.

### 4. Paste mode

4.1 THE page SHALL have two labelled text areas, "HTML before the change" and "HTML after the change", and a Judge button.
4.2 WHEN both are empty, THE page SHALL show the empty state: what to paste, and a button that fills both text areas with the hx-001-like fragment.
4.3 WHEN one text area is blank, THE page SHALL show the error "nothing to compare" and a way to try again.
4.4 WHEN an input is larger than 2 MB, THE page SHALL show the "too large" error, SHALL NOT parse it and SHALL offer a way to try again.
4.5 WHEN Judge succeeds, THE page SHALL move focus to the results heading and announce the summary in the one polite live region.

### 5. Results

5.1 THE results SHALL list the possessed findings of the after version. Each finding SHALL show the rule id, the WCAG number, the selector, the localized message, both views (checker, approximate reader), the mark and the word "possessed", and the fix hint.
5.2 WHEN the after version has no possessed finding, THE page SHALL show "no possessed fix found in the after version; this is not a full accessibility audit" with the word "clean".
5.3 THE page SHALL show the approximate speech of both versions. Lines only in the before version SHALL be marked by the word "removed", lines only in the after version by the word "added". The marks SHALL be text, not color alone.
5.4 THE page SHALL show a summary line with the number of findings, the possessed findings and the added and removed lines.
5.5 EVERY place that shows spoken text SHALL carry the localized word for "approximate".

### 6. Language

6.1 THE page SHALL offer the ten languages `en ko ja zh-Hans zh-Hant es fr de pt vi` in a labelled select, each option written in its own language.
6.2 THE initial language SHALL be `?lang=<code>` when present (an unknown code gives `en`), otherwise the browser language when it is one of the ten, otherwise `en`.
6.3 WHEN the language changes, THE page SHALL update `html[lang]`, `document.title`, every visible text and the address (`?lang=`).
6.4 THE ten files `web/i18n/<lang>.json` SHALL have the key set of `en.json` and no empty or whitespace-only value. Placeholders such as `{name}` SHALL be kept. Rule ids, selectors and code SHALL stay as they are.

### 7. Theme

7.1 THE page SHALL be dark by default and have a toggle button with `aria-pressed` that switches `html[data-theme]` between `dark` and `light`.
7.2 THE choice MAY be kept in `localStorage` inside `try`/`catch`. THE page SHALL work without storage.

### 8. Layout

8.1 THE layout SHALL use the full width of the window: no `max-width` in `ch` or `px`.
8.2 `body` SHALL have `overflow-wrap: break-word`. `:lang(ko)`, `:lang(ja)`, `:lang(zh-Hans)` and `:lang(zh-Hant)` text SHALL use `word-break: keep-all`. Numbers and dates SHALL be in `white-space: nowrap` spans.
8.3 THE page SHALL not scroll horizontally at 390 px wide.
8.4 `web/style.css` SHALL define the tokens `--step--1` to `--step-4`, `--space-1` to `--space-7`, `--radius`, a monospace stack and a system UI stack with CJK fallbacks, and every size and gap SHALL use them.
8.5 THE contrast of each text and background token pair SHALL be at least 4.5:1 in both themes (3:1 for the large numbers).
8.6 WHEN results appear, THE page SHALL fade or slide them in for 200 ms or less. UNDER `prefers-reduced-motion: reduce` there SHALL be no animation. No animation SHALL loop.

### 9. The page's own accessibility

9.1 THE page SHALL have one `h1`, the landmarks `header`, `main` and `footer`, a skip link, and a label for every control.
9.2 THE page SHALL have exactly one polite live region.
9.3 Focus styles SHALL be visible.
9.4 `hexorcist check web/index.html --json` SHALL report zero possessed findings.

### 10. What the page never does

10.1 THE page SHALL make no network request except loading its own files and `records/cases.json`.
10.2 THE page SHALL send no page content, pasted HTML or telemetry anywhere.
10.3 THE page SHALL import no jsdom and SHALL NOT run scripts of pasted HTML (`DOMParser` does not run them).

### 11. States

11.1 WHILE `records/cases.json` loads, THE page SHALL show a loading state.
11.2 WHEN `records/cases.json` fails to load, THE page SHALL show an error and a button that tries again.
11.3 Each state SHALL have its own i18n keys.

### 12. Static server

12.1 `web/serve.js` SHALL bind `127.0.0.1` only and answer `GET` only.
12.2 IT SHALL serve the repository root, so `/web/`, `/packages/` and `/node_modules/` resolve, and set `Content-Type` by extension.
12.3 IT SHALL refuse a path that leaves the root, a path with a `..` segment, a path with a dot-file segment, and a `Host` header that is not local.

### 13. Browser engine entry

13.1 `packages/engine/src/browser.js` SHALL parse with `DOMParser`, call `checkDocument` and `speakLines`, and SHALL NOT import jsdom.
13.2 `diffSpeech(before, after)` SHALL return a line-level difference of two approximate speech lists as `{ type: 'same' | 'added' | 'removed', line }` items, in order.

### 14. Hook 7: docs sync

14.1 `hexorcist docs --write` SHALL render `docs/rules.md` and the rules table of `README.md` between `<!-- hexorcist:rules:start -->` and `<!-- hexorcist:rules:end -->` (creating the section when missing), one row per frozen rule: id, basis, what the checker sees, what a screen reader would say (approximate), link to the bugfix spec block.
14.2 `docs --check` SHALL exit 1 when a file would change or an i18n gap exists in `packages/engine/locales/` or `web/i18n/` (missing or empty key), else 0. `--write` SHALL write and exit 0. Output SHALL be deterministic.
14.3 `.kiro/hooks/docs-sync.json` SHALL run `node packages/engine/bin/hexorcist.js docs --write` on `PostFileSave` of rule files, locale files, `web/i18n` files and `bugfix.md` files, timeout 60.
