import { readFileSync } from 'node:fs';
import { accessibleName, roleOf, selectorOf, visibleText } from '../a11y.js';
import { hasLetterOrDigit, isRendered } from '../rendered.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const ROLES = new Set(['button', 'link', 'menuitem', 'tab', 'switch', 'checkbox', 'radio']);

/** @type {Record<string, string>} */
const SYMBOL_NAMES = JSON.parse(readFileSync(new URL('../data/symbol-names.json', import.meta.url), 'utf8'));

/**
 * Approximate speech for the symbols of a name: characters from the table
 * only. Unknown and private-use characters are dropped.
 * @param {string} name
 * @returns {string}
 */
function spokenSymbols(name) {
  /** @type {string[]} */
  const words = [];
  for (const ch of name) {
    if (Object.hasOwn(SYMBOL_NAMES, ch)) words.push(SYMBOL_NAMES[ch]);
  }
  return words.join(' ');
}

/**
 * Private-use characters have no visible shape; show their code points.
 * @param {string} name
 * @returns {string}
 */
function codePoints(name) {
  return [...name]
    .filter((c) => !/\s/u.test(c))
    .map((c) => `U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase()}`)
    .join(' ');
}

export default {
  id: 'symbol-only-name',
  wcag: '4.1.2',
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
      if (!isRendered(el)) continue;
      const name = accessibleName(el);
      if (name === '' || hasLetterOrDigit(name)) continue;
      const privateUse = [...name].filter((c) => !/\s/u.test(c)).every((c) => /\p{Co}/u.test(c));
      findings.push({
        rule: 'symbol-only-name',
        wcag: '4.1.2',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visibleText(el),
        checkerKey: 'checkerNamePresent',
        readerSays: approximateSpeech(spokenSymbols(name), role),
        messageKey: privateUse ? 'symbolOnlyNamePrivateUse' : 'symbolOnlyName',
        params: { name: privateUse ? codePoints(name) : name, role },
      });
    }
    return findings;
  },
};
