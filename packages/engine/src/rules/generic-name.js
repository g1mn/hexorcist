import { readFileSync } from 'node:fs';
import { accessibleName, isHidden, roleOf, selectorOf, visibleText } from '../a11y.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const ROLES = new Set(['button', 'link', 'menuitem', 'tab', 'switch', 'checkbox', 'radio']);

/** @type {Set<string>} */
const GENERIC = new Set(
  JSON.parse(readFileSync(new URL('../data/generic-names.json', import.meta.url), 'utf8')),
);

/**
 * Lowercase, collapse whitespace, trim, drop trailing punctuation.
 * @param {string} s
 * @returns {string}
 */
export function normalizeGeneric(s) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[\p{P}\s]+$/u, '');
}

/**
 * Does the accessible name come from an author-supplied attribute rather
 * than from visible content?
 * @param {Element} el
 * @returns {boolean}
 */
function nameIsAuthorSupplied(el) {
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (ids.some((id) => el.ownerDocument.getElementById(id) !== null)) return true;
  if ((el.getAttribute('aria-label') ?? '').trim() !== '') return true;
  if (el.localName === 'input') {
    const type = (el.getAttribute('type') ?? '').toLowerCase();
    return type === 'image';
  }
  if (visibleText(el) !== '') return false;
  const imgWithAlt = Array.from(el.querySelectorAll('img[alt]')).some(
    (img) => (img.getAttribute('alt') ?? '').trim() !== '',
  );
  return imgWithAlt || (el.getAttribute('title') ?? '').trim() !== '';
}

export default {
  id: 'generic-name',
  wcag: '2.4.4',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('*'))) {
      const role = roleOf(el);
      if (!ROLES.has(role)) continue;
      if (isHidden(el)) continue;
      if (!nameIsAuthorSupplied(el)) continue;
      const name = accessibleName(el);
      if (!GENERIC.has(normalizeGeneric(name))) continue;
      findings.push({
        rule: 'generic-name',
        wcag: '2.4.4',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visibleText(el),
        checkerKey: 'checkerNamePresent',
        readerSays: approximateSpeech(name, role),
        messageKey: 'genericName',
        params: { name, role },
      });
    }
    return findings;
  },
};
