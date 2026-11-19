import { attrPlan, els, isRendered, setAttr } from '../lib.js';

// Holdout type, chosen after the freeze. Possessed: a div or span without a role
// gets only tabindex="0". Control: tabindex="0" together with role="region" and
// aria-label="Details".

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'focusable-generic-no-role',
  candidates(src) {
    return els(src, 'div, span').filter(
      (el) =>
        !el.hasAttribute('role') &&
        !el.hasAttribute('tabindex') &&
        !el.hasAttribute('aria-label') &&
        !el.hasAttribute('aria-labelledby') &&
        (el.textContent ?? '').trim() !== '' &&
        isRendered(el),
    );
  },
  edits(src, el, variant) {
    const edits = [setAttr(src, el, 'tabindex', '0')];
    if (variant === 'real') edits.push(setAttr(src, el, 'role', 'region'), setAttr(src, el, 'aria-label', 'Details'));
    return attrPlan(src, el, edits);
  },
  inject(variant) {
    return {
      html: variant === 'possessed' ? '<div class="panel" tabindex="0"><p>Details</p></div>' : '<div class="panel" tabindex="0" role="region" aria-label="Details"><p>Details</p></div>',
    };
  },
};
