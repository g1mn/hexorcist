import { attrPlan, els, hasLetters, insideAriaHidden, isRendered, setAttr, textOf } from '../lib.js';

// Possessed: aria-hidden="true" on a rendered container with visible text or
// links. Control: aria-hidden="true" on a symbol-only icon inside a named control.
// The two variants edit different kinds of element, by definition of the type.

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'hidden-visible-content',
  candidates(src, variant) {
    if (variant === 'possessed') {
      return els(src, 'div, section, p, nav, ul, aside, header, footer, article').filter(
        (el) => textOf(el).length >= 3 && (hasLetters(textOf(el)) || el.querySelector('a[href]')) && isRendered(el) && !insideAriaHidden(el),
      );
    }
    return els(src, 'button span, button i, button svg, a[href] span, a[href] i, a[href] svg').filter((icon) => {
      if (insideAriaHidden(icon) || !isRendered(icon)) return false;
      if (/[\p{L}\p{N}]/u.test(icon.textContent ?? '')) return false;
      const control = /** @type {Element} */ (icon.closest('button, a[href]'));
      const named = control.hasAttribute('aria-label') || hasLetters(textOf(control));
      return named && icon.querySelector('a, button') === null;
    });
  },
  edits(src, el) {
    return attrPlan(src, el, [setAttr(src, el, 'aria-hidden', 'true')]);
  },
  inject(variant) {
    return {
      html: variant === 'possessed' ? '<p aria-hidden="true">Opening hours: 9 to 5</p>' : '<button type="button">Close <span aria-hidden="true">×</span></button>',
    };
  },
};
