import { isHidden, normalize, roleOf, selectorOf, visibleText } from '../a11y.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const FILE_EXT = /\.(jpe?g|png|gif|webp|svg|avif|bmp|ico|tiff?)$/;
const GENERIC = new Set(['image', 'picture', 'photo', 'graphic', 'img', 'blank', 'spacer']);

/**
 * Last path segment of a src, without query or hash. Empty for data: URIs.
 * @param {string} src
 * @returns {string}
 */
function srcBasename(src) {
  if (/^data:/i.test(src)) return '';
  const path = src.split(/[?#]/)[0];
  const last = path.split('/').pop() ?? '';
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

/**
 * @param {Element} img
 * @param {string} alt normalized alt
 * @returns {'filename' | 'generic' | 'duplicate' | null}
 */
function reasonFor(img, alt) {
  if (FILE_EXT.test(alt)) return 'filename';
  const base = normalize(srcBasename(img.getAttribute('src') ?? ''));
  if (base !== '') {
    const stem = base.replace(FILE_EXT, '');
    if (alt === base || (stem !== '' && alt === stem)) return 'filename';
  }
  if (GENERIC.has(alt)) return 'generic';
  const box = img.closest('a, button, figure');
  if (box) {
    const near = nearbyText(box);
    if (near !== '' && normalize(near) === alt) return 'duplicate';
  }
  return null;
}

/**
 * Text next to the image inside its link, button or figure.
 * @param {Element} box
 * @returns {string}
 */
function nearbyText(box) {
  if (box.tagName.toLowerCase() === 'figure') {
    const caption = box.querySelector('figcaption');
    return caption ? visibleText(caption) : '';
  }
  return visibleText(box);
}

const MESSAGE_KEY = {
  filename: 'altFilename',
  generic: 'altGeneric',
  duplicate: 'altDuplicate',
};

export default {
  id: 'alt-filename-duplicate',
  wcag: '1.1.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const img of Array.from(doc.querySelectorAll('img[alt]'))) {
      if (isHidden(img)) continue;
      const rawAlt = (img.getAttribute('alt') ?? '').trim();
      if (rawAlt === '') continue; // decorative
      const reason = reasonFor(img, normalize(rawAlt));
      if (!reason) continue;
      const box = img.closest('a, button, figure');
      const boxRole = box ? roleOf(box) : '';
      const near = box ? nearbyText(box) : '';
      const readerSays =
        reason === 'duplicate' && (boxRole === 'link' || boxRole === 'button')
          ? approximateSpeech(`${rawAlt} ${near}`, boxRole)
          : approximateSpeech(rawAlt, 'image');
      findings.push({
        rule: 'alt-filename-duplicate',
        wcag: '1.1.1',
        verdict: 'possessed',
        selector: selectorOf(img),
        visibleText: reason === 'duplicate' ? near : '',
        checkerKey: 'checkerAltPresent',
        readerSays,
        messageKey: MESSAGE_KEY[reason],
        params: { alt: rawAlt, name: rawAlt, visible: near },
      });
    }
    return findings;
  },
};
