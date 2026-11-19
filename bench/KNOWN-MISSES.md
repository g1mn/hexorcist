# Known misses of the frozen engine

The twelve rules are frozen (`packages/engine/src/rules/FROZEN.txt`). Misses found by the benchmark are written down here and not fixed, because changing a frozen file invalidates the benchmark numbers. Source: `bench/results/engine-variants/items.jsonl` and `bench/results/engine-holdout/bench.json` (seed 1; the item files can be rebuilt with `node bench/gen`).

## Variants set: 4 possessed items not flagged (of 240)

| Item | What the generator did | Why the engine says nothing |
| --- | --- | --- |
| `CMP03.interactive-not-focusable.possessed` | Injected `<div class="btn" role="button">Save</div>` at the end of `body`. | Read from `interactive-not-focusable.js`: the rule skips an element when another element with the same role in the same container is in the tab order (`rovingPeerFocusable`). The injected button's container is `body`, and `body` already holds `<div tabindex="0" role="button">`. A real miss for a stray `role="button"` on a page that has any focusable button. |
| `CMP08.interactive-tabindex-removed.possessed` | `tabindex="-1"` on one `a[role="menuitem"]` of a menu. | Not analysed in detail. Menu items with `tabindex="-1"` are the roving tabindex pattern, so the miss is likely deliberate in the rule (a menu item is legitimately out of the tab order). The generator cannot tell this from a removed tabindex. |
| `CMP19.interactive-tabindex-removed.possessed` | `tabindex="-1"` on a link inside a list of theme switcher links. | Not analysed in detail. |
| `CMP19.hidden-visible-content.possessed` | `aria-hidden="true"` on `ul[role="listbox"]`. | Not analysed in detail. The list may be empty of visible text in the static file. |

The two `CMP08`/`CMP19` tabindex items and the listbox item may be generator labelling errors (the edit is not possessed in that context) and not engine misses. They are counted as FN as the labels say; the intervals in the table already include them.

## Holdout set: 40 of 40 possessed items not flagged

`application-role-wrap` and `focusable-generic-no-role` are not rules of the engine, so the engine finds nothing. This is the result the holdout set is for. No rule was added.

## Generator choices that affect the numbers

- Types where the control edit targets another kind of element than the possessed edit (`hidden-visible-content`, `interactive-tabindex-removed`, `role-strips-semantics` when no list exists) compare different elements; see the design.
- `broken-idref` uses `aria-describedby` only. An earlier draft also used `aria-labelledby` on the control; that replaced a visible name and the engine rightly flagged the control (`label-in-name`), so the control itself was wrong. This was fixed in the generator before the committed run.
- The first engine run on the full set, before the generator fixes, gave variants TP 226, FP 8, FN 14, TN 232. The 8 false positives were all `label-in-name` on `broken-idref` real pages. The holdout gave 0/40 in that run.
- A third generator change was made after that run: `interactive-not-focusable` candidates were narrowed to elements with no children. The published variants numbers (236/0/4/240) were measured after these generator changes.
- The generator's own rendering check (`isRendered` in `bench/gen/lib.js`) knows common hiding classes. An earlier draft did not, and put possessed edits inside hidden Bootstrap modals and dropdowns, which the engine correctly ignored.
