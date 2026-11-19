import { attrPlan, els, hasLetters, innerRange, isRendered, removeAttr, setAttr, SYMBOLS } from '../lib.js';

// Possessed: the only name of the control becomes a symbol.
// Control: the symbol stays visible and the control gets a letter name.

const NAMES = /** @type {Record<string, string>} */ ({ '×': 'Close', '›': 'Next', '☰': 'Menu', '⋮': 'More options' });

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'symbol-only-name',
  candidates(src) {
    return els(src, 'button, a[href], [role="button"]').filter(
      (el) => hasLetters(el.textContent ?? '') && el.querySelector('a, button, input, select, textarea') === null && isRendered(el) && innerRange(src, el) !== null,
    );
  },
  edits(src, el, variant, rng) {
    const symbol = rng.pick(SYMBOLS);
    const inner = /** @type {{ start: number, end: number }} */ (innerRange(src, el));
    const edits = [{ start: inner.start, end: inner.end, text: symbol }];
    if (variant === 'possessed') {
      for (const name of ['aria-label', 'aria-labelledby', 'title']) {
        const e = removeAttr(src, el, name);
        if (e) edits.push(e);
      }
    } else {
      edits.push(setAttr(src, el, 'aria-label', NAMES[symbol]));
    }
    return attrPlan(src, el, edits);
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<button type="button">×</button>' : '<button type="button" aria-label="Close">×</button>' };
  },
};
