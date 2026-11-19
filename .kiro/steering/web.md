---
inclusion: fileMatch
fileMatchPattern: ["web/**"]
---

# Judge page

Rules for everything under `web/`. Spec: `.kiro/specs/judge-page/`.

- **Ten languages**: `en` (default and fallback), `ko`, `ja`, `zh-Hans`, `zh-Hant`, `es`, `fr`, `de`, `pt`, `vi`. All visible text comes from `web/i18n/<lang>.json`. The ten files have identical keys and no empty values. Placeholders such as `{name}` are kept. Rule ids, selectors and code stay English. `node packages/engine/bin/hexorcist.js docs --check` lists gaps.
- **Approximate labels**: every place that shows spoken text carries the localized word for "approximate". Never present it as a real NVDA or VoiceOver recording.
- **No network** beyond the page's own files and `records/cases.json`. No telemetry, no pasted HTML sent anywhere, no pull request address requested. Tests inject a loader in place of `fetch`.
- **Numbers from data**: recorded numbers come from `records/cases.json`; never type them into html or i18n files.
- **Layout**: full width of the window, no `max-width` in `ch` or `px`. `overflow-wrap: break-word` on `body`, `word-break: keep-all` for `:lang(ko)`, `:lang(ja)`, `:lang(zh-Hans)` and `:lang(zh-Hant)`, numbers and dates in `white-space: nowrap` spans, no horizontal scroll at 390 px wide.
- **Tokens**: sizes and gaps use the tokens of `web/style.css` (`--step--1` to `--step-4`, `--space-1` to `--space-7`, `--radius`). Colors are custom properties redefined for `[data-theme="light"]`. Ember accent for the possessed mark and the primary button only. One short animation, none under `prefers-reduced-motion: reduce`, nothing that loops.
- **Own accessibility checklist**: one `h1`; `header`, `main`, `footer`; skip link; a label for every control; one polite live region; focus moved to the results heading after Judge; visible focus styles; contrast at least 4.5:1 for text in both themes (3:1 for the large numbers); meaning never by color alone (marks come with the words "possessed" and "clean"; added and removed lines carry words).
- **Dogfooding**: `node packages/engine/bin/hexorcist.js check web/index.html --json` must report zero possessed findings. Fix the page, never the rules (they are frozen).
- The browser entry is `packages/engine/src/browser.js` (`DOMParser`, never jsdom). `node web/serve.js` serves the repository root on `127.0.0.1` for local use.
