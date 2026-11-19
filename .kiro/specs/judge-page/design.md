# Design: the judge page

## Page structure

```
web/
  index.html      static markup, English text inside data-i18n elements (no-script fallback)
  app.js          plain ESM, no framework: createApp(env).init()
  contrast.js     pure WCAG contrast functions (used by tests)
  style.css       tokens on :root, [data-theme="light"] overrides
  i18n/<lang>.json
  serve.js        static server for local use and tests
  test/
packages/engine/src/browser.js   DOMParser entry
packages/engine/src/diff.js      diffSpeech
```

Landmarks: `header` (h1, language select, theme toggle), `main` (case section, paste section, results section, one polite live region), `footer` (approximate note, privacy note). A skip link comes first.

First screen, top to bottom: section heading and a compact tool row (case select, pull request address), the result line, the two big numbers (`--step-4`), a meta strip (PR link, file and lines, date, pattern), then the two views. The views are a grid: two columns of equal width, each column a subgrid over the same rows, so cells line up row by row. Below 48em the columns stack.

A possessed result carries an inline SVG mark (`aria-hidden`) and the word "possessed". A clean result carries the word "clean". Ember is used for the possessed mark and the primary button only.

## Data flow

```
records/cases.json --load()--> app state (cases, selected case)
   case --> result line, numbers, checker rows, reader rows (all from recorded fields)
pasted before/after --> browser.js judgePair()
   DOMParser (browser) --> Document --> checkDocument (rules) --> findings
                                    --> speakLines            --> approximate lines
   lines before, lines after --> diffSpeech --> same / added / removed
   findings of the after version + fix hint (locale key fix<Pascal>) --> results
```

`createApp({ document, window, load, storage })` takes everything from outside. In the browser `load` is `fetch` of a file next to the page; the tests inject a loader that reads files. The engine runs on the `DOMParser` of the window.

## i18n

`web/i18n/<lang>.json` hold all visible text of the page. Language is chosen by `?lang=`, then `navigator.language`, then `en`; `en` is loaded always and fills missing keys. `data-i18n="key"` marks static text, dynamic text uses `t('key', params)`. The engine's own messages (finding message, checker view, reader view, fix hint) are produced by the engine in the same language (`packages/engine/locales`). Recorded text (the pattern sentence of a case) is data, shown as recorded, with `lang="en"`. Rule ids, selectors and code stay English and sit in `<code>`.

The static HTML repeats the English text so the page reads without script. A test keeps both in sync.

## Theming

Colors are custom properties on `:root` (dark violet base, ember accent), redefined under `[data-theme="light"]`. The toggle sets `html[data-theme]`, `aria-pressed` and, inside `try`/`catch`, `localStorage`. A test computes the contrast of each token pair in both themes.

## The page's own accessibility

One `h1`; landmarks; skip link; labels for every control (`label[for]`); one `role="status"` live region (`aria-live="polite"`) that receives the summary after Judge and the case change; focus moves to the results heading (`tabindex="-1"`) after Judge; visible `:focus-visible` outline; marks are `aria-hidden` and always paired with a word; `prefers-reduced-motion` removes the one 160 ms fade. `hexorcist check web/index.html` must report nothing possessed; if it does, the page is fixed, not the rules.

## What the page never does

No request except its own files and `records/cases.json`. No pull request address is requested. No telemetry, no cookie, no storage except the theme and only when it works. Pasted HTML is parsed with `DOMParser`, which runs no script and loads no resource, and is never sent anywhere. Inputs over 2 MB are refused before parsing.

## Static server

`node web/serve.js [port]` binds `127.0.0.1`, answers `GET`, serves the repository root, refuses `..` segments, dot-file segments, paths whose real path leaves the root, and foreign `Host` headers.

## Docs sync (hook 7)

`hexorcist docs` reads rule ids from the rules folder and the `wcag` field from each rule file as text (no import, like `wire` and `freeze`), the `explainChecker<Pascal>` and `explainReader<Pascal>` texts from the `en` locale of the root, and the spec link from `.kiro/specs/`. It renders `docs/rules.md` and the README table. Gaps are keys of `en.json` that are missing or empty in another locale file of `packages/engine/locales/` or `web/i18n/`.

## Sequence: paste before and after

```mermaid
sequenceDiagram
  actor V as Visitor
  participant P as Page (app.js)
  participant E as browser.js
  participant R as Rules and speech
  V->>P: pastes HTML before and after, presses Judge
  P->>P: check size (2 MB) and blank input
  P->>E: judgePair(before, after, lang)
  E->>R: DOMParser(before) then checkDocument and speakLines
  E->>R: DOMParser(after) then checkDocument and speakLines
  R-->>E: findings and approximate lines for both
  E->>E: diffSpeech(linesBefore, linesAfter)
  E-->>P: findings of after, fix hints, diff, summary
  P->>V: results heading focused, summary in the live region
  P->>V: findings with both views, speech lists with added and removed marked by words
```
