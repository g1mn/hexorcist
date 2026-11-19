import { accessibleName, containsWords, isHidden, roleOf, selectorOf, visibleText, wordsOf } from '../a11y.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

// Roles whose name normally comes from their visible content.
const ROLES = new Set([
  'button', 'link', 'checkbox', 'radio', 'switch', 'tab',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'treeitem',
]);

/**
 * Does the element have an author-supplied name from aria-label or a
 * resolvable aria-labelledby?
 * @param {Element} el
 * @returns {boolean}
 */
function hasAuthorName(el) {
  if ((el.getAttribute('aria-label') ?? '').trim() !== '') return true;
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  return ids.some((id) => el.ownerDocument.getElementById(id) !== null);
}

export default {
  id: 'label-in-name',
  wcag: '2.5.3',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('[aria-label], [aria-labelledby]'))) {
      if (isHidden(el)) continue;
      if (!ROLES.has(roleOf(el))) continue;
      if (!hasAuthorName(el)) continue;
      const visible = visibleText(el);
      const visibleWords = wordsOf(visible);
      if (visibleWords.length === 0) continue;
      const name = accessibleName(el);
      if (containsWords(wordsOf(name), visibleWords)) continue;
      findings.push({
        rule: 'label-in-name',
        wcag: '2.5.3',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visible,
        checkerKey: 'checkerNamePresent',
        readerSays: approximateSpeech(name, roleOf(el)),
        messageKey: 'labelInName',
        params: { name, visible },
      });
    }
    return findings;
  },
};
