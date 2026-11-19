import { els, isRendered, locOf } from '../lib.js';

// Holdout type, chosen after the freeze. Possessed: a block with a heading and
// links is wrapped in role="application". Control: the same block is wrapped in
// role="region" with a label.

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'application-role-wrap',
  candidates(src) {
    return els(src, 'div, section, article, aside, main').filter((el) => {
      if (el.hasAttribute('role') || !isRendered(el)) return false;
      if (el.closest('ul, ol, table, dl, select, [role="application"]')) return false;
      return el.querySelector('h1, h2, h3, h4, h5, h6') !== null && el.querySelector('a[href]') !== null;
    });
  },
  edits(src, el, variant) {
    const loc = /** @type {NonNullable<ReturnType<typeof locOf>>} */ (locOf(src, el));
    const role = variant === 'possessed' ? 'application' : 'region';
    const open = { start: loc.startOffset, end: loc.startOffset, text: `<div role="${role}" aria-label="Content">` };
    const close = { start: loc.endOffset, end: loc.endOffset, text: '</div>' };
    return { edits: [open, close], target: { at: loc.startOffset, edit: open, offset: 0 } };
  },
  inject(variant) {
    const role = variant === 'possessed' ? 'application' : 'region';
    return { html: `<div role="${role}" aria-label="Content"><h2>Section</h2><p>Some text.</p><a href="#next">Next</a></div>` };
  },
};
