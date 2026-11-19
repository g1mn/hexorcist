import { attrPlan, els, hasLetters, isRendered, setAttr, textOf } from '../lib.js';

// Possessed: aria-label without the visible text. Control: aria-label that
// starts with the visible text and adds words.

const PHRASES = ['Open the details panel', 'Submit the form', 'Go to the next step', 'Activate this control', 'Show more options', 'Proceed'];

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'label-in-name',
  candidates(src) {
    return els(src, 'button, a[href], [role="button"], [role="link"]').filter((el) => {
      const t = textOf(el);
      return t.length > 0 && t.length <= 40 && hasLetters(t) && isRendered(el);
    });
  },
  edits(src, el, variant, rng) {
    const visible = textOf(el);
    if (variant === 'real') return attrPlan(src, el, [setAttr(src, el, 'aria-label', `${visible} for more details`)]);
    const usable = PHRASES.filter((p) => !p.toLowerCase().includes(visible.toLowerCase()));
    return attrPlan(src, el, [setAttr(src, el, 'aria-label', rng.pick(usable))]);
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<button type="button" aria-label="Go to the next step">Continue</button>' : '<button type="button" aria-label="Continue to checkout">Continue</button>' };
  },
};
