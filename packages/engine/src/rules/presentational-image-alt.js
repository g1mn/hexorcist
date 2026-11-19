import { explicitRole, selectorOf } from '../a11y.js';
import { presentationalIgnored } from '../aria.js';
import { isRendered } from '../rendered.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

export default {
  id: 'presentational-image-alt',
  wcag: '1.1.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const img of Array.from(doc.querySelectorAll('img[alt][role]'))) {
      const alt = (img.getAttribute('alt') ?? '').trim();
      if (alt === '') continue;
      const role = explicitRole(img);
      if (role !== 'presentation' && role !== 'none') continue;
      if (presentationalIgnored(img)) continue;
      if (!isRendered(img)) continue;
      findings.push({
        rule: 'presentational-image-alt',
        wcag: '1.1.1',
        verdict: 'possessed',
        selector: selectorOf(img),
        visibleText: '',
        checkerKey: 'checkerAltPresent',
        readerSays: '',
        readerKey: 'readerNothingPresentational',
        messageKey: 'presentationalImageAlt',
        params: { alt, role },
      });
    }
    return findings;
  },
};
