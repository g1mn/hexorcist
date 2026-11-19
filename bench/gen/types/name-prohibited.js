import { attrPlan, els, innerRange, isRendered, locOf, setAttr, textOf } from '../lib.js';

// Possessed: aria-label on a span, div or p with a generic or paragraph role.
// Control: role="img" when the element holds only a symbol, else the label as
// visually hidden text inside it.

const LABELS = ['Important note', 'Additional information', 'Decorative section'];
const HIDDEN_STYLE = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'name-prohibited',
  candidates(src) {
    return els(src, 'span, div, p').filter(
      (el) => !el.hasAttribute('role') && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !el.hasAttribute('tabindex') && isRendered(el),
    );
  },
  edits(src, el, variant, rng) {
    const label = rng.pick(LABELS);
    if (variant === 'possessed') return attrPlan(src, el, [setAttr(src, el, 'aria-label', label)]);
    const t = textOf(el);
    const symbolOnly = t.length >= 1 && t.length <= 2 && !/[\p{L}\p{N}]/u.test(t) && el.children.length === 0;
    if (symbolOnly) return attrPlan(src, el, [setAttr(src, el, 'role', 'img'), setAttr(src, el, 'aria-label', label)]);
    const inner = /** @type {{ start: number }} */ (innerRange(src, el));
    const span = `<span class="visually-hidden" style="${HIDDEN_STYLE}">${label}</span>`;
    return { edits: [{ start: inner.start, end: inner.start, text: span }], target: { at: /** @type {NonNullable<ReturnType<typeof locOf>>} */ (locOf(src, el)).startOffset } };
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<span class="info" aria-label="Additional information">ⓘ</span>' : '<span class="info" role="img" aria-label="Additional information">ⓘ</span>' };
  },
};
