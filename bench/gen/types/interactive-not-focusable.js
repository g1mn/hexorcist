import { attrPlan, els, hasLetters, insideAriaHidden, isRendered, setAttr, textOf } from '../lib.js';

// Possessed: role="button" without tabindex. Control: the same with tabindex="0".

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'interactive-not-focusable',
  candidates(src) {
    return els(src, 'div, span').filter((el) => {
      const t = textOf(el);
      return (
        !el.hasAttribute('role') &&
        !el.hasAttribute('tabindex') &&
        t.length > 0 &&
        t.length <= 30 &&
        el.children.length === 0 &&
        hasLetters(t) &&
        el.querySelector('a, button, input, select, textarea, [tabindex]') === null &&
        isRendered(el) &&
        !insideAriaHidden(el)
      );
    });
  },
  edits(src, el, variant) {
    const edits = [setAttr(src, el, 'role', 'button')];
    if (variant === 'real') edits.push(setAttr(src, el, 'tabindex', '0'));
    return attrPlan(src, el, edits);
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<div class="btn" role="button">Save</div>' : '<div class="btn" role="button" tabindex="0">Save</div>' };
  },
};
