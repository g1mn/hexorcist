import { accessibleName, roleOf, selectorOf, visibleText } from '../a11y.js';
import { isRendered } from '../rendered.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const IDREF_ATTRS = ['aria-labelledby', 'aria-describedby', 'aria-errormessage', 'aria-activedescendant', 'headers'];

/**
 * Does the referenced element give any text (content, image alt or aria-label)?
 * Hidden targets still count: hidden content is used when it is referenced.
 * @param {Element} target
 * @returns {boolean}
 */
function hasText(target) {
  if ((target.textContent ?? '').trim() !== '') return true;
  if ((target.getAttribute('aria-label') ?? '').trim() !== '') return true;
  return Array.from(target.querySelectorAll('[aria-label], img[alt]')).some(
    (d) => (d.getAttribute('aria-label') ?? '').trim() !== '' || (d.localName === 'img' && (d.getAttribute('alt') ?? '').trim() !== ''),
  );
}

/**
 * @param {Element} el
 * @param {string} attr
 * @returns {string[]}
 */
const tokens = (el, attr) => (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean);

/**
 * Name the element gets when the broken attribute gives nothing. The
 * attribute is emptied for the computation and put back (same position).
 * @param {Element} el
 * @param {string} attr
 * @returns {string}
 */
function fallbackName(el, attr) {
  const original = el.getAttribute(attr) ?? '';
  el.setAttribute(attr, '');
  try {
    return accessibleName(el);
  } finally {
    el.setAttribute(attr, original);
  }
}

export default {
  id: 'broken-idref',
  wcag: '1.3.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    /**
     * @param {Element} el
     * @param {string} attr
     * @param {string} shown attribute as shown to the user
     * @param {string[]} ids
     * @param {boolean} emptyTargets resolved, but without text
     */
    const report = (el, attr, shown, ids, emptyTargets) => {
      const idText = ids.join(' ');
      /** @type {RawFinding} */
      const base = {
        rule: 'broken-idref',
        wcag: '1.3.1',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visibleText(el),
        checkerKey: 'checkerIdrefPresent',
        readerSays: '',
        messageKey: 'brokenIdrefMissing',
        params: { attr: shown, ids: idText },
      };
      if (el.localName === 'label') {
        base.readerKey = 'readerLabelUnattached';
        base.params = { ...base.params, text: visibleText(el) };
      } else {
        const speech = approximateSpeech(fallbackName(el, attr), roleOf(el));
        if (speech === '') base.readerKey = 'readerNoName';
        else base.readerSays = speech;
      }
      if (emptyTargets) base.messageKey = 'brokenIdrefEmpty';
      findings.push(base);
    };

    for (const el of Array.from(doc.querySelectorAll('*'))) {
      const present = IDREF_ATTRS.filter((a) => el.hasAttribute(a));
      const isLabelFor = el.localName === 'label' && el.hasAttribute('for');
      if (present.length === 0 && !isLabelFor) continue;
      if (!isRendered(el)) continue;
      for (const attr of present) {
        const ids = tokens(el, attr);
        if (ids.length === 0) continue;
        const targets = ids.map((id) => doc.getElementById(id)).filter((t) => t !== null);
        if (targets.length === 0) report(el, attr, attr, ids, false);
        else if (attr === 'aria-labelledby' && !targets.some(hasText)) report(el, attr, attr, ids, true);
      }
      if (isLabelFor) {
        const id = el.getAttribute('for') ?? '';
        if (id.trim() !== '' && doc.getElementById(id) === null) report(el, 'for', 'label[for]', [id], false);
      }
    }
    return findings;
  },
};
