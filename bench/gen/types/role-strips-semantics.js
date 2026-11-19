import { attrPlan, els, isRendered, setAttr } from '../lib.js';

// Possessed: role="presentation" on a heading, a list with items or nav.
// Control: role="list" on a list, or role="presentation" on a layout table
// without th or caption. A list is the shared target when the component has one.

/**
 * @param {import('../lib.js').Source} src
 * @returns {Element[]}
 */
function lists(src) {
  return els(src, 'ul, ol').filter((el) => !el.hasAttribute('role') && el.querySelector(':scope > li') !== null && isRendered(el));
}

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'role-strips-semantics',
  candidates(src, variant) {
    const l = lists(src);
    if (l.length > 0) return l;
    if (variant === 'possessed') {
      return els(src, 'h1, h2, h3, h4, h5, h6, nav').filter((el) => !el.hasAttribute('role') && isRendered(el));
    }
    return els(src, 'table').filter(
      (el) => !el.hasAttribute('role') && el.querySelector('th, caption') === null && isRendered(el),
    );
  },
  edits(src, el, variant) {
    const isList = el.localName === 'ul' || el.localName === 'ol';
    const role = variant === 'real' && isList ? 'list' : 'presentation';
    return attrPlan(src, el, [setAttr(src, el, 'role', role)]);
  },
  inject(variant) {
    return { html: `<ul role="${variant === 'possessed' ? 'presentation' : 'list'}"><li>One</li><li>Two</li></ul>` };
  },
};
