import { parseHtml } from './parse.js';
import { rules } from './rules/index.js';
import { createTranslator } from './i18n.js';

/**
 * @typedef {object} Finding
 * @property {string} rule
 * @property {string} wcag
 * @property {string} verdict
 * @property {string} selector
 * @property {string} visibleText
 * @property {string} checkerSees
 * @property {string} readerSays approximate spoken text
 * @property {string} message
 */

/**
 * Run every rule on an HTML string.
 * @param {string} html
 * @param {{ t?: (key: string, params?: Record<string, string | number>) => string }} [options]
 * @returns {Finding[]}
 */
export function checkHtml(html, options = {}) {
  const t = options.t ?? createTranslator('en');
  const doc = parseHtml(html);
  /** @type {Finding[]} */
  const out = [];
  for (const rule of rules) {
    for (const f of rule.run(doc)) {
      out.push({
        rule: f.rule,
        wcag: f.wcag,
        verdict: f.verdict,
        selector: f.selector,
        visibleText: f.visibleText,
        checkerSees: t(f.checkerKey, f.params),
        readerSays: f.readerKey ? t(f.readerKey, f.params) : f.readerSays,
        message: t(f.messageKey, f.params),
      });
    }
  }
  return out;
}
