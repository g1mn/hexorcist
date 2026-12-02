import { rules } from './rules/index.js';
import { createTranslator } from './i18n.js';

// DOM-agnostic: this module and the rules never import jsdom. Any DOM
// `Document` works (jsdom, a `DOMParser` result, a browser page). The Node
// entry that parses an HTML string is `checkHtml` in ./parse.js.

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
 * @typedef {(key: string, params?: Record<string, string | number>) => string} Translate
 */

/**
 * Run every rule of the registry on a document.
 * @param {Document} doc
 * @param {{ t?: Translate, lang?: string }} [options]
 * @returns {Finding[]}
 */
export function runRules(doc, options = {}) {
  const t = options.t ?? createTranslator(options.lang);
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

/**
 * Check any DOM document. Returns the same per-file result as one entry of
 * `files` in `hexorcist check --json`.
 * @param {Document} document
 * @param {{ file?: string, lang?: string, t?: Translate }} [options]
 * @returns {{ file: string, findings: Finding[] }}
 */
export function checkDocument(document, options = {}) {
  const file = options.file ?? 'input.html';
  return { file, findings: runRules(document, { t: options.t, lang: options.lang }) };
}
