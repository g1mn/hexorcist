import { effectiveRole, isHidden, selectorOf, visibleText } from '../a11y.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

// WAI-ARIA 1.2: roles which cannot be named.
const PROHIBITED = new Set([
  'caption', 'code', 'deletion', 'emphasis', 'generic', 'insertion',
  'none', 'paragraph', 'presentation', 'strong', 'subscript', 'superscript',
]);

/**
 * The label attribute that is set, and the name it would give.
 * @param {Element} el
 * @returns {{ attr: string, name: string } | null}
 */
function labelOf(el) {
  const label = (el.getAttribute('aria-label') ?? '').trim();
  if (label !== '') return { attr: 'aria-label', name: label };
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (ids.length === 0) return null;
  const text = ids
    .map((id) => el.ownerDocument.getElementById(id))
    .map((ref) => (ref ? (ref.textContent ?? '').replace(/\s+/g, ' ').trim() : ''))
    .filter(Boolean)
    .join(' ');
  return { attr: 'aria-labelledby', name: text || ids.join(' ') };
}

export default {
  id: 'name-prohibited',
  wcag: '4.1.2',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('[aria-label], [aria-labelledby]'))) {
      const label = labelOf(el);
      if (!label) continue;
      if (isHidden(el)) continue;
      const role = effectiveRole(el);
      if (!PROHIBITED.has(role)) continue;
      const visible = visibleText(el);
      findings.push({
        rule: 'name-prohibited',
        wcag: '4.1.2',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visible,
        checkerKey: 'checkerLabelAttribute',
        readerSays: approximateSpeech(visible, ''),
        messageKey: 'nameProhibited',
        params: { attr: label.attr, name: label.name, role },
      });
    }
    return findings;
  },
};
