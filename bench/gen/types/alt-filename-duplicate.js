import { attrPlan, els, setAttr } from '../lib.js';

// Possessed: alt equal to the file name of src. Control: a descriptive alt.

const ALTS = [
  'A person adjusting a thermostat on a wall',
  'Chart showing monthly sign-ups growing steadily',
  'Close-up of a wooden desk with a laptop and a cup of tea',
];

/**
 * File name of a URL: last path segment without query or hash.
 * @param {string} src
 * @returns {string}
 */
function fileName(src) {
  const clean = src.split('#')[0].split('?')[0];
  const name = clean.slice(clean.lastIndexOf('/') + 1);
  return name === '' ? 'image.png' : name;
}

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'alt-filename-duplicate',
  candidates(src) {
    return els(src, 'img[src]').filter((el) => {
      const s = (el.getAttribute('src') ?? '').trim();
      return s !== '' && !s.startsWith('data:');
    });
  },
  edits(src, el, variant, rng) {
    const value = variant === 'possessed' ? fileName(/** @type {string} */ (el.getAttribute('src'))) : rng.pick(ALTS);
    return attrPlan(src, el, [setAttr(src, el, 'alt', value)]);
  },
  inject(variant) {
    return { html: variant === 'possessed' ? '<img src="media/photo-01.jpg" alt="photo-01.jpg">' : '<img src="media/photo-01.jpg" alt="A person adjusting a thermostat on a wall">' };
  },
};
