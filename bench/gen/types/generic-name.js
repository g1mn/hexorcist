import { attrPlan, els, hasLetters, isRendered, setAttr } from '../lib.js';
import genericNames from '../../../packages/engine/src/data/generic-names.json' with { type: 'json' };

// Possessed: generic aria-label (from the engine word list, as the task asks).
// Control: a specific aria-label.

const SPECIFIC = ['Close dialog', 'Open main menu', 'Search the site', 'Next slide', 'Previous slide', 'Delete this item'];

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'generic-name',
  candidates(src) {
    return els(src, 'button, a[href], [role="button"]').filter(
      (el) => !hasLetters(el.textContent ?? '') && el.querySelector('svg, img, i, span') !== null && isRendered(el),
    );
  },
  edits(src, el, variant, rng) {
    const value = variant === 'possessed' ? rng.pick(/** @type {string[]} */ (genericNames)) : rng.pick(SPECIFIC);
    return attrPlan(src, el, [setAttr(src, el, 'aria-label', value)]);
  },
  inject(variant) {
    const label = variant === 'possessed' ? 'button' : 'Close dialog';
    return { html: `<button type="button" aria-label="${label}"><svg aria-hidden="true" width="16" height="16"></svg></button>` };
  },
};
