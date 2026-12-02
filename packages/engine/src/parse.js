import { JSDOM } from 'jsdom';
import { runRules } from './runner.js';

// The only module of the engine that imports jsdom. Rules, the rule runner
// and the speech module work on any DOM `Document`.

/**
 * Parse HTML into a DOM document.
 * Scripts are not run (jsdom default) and no subresources are loaded
 * (the `resources` option is left unset).
 * @param {string} html
 * @returns {Document}
 */
export function parseHtml(html) {
  const dom = new JSDOM(html);
  return dom.window.document;
}

/**
 * Parse an HTML string with jsdom and run every rule on it.
 * @param {string} html
 * @param {{ t?: import('./runner.js').Translate, lang?: string }} [options]
 * @returns {import('./runner.js').Finding[]}
 */
export function checkHtml(html, options = {}) {
  return runRules(parseHtml(html), options);
}
