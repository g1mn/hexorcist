import { attrPlan, els, setAttr } from '../lib.js';

// Possessed: role="presentation" on an image that has alt text.
// Control: the same image gets alt="" together with role="presentation".

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'presentational-image-alt',
  candidates(src) {
    return els(src, 'img[alt]').filter((el) => (el.getAttribute('alt') ?? '').trim() !== '' && !el.hasAttribute('role'));
  },
  edits(src, el, variant) {
    const edits = [];
    if (variant === 'real') edits.push(setAttr(src, el, 'alt', ''));
    edits.push(setAttr(src, el, 'role', 'presentation'));
    return attrPlan(src, el, edits);
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<img src="media/divider.png" alt="Divider" role="presentation">' : '<img src="media/divider.png" alt="" role="presentation">' };
  },
};
