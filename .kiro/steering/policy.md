---
inclusion: always
---

# Policy

## Languages
- Human-facing text (CLI messages now, web page later) comes from locale files in 10 languages: `en` (default and fallback), `ko`, `ja`, `zh-Hans`, `zh-Hant`, `es`, `fr`, `de`, `pt`, `vi`.
- Every locale file has the same keys. Placeholders such as `{name}` are kept as is.
- JSON keys, rule ids and machine output stay English.

## Honesty about speech
- The spoken text Hexorcist shows is an approximation built from role and accessible name.
- Always label it as approximate: `"approximate": true` in JSON, the word "approximate" in text output.
- Never present it as a real NVDA or VoiceOver recording.

## Code and dependencies
- No copying of external code. Dependencies come only through npm and have OSI-approved licenses.

## Privacy
- No network in tests. No telemetry. No page content is sent anywhere.

## Commits
- Stage explicit paths only.
- Never commit `node_modules/`. Never ignore `.kiro/`.
