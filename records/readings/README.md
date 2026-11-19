# Readings

This folder holds **real screen reader output only**: phrases spoken by a real screen reader (for example NVDA) while it read a recorded case. Approximate text built by Hexorcist or taken from a browser accessibility tree never goes here. No reading is ever invented or edited by hand.

Readings are produced by the manually started workflow `.github/workflows/sr-record.yml` and converted from its artifact with:

```
node tools/sr-record/to-readings.js <artifact folder or files...>
```

## File name

`<case>.<screen reader>.<base|head>.json`, for example `hx-001.nvda.head.json`.

## Format

```json
{
  "case": "hx-001",
  "screenReader": "nvda",
  "screenReaderVersion": "2024.4",
  "browser": "chromium 131.0.6778.33",
  "version": "head",
  "date": "2026-11-20T10:00:00.000Z",
  "steps": 400,
  "phrases": ["Navigation landmark", "list with 6 items", "link, Home"],
  "source": "https://github.com/<owner>/<repo>/actions/runs/<run id>"
}
```

- `case`: id from `records/cases.json`.
- `screenReader`, `screenReaderVersion`: the screen reader and its version.
- `browser`: browser name and version.
- `version`: `base` (before the pull request) or `head` (after it).
- `date`: ISO 8601 time of the recording.
- `steps`: number of "next" commands sent from the top of the page.
- `phrases`: the spoken phrases in order, as logged by the screen reader.
- `source`: link to the workflow run that recorded it.
