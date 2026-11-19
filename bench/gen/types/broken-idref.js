import { attrPlan, els, freshId, isRendered, locOf, setAttr } from '../lib.js';

// Possessed: aria-describedby that points at an id that does not exist.
// Control: the same attribute plus the referenced element with text, inserted
// right after the control. aria-labelledby is not used: on a control with a
// visible name it would replace that name and make the control itself wrong.

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'broken-idref',
  candidates(src) {
    return els(src, 'input:not([type="hidden"]), select, textarea, button, a[href]').filter(
      (el) => !el.hasAttribute('aria-describedby') && !el.hasAttribute('aria-labelledby') && isRendered(el),
    );
  },
  edits(src, el, variant, rng) {
    const attr = 'aria-describedby';
    const loc = /** @type {NonNullable<ReturnType<typeof locOf>>} */ (locOf(src, el));
    if (variant === 'possessed') {
      return attrPlan(src, el, [setAttr(src, el, attr, `hx-missing-${rng.int(1000)}`)]);
    }
    const id = freshId(src, 'hx-ref', rng);
    const helper = { start: loc.endOffset, end: loc.endOffset, text: `<span id="${id}">Required field</span>` };
    return {
      edits: [setAttr(src, el, attr, id), helper],
      target: { at: loc.startOffset },
      extra: { at: loc.endOffset, edit: helper, offset: 0 },
    };
  },
  inject(variant) {
    if (variant === 'possessed') return { html: '<input type="text" aria-label="Search" aria-describedby="hx-missing-1">' };
    const input = '<input type="text" aria-label="Search" aria-describedby="hx-ref-1">';
    return { html: `${input}<span id="hx-ref-1">Type a keyword</span>`, extraOffset: input.length };
  },
};
