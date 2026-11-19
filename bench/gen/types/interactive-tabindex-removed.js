import { attrPlan, els, freshId, insideAriaHidden, isRendered, setAttr } from '../lib.js';

// Possessed: tabindex="-1" on a rendered, enabled link or button.
// Control: a heading used as a focus target (id and tabindex="-1").
// The two variants edit different kinds of element, by definition of the type.

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'interactive-tabindex-removed',
  candidates(src, variant) {
    if (variant === 'possessed') {
      return els(src, 'a[href], button').filter((el) => !el.hasAttribute('disabled') && isRendered(el) && !insideAriaHidden(el));
    }
    return els(src, 'h1, h2, h3, h4, h5, h6').filter((el) => isRendered(el) && !el.hasAttribute('tabindex'));
  },
  edits(src, el, variant, rng) {
    if (variant === 'possessed') return attrPlan(src, el, [setAttr(src, el, 'tabindex', '-1')]);
    const edits = [];
    if (!el.hasAttribute('id')) edits.push(setAttr(src, el, 'id', freshId(src, 'hx-focus', rng)));
    edits.push(setAttr(src, el, 'tabindex', '-1'));
    return attrPlan(src, el, edits);
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<a href="#top" tabindex="-1">Back to top</a>' : '<h2 id="hx-section" tabindex="-1">Section</h2>' };
  },
};
