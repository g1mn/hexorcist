---
inclusion: always
---

# Tech

## Runtime and language
- Node.js 20 or newer.
- Plain ESM JavaScript (`"type": "module"`). No build step. No TypeScript sources.
- Types through JSDoc, checked with `tsc --noEmit` (`allowJs`, `checkJs`). Command: `npm run typecheck`.

## Layout
- npm workspaces. The root `package.json` lists `["packages/engine"]` only.
- `tools/sr-smoke/` is outside the workspaces, so a local `npm install` does not pull screen reader or browser packages.

## DOM
- `jsdom` with scripts disabled and no subresource loading (the default `resources` setting).
- `dom-accessibility-api` (`computeAccessibleName`, `getRole`) is the fast path.
- A real browser path may come later. It is not part of the current work.

## Tests
- `vitest`. Command: `npm test`.
- Tests never touch the network. A vitest setup file replaces `globalThis.fetch` with a function that throws.

## Rules
- One rule per file under `packages/engine/src/rules/`.
- Each rule has fixtures `fixtures/<rule-id>/possessed.html` and `fixtures/<rule-id>/real.html`.
- Each rule has a spec under `.kiro/specs/`.
